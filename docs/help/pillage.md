# Pillages and greedy pay

The **Pillage** tab follows your pillage from the chat log: every battle, its result, and every greedy hit. The list shows the last 5 battles; **Show earlier battles** above it brings back the rest. The totals always count every battle.

## Greedies: this battle or the whole pillage

The switch above the greedy list chooses what you see.

**Battle** counts live as greedies happen in the battle being fought:

![This battle](img/greedies-this-battle.png)

**Pillage** shows the totals and the pay. Greedies from the battle being fought show as **+N now**. They count for pay once the battle is won, or once it's over if your rules count all battles.

![Whole pillage](img/greedies-whole-pillage.png)

## Pay rules

Open **Pay rules** under the list.

![Pay rules](img/pay-rules.png)

- **PoE per greedy**: a set amount for each greedy hit.
- **Minimum greedies** and **most per pirate**.
- **Count greedies from**: won battles only, or all battles.
- **Skip** pirates who were planked or left the ship.
- **Top basher bonus**: extra pay for whoever has the most greedy hits, for **the whole pillage** or **each battle**. In a tie, everyone tied gets the full bonus, or they share it. The bonus is added on top of greedy pay.

You never pay yourself.

### Pay limits

To stop mistakes (and tricks, see below), pay has limits: **up to 5,000 PoE per greedy** and a **100,000 top basher bonus**. Typing more lowers it to the limit.

For an unusual pillage, tick **Allow higher pay**: the limits go up to **15,000 per greedy** and a **500,000 bonus**. That's the most the app ever pays. The switch is only for your PC: a hand-off code never turns it on for anyone else.

The old "share a total by greedies" way of paying was removed in 1.5.6, because nobody used it. If you had it set, the app goes back to 5,000 per greedy.

## Paying

**Pay N pirates** types `/pay Name amount` into the game for each pirate, one at a time, and waits for the game's "Success" line before the next. If the game asks you to confirm a payment, confirm it there.

If the game says a pirate **isn't online**, they're marked **Offline: not paid** and left out of the next payments, so the button stops asking for them. When they're back, click **Try again** next to their name: they're included again with everything they're owed.

You can pay after every battle: the app remembers how much each pirate has been paid. If they land more greedies later, the list shows **"200 more owed"** (for example) and the next payment sends only the difference.

## Greedy count in vessel chat

Tick **Post each battle's greedies automatically when it ends** to post the greedies from the battle just fought. Under **Post to vessel chat now**, **Post this battle** and **Post pillage total** post either one whenever you want (with the tickbox off too), and **Copy** next to each puts it on the clipboard instead. A long list carries on over the next lines, without repeating the label.

The game's chat only takes a short line at a time, so when you **Copy** a long list, Barnacle copies the first line and shows the rest underneath. Paste the first one in the game, then press **Copy** next to line 2, and so on.

## Handing over the pillage

When someone else takes over the pillage, they can pick up where you left off, so nobody is paid twice or missed.

1. You: **Hand off this pillage** (under the greedy list), then **Copy the code** and send it to them. It's a short code like **BRN-K7Q2-M9XD** that you can type in game chat; it works for 24 hours. Making a code needs a Discord sign-in: if you're not signed in, the button is right there. (Taking over doesn't need one.) It holds the battles, greedies, who was planked or left, who's been paid, your pay rules and the Crew tab's list. No chat. The Crew tab only lists pirates who came aboard after you, so the code fills in the ones the other pirate saw first.
2. Them: **Take over a pillage**, type or paste the code, check the preview, and click **Take over**.

The code is a snapshot. Both apps keep counting from their own chat logs, but payments made after the hand-off aren't shared, so from then on only the pirate who took over should pay. (Live shared pillages are [planned](roadmap.md).)

The preview shows who the code **says** it's from (anyone can type any name in a code), their pay rules next to yours, and who it marks as already paid. Check those before taking over.

**Use their pay rules too** only works if their rules are within your [pay limits](#pay-limits). If they go over (for example, someone sends a code with a huge rate), your own rules stay and the app tells you why. A code can't change your limits.

![Handing off a pillage](img/handoff-give.png)

From then on their app carries on counting from their own chat log. Pirates you already paid show as **Paid**, and **Pay** only pays what's still owed. It works mid-battle too.

## After the pillage

The game ends a pillage when the booty is divided. If yours stops without that (the voyage was abandoned, you're leaving, or you just want to stop counting), click **End pillage** at the bottom of the tab: the pillage goes into History, its counts stay on screen so you can still pay, and the next pillage starts fresh. **Start a new pillage** clears the tab; a pillage that hasn't ended is saved to History first, so nothing is lost.

When the booty is divided, a **Pillage summary** appears (battles, plunder, greedies, time, pay sent), with **Copy** and **Post to vessel**. Its greedies and top greedier follow your pay rules: with "won battles only", greedies from lost battles aren't counted there either.

**Thank the crew at the end**, at the bottom of the tab, is on unless you untick it. When **you** divide the booty after a pillage with at least one battle, Barnacle posts one line in vessel chat a few seconds later:

> Thanks for jobbing, mates! This pillage was powered by Barnacle, the definitive Voyage Tools for YPP. Get it here: https://barnacle.here/download

It's posted once, and only by the pirate who divided, so the crew doesn't see it twice when several of you use Barnacle. It waits for your puzzle, and it's skipped if you're away, still typing, or another program is in front. A pillage you end with **End pillage** posts nothing: use **Copy** next to the tickbox and paste it yourself.

**History** (top of the tab) keeps finished pillages and hunts, with this week's numbers and **Copy as a table** for spreadsheets. **Clear history** erases all of it, the full history too.

## Kraken's blood and the route

Under the battles, **Kraken's blood?** asks about the last battle you won: the chat log never says it, so tap **Yes** or **No**. **Route** takes a name of your own, a start island and a finish island. Type a few letters and pick the island from the list. Both are optional, and you can add or change them later.

## Full history

**Open full history** (in History) opens a second window with every pillage, Atlantis run and kraken run Barnacle has saved since 1.8. It's all kept on your PC.

- **PoE per pirate** is your own cut after each battle, as the game wrote it. The division is added to your PoE for the pillage.
- Choose **7 days**, **30 days** or **All**, one route or one ship. The totals, the best battles and the groups by route and ship follow your choice.
- Click a date to open a pillage: each battle, Kraken's blood, who navigated, notes, the route and who was aboard.

**Your own runs and jobbing.** Whoever divides the booty ran the pillage. Yours are under **My runs**. When someone else divided it, it's under **Jobbing** with their name, and never counts in your totals. If Barnacle didn't see the division, it asks **Who ran this one?** and leaves the run out of the totals until you answer.

**Edit** changes anything that's wrong. The game's own number is kept, and **Put back** brings it back. A run with a changed number is marked **Some numbers edited**, or **Manually edited** when every number was changed. Names, routes, Kraken's blood and notes never add a mark.

**Delete** takes out one run, or several with **Select**. **Undo** shows right after, and **Recently deleted** keeps them for 30 days.

**Another PC.** At the bottom of the window, **Save to a file** puts this pirate's history in your Downloads folder. Copy the file to the other PC and click **Load a file** there. It only adds what's missing. The file has the names of pirates who sailed with you, so keep it to yourself.

**Your pirate page.** **My page on the web** (in History) makes [a page about your pirate](pirate-page.md), with what you choose to show.

**Past runs.** **Add past runs from my chat log** (in History) reads your whole chat log once and adds the pillages and Atlantis runs it finds. Only runs whose booty division is in the log are added, and none is added twice.
