// Which help page the "?" beside each heading opens, in the windows of 2.0 (window-help.ts puts them there). The Worker's
// tests check that every page and section here is real, and the click-through tests that no heading was left without one.
export type Pages = Record<string, string>;
export const BUSINESS_HELP: Pages = {
  "Your shoppes and stalls, in one place": "shoppes", "All shoppes": "shoppes", "Getting started": "shoppes#your-first-time",
  "Add a shoppe": "shoppes#adding-a-shoppe", "Add my shoppes": "shoppes#adding-a-shoppe",
  "Barnacle Health": "shoppe-health", "Needs you": "shoppes#inside-a-shoppe", "Profit": "shoppe-ledger#how-profit-is-worked-out", "Best sellers": "shoppe-ledger#how-profit-is-worked-out", "To restock": "shoppe-stock#what-to-get", "Closest goal": "shoppe-goals", "Settings": "shoppes#settings", "Notes": "shoppes#inside-a-shoppe", "About": "shoppes#settings", "About this shoppe": "shoppes#settings",
  "On your pirate page": "pirate-page#your-shoppes-on-it",
  "Orders": "shoppe-orders", "To order": "shoppe-orders#reminders-to-order",
  "Ready": "shoppe-orders#what-the-orders-tab-shows", "Being made": "shoppe-orders#what-the-orders-tab-shows", "Not started": "shoppe-orders#what-the-orders-tab-shows", "Abandoned": "shoppe-orders#what-the-orders-tab-shows",
  "Restock": "shoppe-stock", "Paste your stock and prices": "shoppe-stock#pasting-prices-and-stock", "To get": "shoppe-stock#what-to-get", "In the hold": "shoppe-stock#in-the-hold",
  "Prices": "shoppe-prices", "Others sell cheaper": "shoppe-prices", "Others pay more": "shoppe-prices", "Prices on your island": "shoppe-prices", "What you sell": "shoppe-prices#what-you-sell", "What you buy": "shoppe-prices#what-you-buy",
  "Costs": "shoppe-costs", "Less than it costs you": "shoppe-costs#selling-at-a-loss", "What a bid ticket costs": "shoppe-costs#working-out-a-bid", "Prices from your bid tickets": "shoppe-costs#prices-from-your-bid-tickets", "Sold on the dock": "shoppe-costs#how-its-worked-out", "Made to order": "shoppe-costs#made-to-order", "New in the game": "shoppe-costs#made-to-order", "What you pay for materials": "shoppe-costs#your-own-prices", "Doubloons": "shoppe-costs#doubloons", "Your prices": "shoppe-stock#pasting-prices-and-stock", "Waiting for a price": "shoppe-costs#when-something-is-missing", "What this shoppe pays, an hour": "shoppe-staff#pay", "What your shoppes pay, an hour": "shoppe-staff#pay",
  "Supply run": "shoppe-supply", "What to get": "shoppe-supply#what-to-get", "Add something to get": "shoppe-supply#what-to-get", "Every way to get it": "shoppe-supply#choosing-another-way", "Make it or buy it": "shoppe-supply#choosing-another-way", "What it's for": "shoppe-supply#changing-the-list",
  "Is a bid ticket worth it?": "shoppe-supply#is-a-bid-ticket-worth-it", "The route": "shoppe-supply#the-trip", "Does it fit?": "shoppe-supply#the-trip", "Before you go": "shoppe-supply#the-trip", "Stops": "shoppe-supply#the-trip", "Send to my phone": "shoppe-supply#on-your-phone",
  "Goals": "shoppe-goals", "Goals for this shoppe": "shoppe-goals", "No goals yet": "shoppe-goals#making-a-goal", "A new goal": "shoppe-goals#making-a-goal", "Change this goal": "shoppe-goals#making-a-goal",
  "Set up this shoppe": "shoppe-orders#setting-up-a-shoppe",
  "Edit the orders": "shoppe-orders#changing-them-by-hand", "Remind me to order": "shoppe-orders#reminders-to-order", "Edit stock and prices": "shoppe-stock#changing-them-by-hand", "Add a record": "shoppe-ledger#writing-or-changing-a-record",
  "Recipes": "shoppe-recipes", "Pick the colors": "shoppe-recipes#colors", "Production tree": "shoppe-recipes#the-production-tree", "Labor": "shoppe-recipes#labor", "What to do": "shoppe-recipes#sending-it-to-your-shoppes", "Send to your shoppes": "shoppe-recipes#sending-it-to-your-shoppes",
  "Staff": "shoppe-staff", "No staff yet": "shoppe-staff", "Add staff": "shoppe-staff#basic-skilled-or-expert", "Everyone": "shoppe-staff#basic-skilled-or-expert", "More labor than it can use": "shoppe-staff#too-much-labor", "How much labor it has": "shoppe-staff#the-labor-bar",
  "Ledger": "shoppe-ledger", "Paste your Building Records": "shoppe-ledger#getting-the-records-in", "Nothing here yet": "shoppe-ledger#getting-the-records-in", "Which shoppe are these from?": "shoppe-ledger#getting-the-records-in",
  "Some records may be missing": "shoppe-ledger#when-something-is-missing", "What are these?": "shoppe-ledger#lines-barnacle-doesnt-know", "Week by week": "shoppe-ledger#the-numbers-at-the-top", "By shoppe": "shoppe-ledger#the-numbers-at-the-top",
  "What earned the most": "shoppe-ledger#how-profit-is-worked-out", "Where it came from": "shoppe-ledger#where-it-came-from-and-where-it-went", "Where it went": "shoppe-ledger#where-it-came-from-and-where-it-went", "Taken out for yourselves": "shoppe-ledger#how-profit-is-worked-out", "Moved between your shoppes": "shoppe-ledger#goods-moved-between-your-shoppes", "Every record": "shoppe-ledger#every-record",
  "Share this shoppe": "shoppe-sharing", "Join a shoppe": "shoppe-sharing#joining-a-shoppe", "Invite to several shoppes": "shoppe-sharing#several-shoppes-at-once", "Who runs it": "shoppe-sharing#inviting-a-manager", "Latest changes": "shoppe-sharing#latest-changes", "Stop sharing": "shoppe-sharing#leaving-or-stopping", "Leave this shoppe": "shoppe-sharing#leaving-or-stopping",
  "On your phone": "shoppe-phone", "Link your phone": "shoppe-phone#linking-a-phone", "Your phones": "shoppe-phone#linking-a-phone", "Turn it off": "shoppe-phone#what-goes-online",
  "Even with your PC off": "shoppe-phone#what-you-get", "While Barnacle is open on your PC": "shoppe-phone#what-you-get", "At the market": "shoppe-phone#what-you-get",
};
export const HISTORY_HELP: Pages = {
  "History": "history", "New here?": "history#your-first-time", "How the booty grows": "history#the-numbers-at-the-top", "By route": "history#the-numbers-at-the-top", "By ship": "history#the-numbers-at-the-top",
  "Best battles": "history#the-numbers-at-the-top", "Pirates who sailed with you": "history#the-numbers-at-the-top",
  "Your Atlantis runs": "history#atlantis-and-kraken-runs", "Ink brought aboard": "history#atlantis-and-kraken-runs", "Who brought what": "history#atlantis-and-kraken-runs", "The booty": "history#atlantis-and-kraken-runs",
  "Pillages": "history#opening-a-run", "Atlantis runs": "history#opening-a-run", "Kraken runs": "history#opening-a-run", "Recently deleted": "history#changing-and-deleting", "Moving to another PC": "history#moving-to-another-pc",
};
export const PAGE_HELP: Pages = {
  "My page": "pirate-page", "Open the game first": "pirate-page#making-it", "Sign in first": "pirate-page#making-it", "That didn't work": "pirate-page#making-it", "That's you!": "pirate-page#making-it",
  "New here?": "pirate-page#making-it", "What shows, in this order": "pirate-page#what-it-can-show", "Duty stats": "pirate-page#your-duty-stats", "Shoppes on your page": "pirate-page#your-shoppes-on-it", "Picture": "pirate-page#what-it-can-show", "Look": "pirate-page#what-it-can-show",
};
/** Headings with a name in them: "Is Test Forge yours?" */
export const NAMED: [RegExp, string][] = [
  [/^Is .+ yours\?$/, "shoppe-orders#is-this-shoppe-yours"], [/^How (do you get|did you get the) /, "shoppe-recipes#the-production-tree"], [/^What an order .*costs others$/, "shoppe-costs#made-to-order"],
  [/^Is .+ your pirate\?$/, "pirate-page#making-it"], [/^A page for /, "pirate-page#making-it"], [/^Two people say /, "pirate-page#if-somebody-else-says-the-pirate-is-theirs"],
];
