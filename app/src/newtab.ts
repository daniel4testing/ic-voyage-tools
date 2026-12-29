// The main window's part of what 2.0's other windows need: opening help and the coffee page for them, and "New in 2.0" (or 1.8).
import { openUrl } from "@tauri-apps/plugin-opener";
import { talk } from "./biz-art";
import { SAYINGS } from "./biz-sayings";
import { SHOPPES } from "./edition";
import { COFFEE_URL } from "./coffee";
import { help } from "./links";
import { LINK_CHANNEL, type LinkNote } from "./window-help";
import { $ } from "./util";

const SEEN = SHOPPES ? "ivt_new_20" : "ivt_new_18";

export function setupNew(o: { shoppes: () => void; kraken: () => void; bugle: () => void; closed: () => void }) {
  new BroadcastChannel(LINK_CHANNEL).onmessage = (e: MessageEvent<LinkNote>) => {
    if ("coffee" in e.data) void openUrl(COFFEE_URL);
    else if (/^[a-z-]+(#[a-z0-9-]+)?$/.test(e.data.help)) void openUrl(help(e.data.help));
  };
  // Somebody new gets the setup guide instead: it isn't news to them
  if (!localStorage.getItem("ivt_guide_done") && !localStorage.getItem("ivt_log_paths")) localStorage.setItem(SEEN, "1");
  const card = $("new20");
  let quiet = false;
  const draw = () => { card.hidden = quiet || localStorage.getItem(SEEN) === "1"; };
  $("new20-barney").replaceChildren(talk("cheer", SAYINGS.new20));
  $("new20-close").addEventListener("click", () => { localStorage.setItem(SEEN, "1"); draw(); o.closed(); });
  if (SHOPPES) $("new20-shoppes").addEventListener("click", o.shoppes);
  else $("new20-kraken").addEventListener("click", o.kraken);
  $("new20-bugle").addEventListener("click", o.bugle);
  draw();
  return { /** Not during a battle, or with warnings showing. */ busy(b: boolean) { quiet = b; draw(); } };
}
