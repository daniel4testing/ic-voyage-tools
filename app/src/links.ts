// Links to this app's GitHub repository. The build fills in the repository's name
// (see .github/workflows/build-app.yml); in a local build, help links are hidden.
const REPO = "GITHUB_REPOSITORY";
export const HELP_BASE = REPO.includes("/") ? `https://github.com/${REPO}/blob/main/docs/help` : null;
/** A help page, e.g. help("chat-log") → …/docs/help/chat-log.md */
export const help = (page = "README") => (HELP_BASE ? `${HELP_BASE}/${page}.md` : null);
