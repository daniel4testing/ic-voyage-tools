// The ship card (Plunderly-style), the ship dropdown and the compact scoreboard.
// Used by the main window and by the enemy window in the Split layout.
import { sideView, type DamageAction, type DamageState, type HitKind, type Side } from "./damage";
import { SHIPS, shipById, shipIconSvg, shipImageUrl, type ShipType } from "./ships";
import { el } from "./util";

export interface CardContext {
  damage: DamageState;
  currentVessel: string | null;
  currentCrew?: string | null; // jobbing for this crew; the ship's name comes later
  statsHidden: Record<Side, boolean>;
  shortStats: boolean; // the five most useful rows only (Split layout)
}

export interface CardHandlers {
  dispatch: (a: DamageAction) => void;
  toggleStats: (side: Side) => void;
}

const num = (n: number) => n.toLocaleString("en-US");
const cb = (n: number | null) => (n === null ? "–" : `${n} cb's`);

/**
 * The ship's YPPedia picture, falling back to the simple drawing if it can't load.
 * Pictures keep their own size (a sloop's is smaller than a grand frigate's) and are only
 * shrunk to fit the space, never stretched; see the .ship-pic rules in styles.css.
 */
export function shipPicture(ship: ShipType | null, maxWidth: number, fallbackSize: number): HTMLElement {
  // The size class sets how big the big card picture may be, so a sloop always looks smaller than a frigate.
  const wrap = el("span", { className: `ship-pic${ship ? ` size-${ship.sizeClass}` : ""}` });
  const drawing = () => { wrap.innerHTML = `<span class="ship-icon">${shipIconSvg(ship, fallbackSize)}</span>`; };
  if (!ship) { drawing(); return wrap; }
  // Ask YPPedia for at most twice the space (for sharp high-DPI screens); it never enlarges a picture.
  const img = el("img", { src: shipImageUrl(ship, maxWidth * 2), alt: "", loading: "lazy" });
  img.addEventListener("error", drawing, { once: true });
  wrap.append(img);
  return wrap;
}

