// The Microsoft Store edition is built with VITE_STORE=1. The Store installs and updates it, so its
// own updater stays off; everything else is the same as the GitHub edition.
export const STORE = import.meta.env.VITE_STORE === "1";
