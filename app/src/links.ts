// The help site. Its pages are built from docs/help (see worker/scripts/build-help.mjs) and served
// by the Worker on this address. Links open in the officer's web browser.
// barnacle.here since 1.6.0 (beta 9.16 on); helpme.ostras.net keeps working for older versions.
export const HELP_SITE = "https://barnacle.here";
/** A help page, optionally a section: help() → the help home, help("pillage#paying") → …/pillage#paying */
export const help = (page = "") => `${HELP_SITE}/${page === "README" ? "" : page}`;
