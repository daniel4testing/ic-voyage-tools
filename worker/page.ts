// The read-only blocklist page. Served by the Worker at "/", script at "/app.js".

export const PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blocklist · IC's Voyage Tools</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Alegreya+Sans:wght@400;500;700&family=IM+Fell+English&display=swap" rel="stylesheet">
<style>
  :root {
    --harbor: #0f2129;      /* page */
    --deck: #16303a;        /* row hover, inputs */
    --parchment: #eadfc4;   /* text */
    --salt: #9db0b2;        /* secondary text */
    --brass: #c8a14b;       /* rules, focus, links */
    --rule: #2a4652;        /* row dividers */
    color-scheme: dark;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--harbor); color: var(--parchment); }
  body {
    font: 400 1.0625rem/1.55 "Alegreya Sans", "Segoe UI", system-ui, sans-serif;
    min-height: 100vh;
  }
  a { color: var(--brass); }
  :focus-visible { outline: 2px solid var(--brass); outline-offset: 3px; border-radius: 2px; }
  main { max-width: 64rem; margin: 0 auto; padding: 2.5rem 1.5rem 4rem; }

  .topline { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; flex-wrap: wrap;
    color: var(--salt); font-size: 0.95rem; }
  .topline a { color: var(--salt); }
  .topline a:hover { color: var(--parchment); }

  h1 {
    font: 400 clamp(3rem, 9vw, 5.5rem)/1 "IM Fell English", Georgia, serif;
    margin: 1.25rem 0 0; letter-spacing: -0.01em;
  }
  .rule { height: 3px; width: 7rem; background: var(--brass); margin: 1.1rem 0 1.25rem; border-radius: 2px; }
  .lede { max-width: 38rem; margin: 0; color: var(--salt); }
  .lede strong { color: var(--parchment); font-weight: 500; }
  code { font-family: inherit; color: var(--parchment); background: var(--deck); padding: 0.05em 0.35em; border-radius: 3px; }

  .controls { display: flex; gap: 0.75rem; flex-wrap: wrap; margin: 2.25rem 0 1rem; }
  .controls input, .controls select {
    font: inherit; color: var(--parchment); background: var(--deck);
    border: 1px solid var(--rule); border-radius: 6px; padding: 0.55rem 0.8rem;
  }
  .controls input { flex: 1 1 16rem; }
  .controls input::placeholder { color: var(--salt); }

  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-weight: 500; color: var(--salt); font-size: 0.9rem;
    padding: 0 0.75rem 0.6rem; border-bottom: 1px solid var(--brass); }
  td { padding: 0.85rem 0.75rem; border-bottom: 1px solid var(--rule); vertical-align: top; }
  tbody tr:hover { background: var(--deck); }
  td.pirate { font: 400 1.3rem/1.3 "IM Fell English", Georgia, serif; white-space: nowrap; }
  td.reason { max-width: 26rem; overflow-wrap: anywhere; }
  td.muted, .muted { color: var(--salt); }
  td.nowrap { white-space: nowrap; }

  .notice { margin-top: 2.5rem; max-width: 34rem; }
  .notice h2 { font: 400 1.75rem/1.2 "IM Fell English", Georgia, serif; margin: 0 0 0.5rem; }
  .notice p { margin: 0 0 1.25rem; color: var(--salt); }
  .button { display: inline-block; background: var(--brass); color: var(--harbor); font-weight: 700;
    text-decoration: none; padding: 0.65rem 1.1rem; border-radius: 6px; }
  .button:hover { background: #d8b25c; }
  [hidden] { display: none !important; }

  @media (max-width: 44rem) {
    thead { display: none; }
    table, tbody, tr, td { display: block; }
    tr { padding: 0.9rem 0; border-bottom: 1px solid var(--rule); }
    td { border: 0; padding: 0.1rem 0; }
    td.pirate { font-size: 1.4rem; }
    td[data-label]::before { content: attr(data-label) ": "; color: var(--salt); }
  }
</style>
</head>
<body>
<main>
  <div class="topline">
    <span>Imperial Coalition</span>
    <span id="viewer" hidden>Signed in as <span id="viewer-name"></span>. <a href="/auth/logout">Sign out</a></span>
  </div>

  <h1>Blocklist</h1>
  <div class="rule"></div>
  <p class="lede" id="lede">Pirates our officers don't want aboard.</p>

  <section id="signed-out" class="notice" hidden>
    <h2 id="signed-out-title">Sign in to see the list</h2>
    <p id="signed-out-text">Use the Discord account that can see the blocklist channel.</p>
    <a class="button" href="/auth/login">Sign in with Discord</a>
  </section>

  <section id="list" hidden>
    <div class="controls">
      <input id="search" type="search" placeholder="Search pirate or reason" aria-label="Search pirate or reason">
      <select id="ocean" aria-label="Filter by ocean"><option value="">All oceans</option></select>
    </div>
    <table>
      <thead><tr><th>Pirate</th><th>Ocean</th><th>Reason</th><th>Added by</th><th>Added</th><th>Expires</th></tr></thead>
      <tbody id="rows"></tbody>
    </table>
    <p id="empty" class="notice muted" hidden></p>
  </section>
</main>
<script src="/app.js" defer></script>
</body>
</html>`;

export const APP_JS = `(() => {
  const $ = (id) => document.getElementById(id);
  const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
  const rel = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  let entries = [];
  const loginError = new URLSearchParams(location.search).get("error");

  function expiresText(unix) {
    if (!unix) return "Never";
    const days = Math.round((unix * 1000 - Date.now()) / 86400000);
    return days < 1 ? "Within a day" : rel.format(days, "day");
  }

  function cell(text, className, label) {
    const td = document.createElement("td");
    td.textContent = text;
    if (className) td.className = className;
    if (label) td.dataset.label = label;
    return td;
  }

  function render() {
    const q = $("search").value.trim().toLowerCase();
    const ocean = $("ocean").value;
    const shown = entries.filter((e) =>
      (!ocean || e.ocean === ocean) &&
      (!q || e.pirate.toLowerCase().includes(q) || e.reason.toLowerCase().includes(q)));

    const rows = $("rows");
    rows.replaceChildren(...shown.map((e) => {
      const tr = document.createElement("tr");
      tr.append(
        cell(e.pirate, "pirate"),
        cell(e.ocean, "muted", "Ocean"),
        cell(e.reason, "reason"),
        cell(e.addedBy, "muted", "Added by"),
        cell(dateFmt.format(new Date(e.addedAt * 1000)), "muted nowrap", "Added"),
        cell(expiresText(e.expiresAt), "muted nowrap", "Expires"),
      );
      return tr;
    }));

    const empty = $("empty");
    if (entries.length === 0) {
      empty.textContent = "No one is on the blocklist. Add a pirate with /block add in the blocklist channel.";
    } else if (shown.length === 0) {
      empty.textContent = "No pirates match that search.";
    }
    empty.hidden = shown.length > 0;
    rows.closest("table").hidden = shown.length === 0;
  }

  function showSignedOut(error) {
    $("signed-out").hidden = false;
    $("list").hidden = true;
    $("viewer").hidden = true;
    if (error === "no_access") {
      $("signed-out-title").textContent = "This account can't see the blocklist";
      $("signed-out-text").textContent = "The list is only visible to people who can see the blocklist channel on Discord. Ask an officer for access, or sign in with another account.";
    } else if (error === "login_failed") {
      $("signed-out-title").textContent = "Sign-in didn't finish";
      $("signed-out-text").textContent = "Discord didn't complete the sign-in. Try again.";
    }
  }

  async function load() {
    const res = await fetch("/api/web/blocklist", { credentials: "same-origin" });
    if (res.status === 401) return showSignedOut(loginError);
    if (res.status === 403) return showSignedOut("no_access");
    if (!res.ok) throw new Error("Status " + res.status);
    const data = await res.json();
    entries = data.entries;

    $("viewer-name").textContent = data.viewer;
    $("viewer").hidden = false;
    $("signed-out").hidden = true;
    $("list").hidden = false;
    const count = entries.length === 1 ? "1 pirate" : entries.length + " pirates";
    $("lede").innerHTML = "";
    $("lede").append("Pirates our officers don't want aboard: ", Object.assign(document.createElement("strong"), { textContent: count }),
      ". Officers change the list with ", Object.assign(document.createElement("code"), { textContent: "/block" }), " in the blocklist channel.");

    const select = $("ocean");
    const current = select.value;
    const oceans = [...new Set(entries.map((e) => e.ocean))].sort();
    select.replaceChildren(new Option("All oceans", ""), ...oceans.map((o) => new Option(o, o)));
    select.value = oceans.includes(current) ? current : "";
    render();
  }

  $("search").addEventListener("input", render);
  $("ocean").addEventListener("change", render);
  if (location.search) history.replaceState(null, "", "/");
  load().catch(() => {
    $("lede").textContent = "The list couldn't load. Refresh the page to try again.";
  });
  setInterval(() => { if (!document.hidden && !$("list").hidden) load().catch(() => {}); }, 120000);
})();`;
