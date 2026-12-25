// The one button in the top bar that says what Barnacle does now (Pillage, SMH, Shoppes), and the list it opens.
import { $ } from "./util";

const all = () => [...$("mode-menu").querySelectorAll<HTMLButtonElement>("button")];
function toggle(open: boolean, focus = false) {
  $("mode-menu").hidden = !open;
  $("mode-btn").setAttribute("aria-expanded", String(open));
  if (open) (all().find((b) => b.classList.contains("on")) ?? all()[0]).focus({ preventScroll: true });
  else if (focus) $("mode-btn").focus();
}
/** Shows which mode is on: the id of its button in the list. */
export function show(id: string) {
  for (const b of all()) { b.classList.toggle("on", b.id === id); b.setAttribute("aria-checked", String(b.id === id)); }
  $("mode-name").textContent = $(id).querySelector("b")!.textContent;
  $("mode-btn").dataset.icon = $(id).dataset.icon;
  $("mode-btn").setAttribute("aria-label", `Mode: ${$("mode-name").textContent}`);
}
export function setup() {
  const menu = $("mode-menu"), shut = () => { if (!menu.hidden) toggle(false); };
  $("mode-btn").addEventListener("click", () => toggle(menu.hidden));
  for (const b of all()) b.addEventListener("click", () => toggle(false, true));
  document.addEventListener("pointerdown", (e) => { if (!(e.target as Element).closest(".mode-pick")) shut(); });
  menu.addEventListener("focusout", (e) => { if (e.relatedTarget && !(e.relatedTarget as Element).closest(".mode-pick")) shut(); });
  menu.addEventListener("keydown", (e) => {
    const list = all(), at = list.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : null;
    if (e.key === "Escape") { e.stopPropagation(); toggle(false, true); }
    if (to === null) return;
    e.preventDefault();
    list[(to + list.length) % list.length].focus();
  });
}
