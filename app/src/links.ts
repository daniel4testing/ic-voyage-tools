// The help site. Its pages are built from docs/help (see worker/scripts/build-help.mjs) and served
// by the Worker on this address. Links open in the officer's web browser.
// barnacle.here from the 1.6.0 release (its Worker goes live then); betas keep the address that works today.
export const HELP_SITE = "https://barnacle.here";
/** A help page, optionally a section: help() → the help home (/help; "/" is the front page from 1.6.0), help("pillage#paying") → …/pillage#paying */
export const help = (page = "") => `${HELP_SITE}/${page === "" || page === "README" ? "help" : page}`;
/** The Barnacle Discord server's invitation (the same one the help pages use). */
export const DISCORD_INVITE = "https://discord.gg/Ae5wU2MKzx";
