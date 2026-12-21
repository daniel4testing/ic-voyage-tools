// Santa hat (1.6.5): from Dec 15 to Jan 6 (the PC's own date) the header Barney wears a Santa hat.
// The hat is its own small SVG on top of him (index.html, .bn-hat); Barney's drawing never changes (docs/BARNEY.md).
// Only the pom-pom swings, and not when "Animate Barney" is off (look.css).

/** True from Dec 15 to Jan 6, both days included, in local time. */
export function inSantaSeason(now: Date = new Date()): boolean {
  const m = now.getMonth(), d = now.getDate();
  return (m === 11 && d >= 15) || (m === 0 && d <= 6);
}

/** Puts the hat on or takes it off; checks again every hour, so it also changes while the app stays open. */
export function startSantaHat(root: Document = document) {
  const apply = () => root.body.classList.toggle("bn-santa", inSantaSeason());
  apply();
  setInterval(apply, 60 * 60 * 1000);
}
