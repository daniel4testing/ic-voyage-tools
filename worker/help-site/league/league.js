// A list (of oceans, or of goods) closes with a click beside it or with Escape.
for (const pick of document.querySelectorAll(".pick")) {
  document.addEventListener("click", (e) => { if (!pick.contains(e.target)) pick.open = false; });
  pick.addEventListener("keydown", (e) => { if (e.key === "Escape" && pick.open) { pick.open = false; pick.querySelector("summary").focus(); } });
}
// The copy button on a crew's or a flag's page. Without scripts the link is still there to select.
const button = document.getElementById("copy"), link = document.getElementById("link");
if (button && link && navigator.clipboard) {
  button.hidden = false;
  link.addEventListener("focus", () => link.select());
  button.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(link.value); button.textContent = "Copied"; } catch { link.select(); button.textContent = "Press Ctrl+C"; }
    setTimeout(() => { button.textContent = "Copy the link"; }, 2500);
  });
}
