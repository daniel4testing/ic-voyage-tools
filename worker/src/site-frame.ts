// The one menu on top of barnacle.here's pages and the list of pages at the bottom. The Worker's own pages use it, and so does
// scripts/build-help.mjs for the front page and the help pages, so this file imports nothing. The look is docs/site/tools/site.css.
// A new page for everybody belongs in LISTS. Pages that are only for the app's links, or unlisted on purpose, don't.
const DISCORD = "https://discord.gg/Ae5wU2MKzx", COFFEE = "https://buymeacoffee.com/barnacledev", SOURCE = "https://github.com/daniel4testing/ic-voyage-tools";
export type Part = "app" | "tools" | "help" | "";
export const SITE_CSS = '<link rel="stylesheet" href="/site.css">';

/** `ocean`: the ocean the page is about, in small letters, so the menu stays on it. */
export const siteBar = (here: Part, ocean = "emerald") => `<header class="site"><div><a class="home" href="/"><img src="/img/barnacle-icon.png" alt="" width="34" height="34">Barnacle</a><nav aria-label="Barnacle">${([["app", "The app", "/"], ["tools", "Ocean tools", `/${ocean}`], ["help", "Help", "/help"]] as const).map(([k, t, to]) => `<a href="${to}"${k === here ? ' class="on"' : ""}>${t}</a>`).join("")}<a href="${DISCORD}">Discord</a></nav><a class="cof" href="${COFFEE}">Buy Barney a coffee</a></div></header>`;

const LISTS = (o: string): [string, [string, string][]][] => {
  const at = o === "emerald" ? "" : `/${o}`;
  return [
    ["The app", [["Download", "/download"], ["What's coming", "/roadmap"], ["What it can and can't do", "/security"], ["Source code", SOURCE]]],
    ["Ocean tools", [["The ship's log", `/${o}`], ["The Barnacle Bugle", `/bugle/papers/${o}`], ["Crew League", `/league${at}`], ["Blockade League", `/league/blockades${at}`], ["Market", `/market${at}`]]],
    ["The Bugle, delivered", [["In Discord or on your phone", "/bugle/get"], ["In a feed reader", "/bugle/feed.xml"]]],
    ["Help", [["All help pages", "/help"], ["Something wrong?", "/troubleshooting"], ["Contact", "/contact"], ["Privacy", "/privacy"], ["Terms", "/terms"]]],
  ];
};
/** `note`: about this page, above the list. `more`: after the last line. */
export const siteFoot = (note = "", ocean = "emerald", more = "") => `<footer class="sitefoot">${note ? `<p class="note">${note}</p>` : ""}<div>${LISTS(ocean).map(([name, links]) => `<nav aria-label="${name}"><b>${name}</b>${links.map(([t, to]) => `<a href="${to}">${t}</a>`).join("")}</nav>`).join("")}</div><p>Made by players. Not made or endorsed by Grey Havens.${more ? ` ${more}` : ""}</p></footer>`;
