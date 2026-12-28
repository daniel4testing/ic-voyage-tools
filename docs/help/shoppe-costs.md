# What things cost you to make

Costs shows what each thing costs you to make there: materials at what your shoppe pays for them, plus the labor at its wages and the sales tax. Beside it is your selling price and what's left.

![What each thing costs you to make](img/shoppe-costs.png)

## Finding a product

Products are always listed by type: a shipyard starts with limited edition ships, then ships, then bludgeons, and an apothecary has potions, paints, enamels, dyes and so on. The buttons on top have one for each type. Click the ones you want to see, as many as you like, and **Everything** to see them all again. **Find a product** looks for a name.

## How it's worked out

- **Materials:** Barnacle uses your **buying** price, unless you say you get it [another way](#how-you-get-it). **Use/Cost** in the game is something else: what you charge others for a material in an order. It only stands in for things you don't buy.
- **Wages:** what you **pay** for an hour, not what you charge customers for it. Fill them in right there or on **Staff**, or open **Wages and Charged rates** or **Staff** there while Barnacle watches the game. The game keeps paying staff what you offered on the day they took the job. So when some staff have [their own pay](shoppe-staff.md#pay), Barnacle counts what the ones who can do that labor are paid, on average.
- **Sales tax:** you pay it on every order, also your own ones to sell on the dock: the tax values of all the materials and of the hours of labor. The game can change those values without notice, so Barnacle reads your ocean's public Tax Rates page again every hour while you look at costs, and says from when they are. **Check again** reads them right away. If it couldn't yet, it says so and calls what's left "before tax".
- **Doubloons:** some orders take doubloons to deliver. They only count when you [switch them on](#doubloons).
- **Limited editions:** some ships and paints can only be ordered for a month or so. Costs shows the ones that can be ordered now, and any others you still have. Barnacle asks barnacle.here which ones those are when this window opens, so a new month doesn't need an update.

## Made to order

Ships, swords, bludgeons, mugs, potions, clothes and furniture aren't sold on the dock: the game makes them for whoever orders. They have their own list, with the **order price** instead of a selling price. It's added up the way the game does it:

- the **Use/cost** of the materials, from the prices you pasted
- the labor at what you **charge**: open **Wages and Charged rates** in the game while Barnacle watches
- the sales tax
- your own **price adjustment**, from the game's **Products** table

To paste that table, open the prices page in the game, double-click **Products**, and paste it in the shoppe here. While Barnacle watches the game, it comes in by itself. Barnacle then also knows what the shoppe takes orders for, and **Show** can leave out the rest. When the game has something new that Barnacle doesn't know, its name shows under **New in the game**.

When the buyer picks the colors, the cost starts with "from": it's the least it can be, with the cheapest colors you have a price for. **Open recipe** lets you [pick the colors](shoppe-recipes.md#colors). Some things also need a design. Barnacle says so, but doesn't count what the design costs.

## Doubloons

On the doubloon oceans, paints, ships, swords, clothes and many other things take doubloons to deliver, on top of the PoE. Whoever delivers the order pays them.

1. Open **Costs** in a shoppe, or a recipe, and tick **Count doubloons**.
2. Type what one doubloon costs you. That counts for everything on that ocean, until you change it.

Now each product says how many doubloons an order takes. A paint's doubloons are for an order of 12.

- **Sold on the dock:** the doubloons are part of the cost, because you deliver your own orders. The profit counts them too, also in the ledger.
- **Made to order:** you see the price as it was, and under it the price **with doubloons**. The one who ordered it pays them, so they don't lower your profit.
- **In a recipe:** the doubloons of every order in it count, also those for its parts.

The numbers come from YPPedia, the game's wiki. A **?** means it has no number, and a **+** means that color takes more, but the wiki doesn't say how much. To put a number right, open the recipe and type it under **Doubloons for one order**. Nothing costs doubloons on Cerulean, so the switch isn't there.

## When something is missing

**Waiting for a price** says what Barnacle still needs for each product: a wage, or the price of a material. [Paste the prices](shoppe-stock.md#pasting-prices-and-stock) to fill in most of them at once, and type the others under **What you pay for materials**.

## Selling at a loss

A wage goes up, or iron gets dearer, and a price that used to be fine now loses you PoE. **Less than it costs you**, at the top of Costs, lists every price that brings in less than you pay:

![Prices that are less than they cost you](img/shoppe-losses.png)

- **What you sell on the dock:** your selling price is under what one costs you to make, or to buy.
- **One order:** the order price is under what the whole order costs you. This needs your **Products** table, so your own price adjustments count.
- **Use/cost:** you charge less for a material than you pay for it.
- **Labor you charge:** an hour is charged at less than the staff are paid.

The shoppe then also says so under **Needs you**, and so does the main window. Barnacle only looks at things it knows the whole cost of, and only at what the shoppe takes orders for once it has your **Products**.

On purpose, like a price for your flag? Tick **Ignore** beside it, and there's no more warning about it. **Show ignored** lists what you ticked. On a shared shoppe, it counts for the other managers too.

## Working out a bid

Is a bid ticket cheaper than the dock? Click **Work out a bid** at the top of Costs, and fill in what you want, your bid for one and how many. Barnacle adds the game's fee and says what each one really costs you, next to what you offer on the dock and the cheapest one for sale on the island.

![What a bid ticket really costs](img/shoppe-bid.png)

The fee is 5% of the goods, plus 10 PoE, or plus 5% of your bid for one when that's more. That last part is paid once for each ticket, so one big ticket costs less than several small ones. Several small ones do fill faster.

It only does the sums. You place the bid in the game, under **Manage Inventory**, **Market Bidding**, where you also see what others are bidding.

## How you get it

Not everything comes from the dock. Under **What you pay for materials**, pick how you get each one:

- **Barnacle works it out:** your own price if you typed one, otherwise what the shoppe buys it for. If this shoppe's ledger only has bid tickets for it, those count.
- **Bought dockside:** what the shoppe offers for it.
- **Bid ticket:** what your tickets really cost, on average, in the last eight weeks of this shoppe's [ledger](shoppe-ledger.md). The game writes a line in the Building Records when a bid is placed, and when somebody takes a ticket out of the shoppe, so pasting those is enough. **Write down a bid ticket** adds one by hand.
- **Plundered:** counts at 0.
- **Traded:** type what it cost you under **Your own price**.

What you pick counts at this shoppe only, and in [Recipes](shoppe-recipes.md) for what this shoppe makes. Each of your shoppes has its own. A price you type yourself counts before the average of your tickets.

## Prices from your bid tickets

When the Building Records have a new ticket for a material, and it cost something else than what that material counts at, **Prices from your bid tickets** shows up at the top of Costs. It says what was bid, and what each one really cost with the game's fee. You pick what counts from now on:

- **Use** the price of that ticket.
- **Average of your tickets**, from the last eight weeks.
- **Dock price**, what the shoppe buys it for.
- **Keep** what it counts at now.

Barnacle asks once for each new ticket. To change it later, use **What you pay for materials**, further down.

A ticket counts once, also when the records have it both as placed and as taken. When they only say that somebody took it, Barnacle works out the fee, and in the average it counts for what had filled by then. Barnacle doesn't keep a list of open tickets: the records don't say when one fills up. See those in the game, under **Market Bidding**.

## Your own prices

**What you pay for materials** lists every material this shoppe can use, what it counts at and why. The **Prices of materials** button at the top of Costs takes you there. What goes into the goods you sell on the dock comes first. **Find a material** looks one up, and **Only what's missing** hides the ones that have a price. Type a number under **Your own price** for anything the shoppe doesn't buy, or that you get for another price somewhere else. Your own price counts before the shoppe's, at this shoppe only. Empty it to go back to the shoppe's prices.

What you really earned with it is in [the ledger](shoppe-ledger.md).

Back to [shoppes and stalls](shoppes.md).
