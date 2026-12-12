# Pillages and greedy pay

The **Pillage** tab follows your pillage from the chat log: every battle, its result, and every greedy hit.

## Greedies: this battle or the whole pillage

The switch above the greedy list chooses what you see.

**This battle** counts live as greedies happen in the battle being fought:

![This battle](img/greedies-this-battle.png)

**Whole pillage** shows the totals and the pay. Greedies from the battle being fought show as **+N now**. They count for pay once the battle is won, or once it's over if your rules count all battles.

![Whole pillage](img/greedies-whole-pillage.png)

## Pay rules

Open **Pay rules** under the list.

![Pay rules](img/pay-rules.png)

- **How to pay**: a set amount per greedy, or a total shared by greedies.
- **Minimum greedies** and **most per pirate**.
- **Count greedies from**: won battles only, or all battles.
- **Skip** pirates who were planked or left the ship.
- **Top basher bonus**: extra pay for whoever has the most greedy hits, for **the whole pillage** or **each battle**. In a tie, everyone tied gets the full bonus, or they share it. The bonus is added on top of greedy pay.

You (the officer) are never paid.

## Paying

**Pay N pirates** types `/pay Name amount` into the game for each pirate, one at a time, and waits for the game's "Success" line before the next. If the game asks you to confirm a payment, confirm it there.

If the game says a pirate **isn't online**, they're marked **Offline: not paid** and left out of the next payments, so the button stops asking for them. When they're back, click **Try again** next to their name: they're included again with everything they're owed.

You can pay after every battle: the app remembers how much each pirate has been paid. If they land more greedies later, the list shows **"200 more owed"** (for example) and the next payment sends only the difference.

## Greedy count in vessel chat

**When a battle ends › Post the greedy count to vessel chat** posts that battle's greedies and the running total. **Post greedy count now** posts it on demand.

## Handing over to another officer

When another officer takes over the pillage, they can pick up where you left off, so nobody is paid twice or missed.

1. You: **Hand off this pillage** (under the greedy list), then **Copy the code** and send it to them (a Discord DM is fine). It holds the battles, greedies, who was planked or left, who's been paid, and your pay rules. No chat.
2. Them: **Take over a pillage**, paste the code, check the preview, and click **Take over**.

![Handing off a pillage](img/handoff-give.png)

From then on their app carries on counting from their own chat log. Pirates you already paid show as **Paid**, and **Pay** only pays what's still owed. It works mid-battle too.

## After the pillage

When the booty is divided, a **Pillage summary** appears (battles, plunder, greedies, time, pay sent), with **Copy** and **Post to vessel**. Its greedies and top greedier follow your pay rules: with "won battles only", greedies from lost battles aren't counted there either. **History** (top of the tab) keeps finished pillages and hunts, with weekly totals and **Copy as a table** for spreadsheets.
