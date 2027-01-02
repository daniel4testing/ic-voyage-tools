// The "Sink run" half of the Atlantis tab (1.9). What's owed is worked out in sinkrun.ts; this draws it, keeps it
// between restarts, and gives money back (only when you click, one /pay at a time, each checked against the game).
import { BARNEY_SNORKEL } from "./barney-faces";
import { barneyPaid } from "./barney-moments";
import type { HistoryEntry } from "./history";
import { payCommand } from "./hunt";
import { cleanPirate } from "./lists";
import type { LogEvent } from "./logparse";
import {
  LOOK_BACK_MS, SINK_LIMITS, addByHand, askLines, gaveBack, givesBack, isFree, leftShip, lookBack, newSinkRun, payFor, question, readSinkRun, received, shipSunk, sinkRows, sinksLeft, totals,
  type SinkRow, type SinkRun,
} from "./sinkrun";
import { $, el, load, save } from "./util";

type SinkEntry = Extract<HistoryEntry, { kind: "sink" }>;

export interface SinkHost {
  /** The pirate being followed: runs are kept for each of them. */
  me(): string | null;
  key(base: string): string;
  crew(): string[];
  /** The ship you're on, and its type. */
  ship(): { name: string | null; type: string | null };
  readTail(): Promise<string>;
  post(lines: string[]): Promise<string>;
  copy(lines: string[], what: string): Promise<void>;
  /** Pays one pirate, checked against the game. `stop`: leave the rest. */
  pay(pirate: string, amount: number, since: number): Promise<{ ok: boolean; note?: string; stop?: boolean }>;
  /** Another payment is being typed. */
  paying(): boolean;
  setPaying(on: boolean): void;
  /** Gives up on the payment being waited for. */
  stopPay(): void;
  history(): HistoryEntry[];
  setHistory(entry: SinkEntry | null, startedAt: number): void;
  note(text: string): void;
  confirm(text: string, title: string): Promise<boolean>;
  /** Barney's coffee line, unless the notes are switched off. */
  coffee: { on(): boolean; buy(): void };
}

const poe = (n: number) => n.toLocaleString("en-US");
const digits = (id: string) => Number($<HTMLInputElement>(id).value.replace(/[^\d]/g, "")) || 0;
const hm = (t: number) => new Date(t).toTimeString().slice(0, 5);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const button = (text: string, label: string, click: () => void, cls = "link small") => {
  const b = el("button", { type: "button", className: cls, textContent: text, ariaLabel: label });
  b.addEventListener("click", click);
  return b;
};
const row = (name: string, about: string, ...right: (Node | string)[]) => el("li", {}, el("span", { className: "sr-who" }, name, el("small", { textContent: about })), el("span", { className: "sr-right" }, ...right));
const mark = (text: string, cls: string) => el("b", { className: cls, textContent: text });

