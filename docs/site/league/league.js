// The copy button on a crew's page. Without scripts the link is still there to select.
const button = document.getElementById("copy"), link = document.getElementById("link");
if (button && link && navigator.clipboard) {
  button.hidden = false;
  link.addEventListener("focus", () => link.select());
  button.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(link.value); button.textContent = "Copied"; } catch { link.select(); button.textContent = "Press Ctrl+C"; }
    setTimeout(() => { button.textContent = "Copy the link"; }, 2500);
  });
}
