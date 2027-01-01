// Dragging along a good's line of days: the handle follows at once, and the map, the lists and the words come from that day's own
// page. Without this script the arrows beside the date do the same.
const box = document.querySelector(".drag"), slider = document.getElementById("days");
if (box && slider) {
  const days = JSON.parse(box.dataset.days), time = days.map((d) => Date.parse(d[0]) / 864e5), side = new URLSearchParams(location.search).get("side") === "sell", seen = new Map();
  const address = (day) => { const q = [day === box.dataset.newest ? "" : `at=${day}`, side ? "side=sell" : ""].filter(Boolean).join("&"); return location.pathname + (q ? `?${q}` : ""); };
  const nearest = (t) => time.reduce((best, x, i) => (Math.abs(x - t) < Math.abs(time[best] - t) ? i : best), 0);
  const asked = new URLSearchParams(location.search).get("at");
  let now = Math.max(0, days.findIndex((d) => d[0] === (asked || box.dataset.newest))), timer = 0, turn = 0;
  if (asked && days[now][0] !== asked) now = days.length - 1;
  const show = (i) => {
    for (const svg of box.querySelectorAll(".days")) {
      const [x, y] = JSON.parse(svg.dataset.at)[i];
      svg.querySelector(".hand").setAttribute("transform", `translate(${x} 0)`); svg.querySelector(".knob").setAttribute("transform", `translate(0 ${y})`);
    }
    document.getElementById("usual").textContent = days[i][1];
    slider.setAttribute("aria-valuetext", `${days[i][2]}, ${days[i][1]}`);
  };
  const load = async (i) => {
    const mine = ++turn, to = address(days[i][0]);
    document.body.classList.add("busy");
    try {
      if (!seen.has(to)) { const res = await fetch(to); if (!res.ok) throw new Error(res.status); seen.set(to, await res.text()); }
      if (mine !== turn) return; // dragged on meanwhile
      const page = new DOMParser().parseFromString(seen.get(to), "text/html");
      for (const id of ["say", "map", "lists"]) document.getElementById(id).replaceWith(document.adoptNode(page.getElementById(id)));
      history.replaceState(null, "", to);
    } catch { if (mine === turn) location.href = to; } finally { if (mine === turn) document.body.classList.remove("busy"); }
  };
  slider.min = time[0]; slider.max = time[time.length - 1]; slider.step = 1; slider.value = time[now]; slider.hidden = false; document.getElementById("how").hidden = false; show(now);
  slider.addEventListener("keydown", (e) => { // an arrow key goes to the next day that has prices, not into a gap
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
    if (!by) return;
    e.preventDefault(); const i = Math.min(days.length - 1, Math.max(0, now + by));
    if (i !== now) { slider.value = time[i]; move(i); }
  });
  const move = (i) => { if (i === now) return; now = i; show(i); clearTimeout(timer); timer = setTimeout(() => load(i), 140); };
  slider.addEventListener("input", () => move(nearest(+slider.value)));
  slider.addEventListener("change", () => { slider.value = time[now]; });
}
