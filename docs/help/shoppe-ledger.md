# The ledger: what your shoppes earn

The ledger adds up what came into a shoppe's coffers, what went out, and what you earned. You copy the **Building Records** out of the game and paste them here. Barnacle does the math.

![The ledger of all your shoppes](img/shoppe-ledger.png)

**Ledger** at the top of the window has all your shoppes together. Pick one shoppe, a type or a time at the top right. Each shoppe also has its own **Ledger** tab, with every record in it.

## Getting the records in

1. In the game, stand in your shoppe and click **Building Records**. The owner and the managers can.
2. Leave the filters off. To go further back, click **Download older entries** until there are no more.
3. Select a bit of the list with the mouse, press **Ctrl+A** to select all of it, then **Ctrl+C**.
4. Go to Barnacle for Business and press **Ctrl+V**, or click **Paste records**.

Do it again every week or so. **Lines you already pasted aren't counted twice**, so copy more than you need rather than less.

If you have more than one shoppe, open the right one first. Orders a shoppe placed for itself name it, so Barnacle can often tell by itself. If it can't, it asks. **Undo** takes back the last paste.

Can't it do that by itself? No. The game doesn't write what a shoppe sells to its log files, only to the Building Records inside the shoppe.

## The numbers at the top

- **Profit:** what you earned, [worked out below](#how-profit-is-worked-out).
- **Came in** and **went out:** the PoE, line by line.
- **More in the coffers** (or **change in the coffers**): every line added up, also PoE you put in or took out yourself. If you pasted the inventory at a time the records cover, it also says about how much is in the coffers now.

**Week by week** has two bars for each week, in and out, and its profit under them. **By shoppe** puts your shoppes side by side.

## How profit is worked out

If you spend 50,000 on hemp today and sell the cloth next week, you didn't lose 50,000 today. So profit isn't just in minus out:

- **Things you sold on the dock:** what you got, minus what they cost you. If you made them, that's what they [cost you to make](shoppe-costs.md): materials, wages and sales tax, at today's prices. If you bought them, it's what you paid. If it was some of both, it's the average.
- **Orders for other pirates:** what the order brought in, minus the materials. The game already took the wages out of it.
- **Rent** comes off, and so do lines you marked as money out.
- **Goods you still have** don't count yet. The PoE isn't lost: it's on your shelves.
- **Things you plundered** cost nothing, if you said so under [How you get it](shoppe-costs.md#how-you-get-it), or [in Recipes](shoppe-recipes.md) with **Use this every time**.

**Taken out for yourselves** lists what went from the shoppe to a ship or another hold, like dye for your own cloth. It shows what it cost you, but it's not a sale and not a loss. Once it's unloaded in another shoppe of yours, it's under [Moved between your shoppes](#goods-moved-between-your-shoppes) instead.

If Barnacle doesn't know what something cost, it leaves it out of the profit and says so. Set your wages, paste your prices, or say how you get it in Recipes.

## Records of two shoppes in one ledger

Barnacle says **Records that look mixed** when a shoppe has records that another one has too, or two rents within a week. To put it right, copy the Building Records of the other shoppe in the game first, with **Watch the game** on and all the older entries. Then open the mixed shoppe's **Ledger**: it says which records are in both, and you can take them out of one. **Undo** puts them back. Copy the inventory again afterwards, so the coffers are right.

## Goods moved between your shoppes

You make cloth in one shoppe, load it on a ship, and sell it in a stall on another island. Barnacle connects the two, so the shoppe that made the cloth gets the profit.

![Goods moved between two shoppes, what was sold of them, and the switch](img/shoppe-moved.png)

Paste the **Building Records** of both shoppes. Barnacle matches what one "transferred away" to a ship with what the other "transferred in" from the same ship: the same goods, unloaded after they were loaded, within 30 days. Half a load works too. What's still on the ship stays under **Taken out for yourselves**.

- **The shoppe that sent the goods** gets the profit. **What earned the most** says where they were sold.
- **The shoppe that sold them** has the PoE in its coffers, and says how much of it was for goods of your other shoppes. A stall that only sells for the others shows its rent and other costs as a loss.
- **All your shoppes together** count each sale once.

If a stall also has goods of its own of the same kind, what came in first counts as sold first.

To count every sale for the shoppe that sold it, untick **Count a sale for the shoppe that sent the goods**. You can switch it back at any time: your records don't change.

## Where it came from, and where it went

When a shoppe orders from itself, the game takes the whole price out of the coffers and puts most of it back when the order is done. Counted as sales, that would look like a lot of money. So Barnacle only counts what's really gone: the **tax and labor on your own orders**. The price of an order that isn't done yet is **held for your own orders**.

**Labor the orders didn't cover** is mostly labor your staff put in reserve.

An order you place yourself and pay from your own purse counts as an order for another pirate. If the records don't show how an order of the owner or a manager began, it counts as the shoppe's own.

## When something is missing

If there are days between two pastes that Barnacle has nothing about, it says from when to when. Go back that far in the game with **Download older entries** and paste it all again. If nothing happened then, click **Nothing happened then**.

## Lines Barnacle doesn't know

The game writes some lines that Barnacle hasn't seen yet. It guesses what they are and asks under **What are these?**. Pick **Money in**, **Money out** or **My own PoE, moved**, which is what you put into the coffers or took out yourself. You only have to say it once for each kind.

You can send us such a line, so the next version knows it. Leave out the names.

## Every record

The Ledger tab of a shoppe ends with the lines themselves, the newest first. You can change each of them, see [below](#writing-or-changing-a-record). **Delete these records** erases them, with an **Undo** right after.

## Writing or changing a record

**Add one by hand** writes down something yourself: a sale, something you bought, a bid ticket, rent, or other PoE in or out. **Edit** on a line corrects it or deletes it. If you paste the same lines from the game again, your correction stays, and what you deleted doesn't come back.

The rent in the records also sets the day the next rent is due, so your reminders are right.

Everything in the ledger stays on your computer. It isn't sent anywhere, also not with [phone notifications](shoppe-phone.md) or [your pirate page](pirate-page.md). Only the ledger of a shoppe you [share with its managers](shoppe-sharing.md) goes to them, encrypted.

Back to [shoppes and stalls](shoppes.md).
