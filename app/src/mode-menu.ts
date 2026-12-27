// The two lists in the top bar: the button that says what Barnacle does now (Pillage, SMH, Shoppes), and the one with your
// pirate's name, for your page and your full history. They're there in every mode.
import { $ } from "./util";

/** Shows which mode is on: the id of its button in the list. */
export function show(id: string) {
  for (const b of $("mode-menu").querySelectorAll("button")) { b.classList.toggle("on", b.id === id); b.setAttribute("aria-checked", String(b.id === id)); }
  $("mode-name").textContent = $(id).querySelector("b")!.textContent;
  $("mode-btn").setAttribute("aria-label", `Mode: ${$("mode-name").textContent}`);
}
/** A button and the list it opens. */
function list(name: "mode" | "you") {
  const btn = $(`${name}-btn`), menu = $(`${name}-menu`), all = [...menu.querySelectorAll("button")], inside = (e: EventTarget | null) => !!(e as Element | null)?.closest(`.${name}-pick`);
  const toggle = (open: boolean, focus = false) => {
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) (all.find((b) => b.classList.contains("on")) ?? all[0]).focus({ preventScroll: true });
    else if (focus) btn.focus();
  };
  const shut = () => { if (!menu.hidden) toggle(false); };
  btn.addEventListener("click", () => toggle(menu.hidden));
  for (const b of all) b.addEventListener("click", () => toggle(false, true));
  document.addEventListener("pointerdown", (e) => { if (!inside(e.target)) shut(); });
  menu.addEventListener("focusout", (e) => { if (e.relatedTarget && !inside(e.relatedTarget)) shut(); });
  menu.addEventListener("keydown", (e) => {
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === "ArrowDown" ? at + 1 : e.key === "ArrowUp" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : null;
    if (e.key === "Escape") { e.stopPropagation(); toggle(false, true); }
    if (to === null) return;
    e.preventDefault();
    all[(to + all.length) % all.length].focus();
  });
}
/** The pirate's name comes first: Barney makes room for it, and then the buttons get smaller. */
export function fit() {
  const bar = document.querySelector<HTMLElement>("header.bar")!, name = $("who");
  bar.classList.remove("tight", "tighter");
  for (const less of ["tight", "tighter"]) if (name.scrollWidth > name.clientWidth) bar.classList.add(less);
}
export function setup() {
  list("mode"); list("you");
  new ResizeObserver(fit).observe(document.querySelector("header.bar")!);
  const words = new MutationObserver(fit);
  for (const e of [$("who"), $("mode-name")]) words.observe(e, { childList: true, characterData: true, subtree: true });
  void document.fonts?.ready.then(fit);
}
