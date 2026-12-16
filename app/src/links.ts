// The help site. Its pages are built from docs/help (see worker/scripts/build-help.mjs) and served
// by the Worker on this address. Links open in the officer's web browser.
// barnacle.here from the 1.6.0 release (its Worker goes live then); betas keep the address that works today.
export const HELP_SITE = "https://helpme.ostras.net";
/** A help page, optionally a section: help() → the help home, help("pillage#paying") → …/pillage#paying */
export const help = (page = "") => `${HELP_SITE}/${page === "README" ? "" : page}`;