export function setupSink(host: SinkHost) {
  let run: SinkRun | null = null;
  let view: "hunt" | "sink" = "hunt";
  let changing = false; // the form is open on a run that's going
  let stopped = false;
  let mine = false; // it's this tab that's paying
  let notes = new Map<string, string>(); // what went wrong with a payment back
  const keep = () => { save(host.key("ivt_sink"), run); if (run?.over) toHistory(); };
  const last = () => load<{ sinks: number; price: number }>("ivt_sink_last", { sinks: 10, price: 15_000 });
  $("sr-barney").innerHTML = BARNEY_SNORKEL;

  function toHistory() {
    if (!run?.over) return;
    const t = totals(run);
    host.setHistory(run.ships.length || t.received ? { kind: "sink", startedAt: run.startedAt, endedAt: run.over, minutes: Math.max(0, Math.round((run.over - run.startedAt) / 60_000)),
      ships: run.ships.map((s) => s.name ?? "A ship"), pirates: t.pirates, price: run.price, kept: t.received - t.back } : null, run.startedAt);
  }

  function fillForm() {
    const v = run ?? last();
    $<HTMLInputElement>("sr-sinks").value = String(v.sinks);
    $<HTMLInputElement>("sr-price").value = poe(v.price);
    formHint();
  }
  const formHint = () => {
    const n = digits("sr-sinks"), p = digits("sr-price");
    $("sr-all").textContent = !n || !p ? "Type both to start." : `${n > 1 ? `${poe(n * p)} for all ${n}. Pirates can pay it all at once, or before each sink.` : "One ship, one price."}`;
    $<HTMLButtonElement>("sr-go").disabled = !n || !p;
  };

  function loadRun() {
    run = readSinkRun(load<unknown>(host.key("ivt_sink"), null));
    view = localStorage.getItem(host.key("ivt_sink_view")) === "sink" ? "sink" : "hunt";
    changing = false;
    notes = new Map();
    for (const id of ["sr-status", "sr-pay-status", "sr-add-status"]) $(id).textContent = "";
    $("sr-lines").hidden = true;
    fillForm();
    render();
  }

  function show(next: "hunt" | "sink") {
    view = next;
    localStorage.setItem(host.key("ivt_sink_view"), view);
    render();
  }

  // ---------- From the chat log ----------

  /** Takes a line of the chat log. True: something was counted, so the reading place must be saved with it. */
  function line(e: LogEvent, at: number): boolean {
    if (!run) return false;
    switch (e.kind) {
      case "received":
        received(run, e.pirate, e.amount, at, e.time);
        break;
      case "paid":
        if (!gaveBack(run, e.pirate, e.amount, at, e.time)) return false;
        notes.delete(e.pirate.toLowerCase());
        break;
      case "sunk":
        if (run.over) return false;
        shipSunk(run, host.ship(), at, e.time);
        host.note(`Sink ${run.ships.length} of ${run.sinks}: the ${run.ships.at(-1)!.name ?? "ship"} went down`);
        if (run.ships.length >= run.sinks) run.over = at;
        break;
      case "left":
        if (!leftShip(run, e.pirate, e.time)) return false;
        break;
      default: return false;
    }
    keep();
    return true;
  }

  // ---------- Drawing it ----------

  function aboutPaid(r: SinkRow): string {
    const free = r.state === "free";
    if (free) return r.paid > 0 ? `Sent ${poe(r.paid)}, but sails free` : "Never pays";
    if (r.paid <= 0) return r.sunk ? `Sank ${count(r.sunk, "time")}, nothing sent yet` : "Nothing sent yet";
    const done = Math.floor(r.paid / run!.price), rest = r.paid % run!.price;
    const covers = done >= run!.sinks ? (run!.sinks > 1 ? `paid for all ${run!.sinks}` : "paid") : run!.sinks > 1 ? `paid for ${done} of ${run!.sinks}${rest ? `, and ${poe(rest)} of the next` : ""}` : rest ? "part of it" : "paid";
    return `Sent ${poe(r.paid)}: ${covers}${r.balance < 0 ? `, sank ${count(r.sunk, "time")}` : ""}`;
  }
  const freeBtn = (p: string) => button("Free", `${p} sails free`, () => setFree(p, true));
  function rowEl(r: SinkRow): HTMLElement {
    const right = r.state === "owes" ? [mark(`Owes ${poe(r.owes)}`, "owe"), freeBtn(r.pirate)]
      : r.state === "free" ? [mark("Free", "ok"), button("Pays", `${r.pirate} pays after all`, () => setFree(r.pirate, false))]
      : r.state === "waiting" ? [mark("Not aboard", "off")] : [mark("Ready", "ok")];
    return row(r.pirate, aboutPaid(r), ...right);
  }

  /** Which folded groups are open: drawing the list again keeps them as they were. */
  const open = new Set<string>();
  function fold(key: string, title: string, rows: SinkRow[]): HTMLElement[] {
    if (!rows.length) return [];
    const d = el("details", { className: "others", open: open.has(key) }, el("summary", { textContent: title }), el("ul", { className: "gunners sr-list" }, ...rows.map(rowEl)));
    d.addEventListener("toggle", () => { if (d.open) open.add(key); else open.delete(key); });
    return [el("li", { className: "others-wrap" }, d)];
  }

  function render() {
    const sink = view === "sink";
    for (const [id, on] of [["hk-hunt", !sink], ["hk-sink", sink]] as const) { $(id).classList.toggle("on", on); $(id).setAttribute("aria-pressed", String(on)); }
    $("hunt-view").hidden = sink;
    $("sink-view").hidden = !sink;
    $("hk-sink").textContent = run && !run.over && !sink ? `Sink run (${run.ships.length}/${run.sinks})` : "Sink run";
    if (!sink) return;
    const form = !run || changing;
    $("sr-start").hidden = !form;
    $("sr-first").hidden = !!run || localStorage.getItem("ivt_sink_last") !== null;
    $("sr-intro").hidden = changing || !$("sr-first").hidden;
    $("sr-start").querySelector("h1")!.textContent = changing ? "Change this sink run" : "Start a sink run";
    $("sr-go").textContent = changing ? "Save" : "Start the sink run";
    $("sr-back-row").hidden = changing;
    $("sr-cancel").hidden = !changing;
    $("sr-over").hidden = !run?.over;
    $("sr-run").hidden = !run || !!run.over;
    $("sr-money").hidden = $("sr-ships-box").hidden = !run;
    renderPast();
    $("sr-ask").hidden = true;
    if (!run) return;
    const aboard = host.crew().filter((p) => p.toLowerCase() !== host.me()?.toLowerCase());
    const rows = sinkRows(run, aboard);
    const owing = rows.filter((r) => r.state === "owes"), here = owing.filter((r) => r.aboard);
    if (run.over) renderOver(owing); else renderHero(rows, here, aboard);
    renderAsk(aboard);

    const n = sinksLeft(run);
    const ready = rows.filter((r) => r.state === "ready"), all = rows.filter((r) => r.state === "allPaid");
    const me = host.me();
    $("sr-rows").replaceChildren(
      ...owing.map(rowEl), ...(n > 1 ? ready.map(rowEl) : []),
      ...fold("ready", n > 1 ? `${all.length} paid for every sink left` : `${all.length + ready.length} paid`, n > 1 ? all : [...all, ...ready]),
      ...(run.over ? [] : fold("waiting", `${rows.filter((r) => r.state === "waiting").length} paid, not aboard`, rows.filter((r) => r.state === "waiting"))),
      ...fold("free", `${rows.filter((r) => r.state === "free").length} sailing free, and you`, rows.filter((r) => r.state === "free")),
      ...(rows.length && me && !rows.some((r) => r.state === "free") ? [el("li", { className: "others-wrap quiet small" }, `${me}: you're running it, so you never pay.`)] : []));
    $("sr-fill").hidden = !!run.over; // nobody sinks any more
    $("sr-none").hidden = rows.length > 0;
    $("sr-none").textContent = run.over ? "Everyone's square." : "Pirates show up here when they come aboard or pay you.";
    const amount = $<HTMLInputElement>("sr-amount");
    if (!amount.value) amount.placeholder = poe(run.price);
    $("sr-names").replaceChildren(...rows.map((r) => el("option", { value: r.pirate })));

    const pays = [...run.payments].reverse();
    $("sr-log-box").hidden = !pays.length;
    $("sr-log-title").textContent = `Every payment (${pays.length})`;
    $("sr-log").replaceChildren(...pays.map((p) => row(p.from.toLowerCase() === p.to.toLowerCase() ? p.from : `${p.from} for ${p.to}`, `${hm(p.at)}${p.amount < 0 ? ", given back" : p.time ? "" : ", added by you"}`,
      mark(poe(p.amount), p.amount < 0 ? "off" : ""), button("Remove", `Don't count ${poe(p.amount)} from ${p.from}`, () => void removePayment(p.id)))));

    $("sr-ships").replaceChildren(...run.ships.map((s, i) => row(`${i + 1}. ${s.name ?? "A ship"}`, `${hm(s.at)}, ${s.type ? `${s.type}, ` : ""}${count(s.aboard.length, "pirate")} aboard`,
      button("Remove", `Don't count the sinking of the ${s.name ?? "ship"}`, () => void removeShip(s.id)))).reverse());
    $("sr-noships").hidden = run.ships.length > 0;
    const t = totals(run);
    const sums: [string, number][] = [["Received", t.received], ...(t.back ? [["Given back", t.back] as [string, number]] : []),
      ...(run.over && t.toGive ? [["To give back", t.toGive] as [string, number]] : []), ...(run.over ? [["Yours to keep", t.keep] as [string, number]] : [])];
    $("sr-totals").replaceChildren(...sums.map(([k, v]) => el("div", {}, el("dt", { textContent: k }), el("dd", { textContent: `${poe(v)} PoE` }))));
    $("sr-change").hidden = $("sr-end").hidden = !!run.over;
  }

  function renderHero(rows: SinkRow[], here: SinkRow[], aboard: string[]) {
    const r = run!, due = here.reduce((s, x) => s + x.owes, 0), ready = rows.filter((x) => x.aboard && (x.state === "ready" || x.state === "allPaid")).length;
    $("sr-next").textContent = `Next: sink ${r.ships.length + 1} of ${r.sinks}`;
    $("sr-owe").textContent = !aboard.length ? "Boarding" : here.length ? `${here.length} ${here.length === 1 ? "owes" : "owe"}` : "All paid";
    $("sr-hero").classList.toggle("break", aboard.length > 0 && !here.length); // green
    $("sr-phase").textContent = !aboard.length ? "Pirates are listed as they come aboard your next ship."
      : here.length ? `${poe(due)} PoE to collect before you sink. ${ready ? `${ready} ${ready === 1 ? "is" : "are"} ready.` : ""}` : "Everyone aboard is ready. Barney's holding his breath.";
    $<HTMLButtonElement>("sr-post").disabled = $<HTMLButtonElement>("sr-copy").disabled = !aboard.length;
    $("sr-post").textContent = here.length || !aboard.length ? "Ask in vessel chat" : "Tell the ship they're ready";
  }

  function renderOver(owing: SinkRow[]) {
    const r = run!, give = givesBack(r), sum = give.reduce((s, g) => s + g.amount, 0);
    const done = `${count(r.ships.length, "sink")} done${r.ships.length < r.sinks ? ` of ${r.sinks} planned` : ""}.`;
    $("sr-over-text").textContent = `${done} ${give.length ? `${count(give.length, "pirate")} paid for more than they got.` : "Nobody has money to get back."}${owing.length ? ` ${count(owing.length, "pirate")} still ${owing.length === 1 ? "owes" : "owe"} you.` : ""} It's saved in your past sink runs.`;
    $("sr-give").replaceChildren(...give.map((g) => {
      const note = notes.get(g.pirate.toLowerCase());
      return row(g.pirate, note ? `Not paid: ${note}` : isFree(r, g.pirate) ? "Sails free" : `Sent ${poe(r.payments.reduce((s, p) => (p.from.toLowerCase() === g.pirate.toLowerCase() && p.amount > 0 ? s + p.amount : s), 0))}`, mark(`Give back ${poe(g.amount)}`, "owe"));
    }));
    $("sr-coffee").hidden = give.length > 0 || !host.coffee.on(); // never while there's money to give back
    $("sr-cmds-box").hidden = !give.length;
    // The /pay buttons aren't drawn again while nothing changed: "Copied" would go away
    const cmds = give.map((g) => payCommand(g.pirate, g.amount));
    if ($("sr-cmds").dataset.key !== cmds.join("|")) {
      $("sr-cmds").dataset.key = cmds.join("|");
      $("sr-cmds").replaceChildren(...cmds.map((c, i) => {
        const b = button("Copy", `Copy the /pay for ${give[i].pirate}`, async () => { try { await navigator.clipboard.writeText(c); b.textContent = "Copied"; } catch { b.textContent = "Couldn't copy"; } }, "secondary small-btn");
        return el("li", {}, el("code", { textContent: c }), b);
      }));
    }
    const pay = $<HTMLButtonElement>("sr-pay");
    pay.hidden = !give.length && !mine;
    pay.textContent = mine ? "Stop" : `Pay back ${count(give.length, "pirate")} (${poe(sum)})`;
    $<HTMLButtonElement>("sr-more").disabled = $<HTMLButtonElement>("sr-done").disabled = mine;
  }

  let asked = ""; // the question on screen: drawing it again would undo a choice in its list
  function renderAsk(aboard: string[]) {
    const q = mine ? null : question(run!, aboard);
    $("sr-ask").hidden = !q;
    if (!q) { asked = ""; return; }
    const key = `${q.payment.id}|${q.amount}|${q.owing.join()}|${!!run!.over}`;
    if (key === asked) return;
    asked = key;
    const who = q.payment.from;
    $("sr-ask-text").textContent = q.why === "notAboard" ? `${who} sent ${poe(q.payment.amount)} but isn't aboard. ${owe(q.owing)}`
      : run!.over ? `${who} has ${poe(q.amount)} left over. ${owe(q.owing)}` : `${who} sent ${poe(q.amount)} more than they need for this sink. ${owe(q.owing)}`;
    $("sr-ask-who").replaceChildren(...q.owing.map((p) => new Option(p, p)));
    $("sr-ask-no").textContent = q.why === "notAboard" ? `No, it's for ${who}` : run!.over ? "No, give it back" : "No, paid ahead";
  }
  const owe = (names: string[]) => (names.length === 1 ? `${names[0]} hasn't paid.` : `${names.length} others haven't paid.`);

  function renderPast() {
    const past = host.history().filter((h): h is SinkEntry => h.kind === "sink" && h.startedAt !== run?.startedAt);
    $("sr-past").hidden = !past.length;
    $("sr-past-list").replaceChildren(...past.slice(0, 30).map((h) => row(new Date(h.endedAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
      `${count(h.ships.length, "ship")}: ${h.ships.join(", ") || "none"}. ${count(h.pirates, "pirate")}, ${poe(h.price)} each.`, mark(`${poe(h.kept)} PoE`, ""))));
  }

  // ---------- What you do ----------

  function setFree(pirate: string, on: boolean) {
    if (!run) return;
    run.free = run.free.filter((p) => p.toLowerCase() !== pirate.toLowerCase());
    if (on) run.free.push(pirate);
    keep(); render();
  }
  async function removePayment(id: number) {
    const p = run?.payments.find((x) => x.id === id);
    if (!p || !(await host.confirm(`Stop counting this ${p.amount < 0 ? "money given back to" : "payment from"} ${p.from} (${poe(Math.abs(p.amount))} PoE)? Nothing is paid or taken in the game.`, "Remove a payment")) || !run) return;
    run.payments = run.payments.filter((x) => x.id !== id);
    keep(); render();
  }
  async function removeShip(id: number) {
    const s = run?.ships.find((x) => x.id === id);
    if (!s || !(await host.confirm(`Take the ${s.name ?? "ship"} off the list? Nobody is charged for that sink.`, "Remove a ship")) || !run) return;
    run.ships = run.ships.filter((x) => x.id !== id);
    keep(); render();
  }

  $("hk-hunt").addEventListener("click", () => show("hunt"));
  $("hk-sink").addEventListener("click", () => show("sink"));
  for (const id of ["sr-sinks", "sr-price"]) {
    $(id).addEventListener("input", formHint);
    $(id).addEventListener("change", () => {
      const max = id === "sr-sinks" ? SINK_LIMITS.sinks : SINK_LIMITS.price, n = Math.min(max, digits(id));
      $<HTMLInputElement>(id).value = n ? poe(n) : "";
      formHint();
    });
  }
  let starting = false;
  $("sr-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const sinks = Math.min(SINK_LIMITS.sinks, digits("sr-sinks")), price = Math.min(SINK_LIMITS.price, digits("sr-price"));
    if (!sinks || !price || starting) return;
    if (run && changing) {
      changing = false;
      Object.assign(run, { price, sinks: Math.max(sinks, run.ships.length + (run.over ? 0 : 1)) });
    } else {
      starting = true;
      const now = Date.now(), who = host.me(), next = newSinkRun(sinks, price, now);
      try {
        // Read first, start after: a line that comes in between is found by looking back, and skipped by the live reading
        if ($<HTMLInputElement>("sr-back").checked) {
          const n = lookBack(next, await host.readTail().catch(() => ""), now);
          if (n) next.startedAt = Math.min(now, ...next.payments.map((p) => p.at));
          $("sr-add-status").textContent = n ? `Counted ${count(n, "payment")} from the last ${LOOK_BACK_MS / 60_000} minutes. Remove any that weren't for this.` : "";
        }
      } finally { starting = false; }
      if (host.me() !== who) return;
      run = next;
    }
    save("ivt_sink_last", { sinks, price });
    keep(); render();
  });
  $("sr-cancel").addEventListener("click", () => { changing = false; render(); });
  $("sr-change").addEventListener("click", () => { changing = true; fillForm(); render(); $("sr-start").scrollIntoView({ block: "nearest" }); });
  $("sr-end").addEventListener("click", async () => {
    if (!run || !(await host.confirm("End this sink run? You'll see who gets money back.", "End sink run")) || !run) return;
    if (!run.ships.length && !run.payments.length) { run = null; fillForm(); } else run.over = Date.now();
    changing = false;
    keep(); render();
    $("sink-view").scrollIntoView({ block: "start" });
  });
  $("sr-more").addEventListener("click", () => {
    if (!run) return;
    run.over = null;
    run.sinks = Math.max(run.sinks, run.ships.length + 1);
    host.setHistory(null, run.startedAt);
    keep(); render();
  });
  $("sr-done").addEventListener("click", async () => {
    if (!run) return;
    const back = totals(run).toGive;
    if (back && !(await host.confirm(`Close this run? You still have ${poe(back)} PoE to give back, and the list goes away.`, "Close the sink run"))) return;
    toHistory();
    run = null; notes.clear();
    for (const id of ["sr-pay-status", "sr-add-status", "sr-status"]) $(id).textContent = "";
    fillForm(); keep(); render();
  });

  function addName(): string | null {
    const name = cleanPirate($<HTMLInputElement>("sr-name").value);
    $("sr-add-status").textContent = name ? "" : "Type the pirate's name first.";
    return name;
  }
  $("sr-add").addEventListener("click", () => {
    const name = addName(), amount = digits("sr-amount") || run?.price || 0;
    if (!name || !run) return;
    addByHand(run, name, amount, Date.now());
    $("sr-add-status").textContent = `Added ${poe(amount)} from ${name}.`;
    $<HTMLInputElement>("sr-name").value = $<HTMLInputElement>("sr-amount").value = "";
    keep(); render();
  });
  $("sr-free").addEventListener("click", () => {
    const name = addName();
    if (!name || !run) return;
    setFree(name, true);
    $("sr-add-status").textContent = `${name} sails free.`;
    $<HTMLInputElement>("sr-name").value = "";
  });
  $("sr-ask-yes").addEventListener("click", () => answer($<HTMLSelectElement>("sr-ask-who").value));
  $("sr-ask-no").addEventListener("click", () => answer(null));
  function answer(to: string | null) {
    const [id, amount] = asked.split("|").map(Number);
    const p = run?.payments.find((x) => x.id === id);
    if (!run || !p) return;
    if (to) payFor(run, id, amount, to); else p.settled = true;
    asked = "";
    keep(); render();
  }

  $("sr-coffee-buy").addEventListener("click", () => host.coffee.buy());
  const lines = () => askLines(run!, host.crew().filter((p) => p.toLowerCase() !== host.me()?.toLowerCase()));
  $("sr-post").addEventListener("click", async () => {
    const b = $<HTMLButtonElement>("sr-post");
    if (!run || b.disabled) return;
    b.disabled = true;
    $("sr-status").textContent = "Posting…";
    try { $("sr-status").textContent = await host.post(lines()); } finally { b.disabled = false; render(); }
  });
  $("sr-copy").addEventListener("click", () => { if (run) void host.copy(lines(), "Who still has to pay"); });
  $("sr-lines-hide").addEventListener("click", () => { $("sr-lines").hidden = true; $("sr-status").textContent = ""; });

  /** Gives everyone their money back. What the game confirms is counted by its own line, so nobody is paid twice. */
  $("sr-pay").addEventListener("click", async () => {
    if (mine) { stopped = true; host.stopPay(); return; }
    if (!run?.over || host.paying()) { if (host.paying()) $("sr-pay-status").textContent = "Barnacle is still typing other payments. Try again in a moment."; return; }
    const paying = run, who = host.key(""), give = givesBack(run);
    const q = question(run, []);
    if (!give.length) return;
    if (!(await host.confirm(`Pay back ${count(give.length, "pirate")}, ${poe(give.reduce((s, g) => s + g.amount, 0))} PoE in all? Barnacle types each /pay in the game.${q ? ` Someone still owes you: check "Who is this for?" first.` : ""}`, "Pay back"))) return;
    if (run !== paying || host.paying()) return;
    mine = true; stopped = false; notes.clear();
    host.setPaying(true);
    const since = Date.now();
    let done = 0, end = "";
    try {
      for (const { pirate } of give) {
        // What's left now, not when you clicked: they may have been paid by hand since
        const amount = givesBack(paying).find((g) => g.pirate.toLowerCase() === pirate.toLowerCase())?.amount ?? 0;
        if (stopped || run !== paying || host.key("") !== who) break;
        if (!amount) continue;
        $("sr-pay-status").textContent = `Paying ${pirate}…`;
        render();
        const r = await host.pay(pirate, amount, since);
        if (r.ok) done++; else notes.set(pirate.toLowerCase(), r.note ?? "no answer from the game");
        if (r.stop && !stopped) { end = `Stopped: ${r.note ?? "no answer from the game"} The rest still wait.`; break; }
      }
    } finally {
      mine = false;
      host.setPaying(false);
    }
    if (run !== paying) return; // another pirate by now
    const rest = givesBack(paying).length;
    $("sr-pay-status").textContent = stopped ? `Stopped. ${count(done, "pirate")} paid back.` : end || (rest ? `${count(done, "pirate")} paid back. ${rest} still to pay.` : "Everyone has their money back.");
    render();
    if (!rest && !end) barneyPaid($("sr-over").querySelector("h1"));
  });

  return { load: loadRun, line, render, running: () => !!run && !run.over };
}
