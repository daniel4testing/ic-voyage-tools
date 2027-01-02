// The Microsoft Store edition is built with VITE_STORE=1. The Store installs and updates it, so its
// own updater stays off; everything else is the same as the GitHub edition.
export const STORE = import.meta.env.VITE_STORE === "1";
/** Barnacle for Business comes with 2.0. The 1.8 branch goes by the version number here; its version of this file wins when it's merged in. */
export const SHOPPES = true;