/** A dropdown of ships with their pictures. Returns a function that refreshes the button. */
export function shipPicker(host: HTMLElement, getValue: () => string | null, onPick: (id: string) => void) {
  const btn = el("button", { className: "pick-btn", type: "button" });
  btn.setAttribute("aria-haspopup", "listbox");
  const list = el("ul", { className: "pick-list", hidden: true });
  list.setAttribute("role", "listbox");
  host.replaceChildren(btn, list);
  let active = 0;

  const items = SHIPS.map((ship, i) => {
    const li = el("li");
    li.setAttribute("role", "option");
    li.append(shipPicture(ship, 44, 24), el("span", { textContent: ship.name }), el("span", { className: "sub", textContent: `${ship.gun} guns` }));
    li.addEventListener("click", () => { onPick(ship.id); close(); });
    li.addEventListener("mousemove", () => setActive(i));
    return li;
  });
  list.append(...items);

  const setActive = (i: number) => {
    active = (i + items.length) % items.length;
    items.forEach((li, j) => li.classList.toggle("active", j === active));
    items[active].scrollIntoView({ block: "nearest" });
  };
  const open = () => { list.hidden = false; btn.setAttribute("aria-expanded", "true"); setActive(Math.max(0, SHIPS.findIndex((s) => s.id === getValue()))); };
  const close = () => { list.hidden = true; btn.setAttribute("aria-expanded", "false"); };

  btn.addEventListener("click", () => (list.hidden ? open() : close()));
  btn.addEventListener("keydown", (e) => {
    if (list.hidden && (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(); return; }
    if (list.hidden) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(SHIPS[active].id); close(); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
  });
  document.addEventListener("click", (e) => { if (!host.contains(e.target as Node)) close(); });

  let shown: string | null | undefined;
  return () => {
    const id = getValue();
    if (id === shown) return;
    shown = id;
    const ship = shipById(id);
    btn.replaceChildren(shipPicture(ship, 36, 26), el("span", { className: "name", textContent: ship?.name ?? "Choose a ship" }), el("span", { className: "caret", textContent: "▾" }));
    items.forEach((li, i) => li.setAttribute("aria-selected", String(SHIPS[i].id === ship?.id)));
  };
}

/** Which pixel icon a hit button shows (styles.css, "2.0 look"). */
const hitIcon = (b: { kind: HitKind; count: number }) => (b.kind === "shot" ? `shot${b.count}` : b.kind);

const HIT_BUTTONS: { kind: HitKind; count: number; label: string }[] = [
  { kind: "shot", count: 1, label: "One shot" },
  { kind: "shot", count: 2, label: "Two shots" },
  { kind: "rock", count: 1, label: "Rock / edge" },
  { kind: "ram", count: 1, label: "Ram" },
];

function statsRows(ship: ShipType, maxAt: number | null, short: boolean): HTMLTableRowElement[] {
  const row = (label: string, value: string | Node, key = false) =>
    el("tr", { className: key ? "key" : "" }, el("td", { textContent: label }), el("td", {}, value));
  const rows = [
    row("Moves per turn", String(ship.movesPerTurn)),
    row("Shots per side", String(ship.shotsPerSide)),
    row("Cannon size", el("span", { className: "chip", textContent: ship.gun })),
    row("Pilly max at", cb(maxAt), true),
    row("Max pirates", String(ship.maxCrew)),
  ];
  if (!short) rows.push(row("Max swabbies", String(ship.maxSwabbies)), row("Mass", num(ship.mass)), row("Volume", num(ship.volume)));
  return rows;
}

/** One ship's card: dropdown, picture, details, buttons with undo, and the damage bar. */
export function createCard(host: HTMLElement, side: Side, handlers: CardHandlers) {
  const pickHost = el("div", { className: "picker" });
  const toggle = el("button", { className: "icon-btn", textContent: "☰", title: "Show or hide the ship's details" });
  toggle.addEventListener("click", () => handlers.toggleStats(side));
  const top = el("div", { className: "top" },
    el("span", { className: "role", textContent: side === "us" ? "Our ship" : "Enemy" }),
    el("div", { className: "pick-row" }, pickHost, toggle));

  const icon = el("span", { className: "hero-pic" });
  const vessel = el("div", { className: "vessel" });
  const stats = el("table", { className: "stats" });

  const undos: HTMLButtonElement[] = [];
  const rows = HIT_BUTTONS.map((b) => {
    const undo = el("button", { className: "undo", textContent: "↶", title: `Undo the last ${b.label.toLowerCase()}` });
    undo.setAttribute("aria-label", `Undo ${b.label.toLowerCase()}`);
    undo.addEventListener("click", () => handlers.dispatch({ type: "undo", side, kind: b.kind, count: b.count }));
    const act = el("button", { className: `act${b.kind === "ram" ? " ram" : ""}`, textContent: b.label,
      ...(b.kind === "ram" ? { title: "A ram hurts both ships: one click counts it on both" } : {}) });
    act.dataset.icon = hitIcon(b);
    act.addEventListener("click", () => handlers.dispatch({ type: "hit", side, kind: b.kind, count: b.count }));
    undos.push(undo);
    return el("div", { className: "hit-row" }, undo, act);
  });

  const fill = el("div", { className: "fill" });
  const pct = el("span", { className: "pct", textContent: "0%" });
  const taken = el("b", { className: "box", textContent: "0" });
  const maxAt = el("b", { textContent: "–" });

  host.replaceChildren(
    top,
    el("div", { className: "hero" }, icon, vessel),
    stats,
    el("div", { className: "hits" }, ...rows),
    el("div", { className: "progress" },
      el("div", { className: "bar" }, fill, pct),
      el("div", { className: "taken" }, el("span", {}, "Shots taken", taken), el("span", {}, "Maxed at ", maxAt))),
  );

  let ctx: CardContext | null = null;
  const refreshPicker = shipPicker(pickHost, () => (ctx ? (side === "us" ? ctx.damage.ourShip : ctx.damage.enemyShip) : null),
    (id) => handlers.dispatch({ type: "pick", side, ship: id }));

  return {
    render(c: CardContext) {
      ctx = c;
      const v = sideView(c.damage, side);
      refreshPicker();
      if (icon.dataset.ship !== (v.ship?.id ?? "")) {
        icon.dataset.ship = v.ship?.id ?? "";
        icon.replaceChildren(shipPicture(v.ship, 120, 64));
      }
      const name = side === "us" ? c.currentVessel : c.damage.enemyName;
      vessel.classList.toggle("placeholder", !name);
      const jobbing = side === "us" && !name && c.currentCrew ? c.currentCrew : null;
      const title = name ?? (jobbing ? `Jobbing for ${jobbing}` : side === "us" ? "Not aboard a vessel" : "No battle in progress");
      const sub = name
        ? (v.ship ? v.ship.name : "Choose the ship type above")
        : jobbing ? "The ship's name appears at the first swordfight"
        : side === "us" ? "Its name shows here once you board" : "Fills in when a battle starts";
      // One line for the name (cut with "…", full name on hover) and at most two for the note, so the row is
      // always the picture's height: the two cards of the Split layout stay level whatever the names.
      vessel.replaceChildren(el("span", { className: "vessel-name", textContent: title, title }), el("small", { textContent: sub }));

      stats.hidden = c.statsHidden[side] || !v.ship;
      if (v.ship) stats.replaceChildren(...statsRows(v.ship, v.maxAt, c.shortStats));

      HIT_BUTTONS.forEach((b, i) => {
        undos[i].disabled = !c.damage.events.some((e) => e.side === side && e.kind === b.kind && e.count === b.count);
      });
      fill.style.width = `${Math.min(100, v.percent)}%`;
      fill.className = `fill${v.maxed ? " maxed" : v.percent >= 66 ? " warm" : ""}`;
      pct.textContent = v.maxed ? `MAXED (${v.percent}%)` : `${v.percent}%`;
      taken.textContent = String(v.shotsTaken);
      maxAt.textContent = v.maxAt === null ? "–" : String(v.maxAt);
      maxAt.className = v.maxed ? "maxed-now" : "";
    },
  };
}

/** The compact scoreboard: both ships side by side, one row per button. Fits a narrow docked window. */
export function createCompact(host: HTMLElement, handlers: CardHandlers) {
  const col = (side: Side) => {
    const pickHost = el("div", { className: "picker" });
    const fill = el("div", { className: "fill" });
    const pct = el("span", { className: "pct" });
    const line = el("div", { className: "cmp-line" });
    const name = el("div", { className: "cmp-name" });
    const thumb = el("span", { className: "cmp-thumb" });
    const node = el("div", { className: `cmp-col ${side}` },
      el("span", { className: "role", textContent: side === "us" ? "Our ship" : "Enemy" }),
      pickHost, el("div", { className: "cmp-mid" }, thumb, el("div", { className: "cmp-text" }, name, line)),
      el("div", { className: "bar" }, fill, pct));
    return { side, node, pickHost, fill, pct, line, name, thumb, refresh: () => {} };
  };
  const cols = [col("us"), col("them")];
  let ctx: CardContext | null = null;
  for (const c of cols) {
    c.refresh = shipPicker(c.pickHost, () => (ctx ? (c.side === "us" ? ctx.damage.ourShip : ctx.damage.enemyShip) : null),
      (id) => handlers.dispatch({ type: "pick", side: c.side, ship: id }));
  }

  const grid = el("div", { className: "cmp-grid" });
  for (const b of HIT_BUTTONS) {
    const btn = (side: Side) => {
      // The button says what it is ("One shot"), with a pixel icon; screen readers also hear whose ship.
      const x = el("button", { className: `cmp-btn ${side}${b.kind === "ram" ? " ram" : ""}`, textContent: b.kind === "rock" ? "Rock / edge" : b.label });
      x.dataset.icon = hitIcon(b);
      x.setAttribute("aria-label", `${side === "us" ? "Our ship" : "Enemy"}: ${b.label.toLowerCase()}`);
      x.addEventListener("click", () => handlers.dispatch({ type: "hit", side, kind: b.kind, count: b.count }));
      return x;
    };
    // Two columns, ours and theirs. A ram hurts both ships and one click counts it on both, so it's
    // a single button across both columns.
    if (b.kind === "ram") {
      const ram = btn("us");
      ram.classList.add("both");
      ram.textContent = "Ram · counts on both ships";
      ram.title = "A ram hurts both ships: one click counts it on both";
      grid.append(ram);
    } else grid.append(btn("us"), btn("them"));
  }
  const undo = (side: Side) => {
    const x = el("button", { className: `cmp-undo ${side}`, textContent: "↶ Undo" });
    x.addEventListener("click", () => handlers.dispatch({ type: "undoLast", side }));
    return x;
  };
  const undoUs = undo("us");
  const undoThem = undo("them");
  grid.append(undoUs, undoThem);

  const details = el("details", { className: "cmp-details" });
  const detailsTable = el("table", { className: "stats" });
  details.append(el("summary", { textContent: "Ship details" }), detailsTable);

  host.replaceChildren(el("div", { className: "cmp-head" }, cols[0].node, cols[1].node), grid, details);

  return {
    render(c: CardContext) {
      ctx = c;
      for (const col of cols) {
        const v = sideView(c.damage, col.side);
        col.refresh();
        const id = v.ship?.id ?? "";
        if (col.thumb.dataset.ship !== id) {
          col.thumb.dataset.ship = id;
          col.thumb.replaceChildren(shipPicture(v.ship, 64, 28));
        }
        const nm = col.side === "us" ? c.currentVessel : c.damage.enemyName;
        col.name.textContent = nm ?? (col.side === "us" ? (c.currentCrew ? `Jobbing: ${c.currentCrew}` : "Not aboard") : "No battle");
        col.name.title = col.name.textContent; // long names are cut with "…": the full one on hover
        col.name.classList.toggle("placeholder", !nm);
        col.fill.style.width = `${Math.min(100, v.percent)}%`;
        col.fill.className = `fill${v.maxed ? " maxed" : v.percent >= 66 ? " warm" : ""}`;
        col.pct.textContent = v.maxed ? "MAXED" : `${v.percent}%`;
        // "3 / 10.5" in big numbers, "to max" small (the 2.0 look keeps it on one line in a narrow card)
        col.line.replaceChildren(...(v.maxAt === null ? [`${v.shotsTaken} shots`]
          : [`${v.shotsTaken} / ${v.maxAt}`, el("small", { textContent: "to max" })]));
      }
      undoUs.disabled = !c.damage.events.some((e) => e.side === "us");
      undoThem.disabled = !c.damage.events.some((e) => e.side === "them");

      const us = sideView(c.damage, "us");
      const them = sideView(c.damage, "them");
      const row = (label: string, a: string, b: string, key = false) =>
        el("tr", { className: key ? "key" : "" }, el("td", { textContent: label }), el("td", { textContent: a }), el("td", { textContent: b }));
      const f = (s: ShipType | null, get: (s: ShipType) => string) => (s ? get(s) : "–");
      detailsTable.replaceChildren(
        row("", "Ours", "Enemy"),
        row("Pilly max at", cb(us.maxAt), cb(them.maxAt), true),
        row("Cannon size", f(us.ship, (s) => s.gun), f(them.ship, (s) => s.gun)),
        row("Shots per side", f(us.ship, (s) => String(s.shotsPerSide)), f(them.ship, (s) => String(s.shotsPerSide))),
        row("Moves per turn", f(us.ship, (s) => String(s.movesPerTurn)), f(them.ship, (s) => String(s.movesPerTurn))),
        row("Max pirates", f(us.ship, (s) => String(s.maxCrew)), f(them.ship, (s) => String(s.maxCrew))),
      );
    },
  };
}
