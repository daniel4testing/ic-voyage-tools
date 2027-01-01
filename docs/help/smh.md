# Sea monster hunts (SMH mode)

Switch to **SMH** at the top of the app (it offers to when a hunt starts). Pillage and Damage make way for the **Hunt** tab, and greedy features are off, since hunts have no greedies.

## The segment timer

A segment lasts **10:30**, then there's the duty report (about 14 seconds) and a **1:00** break. The break counter starts when the game writes the treasure line. Once, when you're on the board, type what the game's counter shows and click **Sync**. Under a minute, the seconds alone are enough (type `40` for 0:40):

![Syncing the timer](img/hunt-sync.png)

From then on the app counts every segment and break by itself. It waits while **Purser Pete** checks at a segment end (the 1:00 break starts as soon as the manifest is checked), and lines itself up with the game at each segment end, using the time the game wrote on the line, so it stays right even if the app was slow to read it.

If it ever looks off, click **Segment started now** the moment the game's next segment begins, or **Resync** and type the counter again.

## Gunner pay

Tick who's gunning, then choose how they're paid:

- **Per segment**: an amount for each gunner at every break (5,000 to start; type any amount). At each break, a card offers to pay them.
- **Fixed for the hunt**: one amount for each gunner when the hunt ends (50,000 to start). Set **Only gunners with at least … segments gunned** to leave out anyone who only gunned a segment or two. The app counts, for each pirate, the segments they were ticked when the segment ended.

![Paying gunners at a break](img/hunt-pay.png)

The list shows the gunners you ticked and everyone the game has seen leave a gun since the hunt started (including pirates who were aboard before you). Station swaps before the hunt starts don't count. Everyone else aboard is folded under **Others aboard**, where you can tick them too. [Fill crew list](crew.md#fill-crew-list) adds the ones who were there before you. Someone who hasn't left their gun yet isn't listed: start typing their name in **Add a pirate**, which suggests pirates seen aboard this ship (at a station, greedy-hitting or talking). Pirates who left or were planked, and people from other ships or the port, aren't suggested.

### Gunner pay limits

Like greedy pay, gunner pay has limits: **up to 20,000 per segment** or **200,000 for a hunt**. Typing more lowers it to the limit. **Allow higher pay** (the same switch as in the Pillage pay rules) raises them to 50,000 and 1,000,000.

Or tick **Pay automatically** (at every break, or when the hunt ends for a fixed amount). A fixed amount is only paid by itself when the game ends the hunt (the booty division, or the ship changing voyage). If you end the hunt yourself, or it ends after you've been off the ship for 30 minutes, the pay card shows and you click Pay (or Don't pay). Per segment, it only pays once the game itself says the segment ended (the "Ye received … from treasure recently hauled aboard!" line): if the app's clock ends a segment and that line never comes, the pay card says it wasn't paid automatically, and you can pay by hand. Payments are checked against the game's "Success" lines, and wait if you're in a puzzle.

Automatic pay also:

- **waits while you're typing** or clicking in the game, and types once you've stopped for 2 seconds, so it never mixes with your own chat or commands;
- **skips anyone you paid by hand** since the segment ended (the game's "Success" line for the same amount);
- **types a payment again, once,** if the game couldn't read it ("Unknown command");
- **stops if nobody answers:** if the game hasn't confirmed a payment after 15 seconds and nobody has touched the keyboard or mouse, the game's "Are ye sure?" box is probably waiting. The rest are left for **Pay**, which only pays the gunners not paid yet.

**Paying by hand.** While you're gunning, your mouse keeps moving, so automatic pay may wait until you stop. To pay yourself instead, open **Pay by hand: copy each /pay** on the pay card: each gunner still owed has their `/pay` ready to copy. Paste it in the game's chat and press Enter. As soon as the game says "Success", that gunner is counted as paid for the segment, and Barnacle never pays them again.

**Pay report.** Under **This hunt**, **Post pay report** sends what each gunner has been paid so far to vessel chat (for example "Gunner pay so far (6 segments): Norbilge 30,000, Dreadplumkin 30,000, total 60,000 PoE"); **Copy report** copies it instead, one chat line at a time when there are many gunners: the first line is copied, and the others appear below with their own **Copy**. It counts payments the game confirmed, by Barnacle or by hand.

## When the hunt ends

The hunt ends by itself, and goes to History, when:

- the booty is divided ("The booty has been divided!"),
- the ship changes voyage, for example "This vessel is now Evading." or a pillage starts,
- you take a ferry,
- or you've been off the ship for 30 minutes.

Leaving the ship only **pauses** the hunt: the clock stops, no segments end and nobody is paid while you're away. Come back aboard and sync the counter again to carry on.

When a hunt ends, a card at the top says why and what was saved. **Undo** (for 10 minutes) puts the hunt back and takes it out of History, in case it ended when it shouldn't have. **End this hunt** ends it yourself.

## Sink runs

Sink runs are in the test versions of 1.9 and 2.0, not in the version you download yet. On a sink run you fill a ship and sink it in Atlantis on purpose, so everyone aboard gets a chance at an injury, and they pay you for each sink. Barnacle keeps track of who paid and which ships went down. You never pay.

![A sink run](img/sink-run.png)

To start one, switch to **SMH**, open the **Atlantis** tab and click **Sink run** at the top. Type how many sinks you plan and the price of each, then **Start the sink run**. If pirates paid you before that, leave **Count what I was paid in the last 30 minutes** ticked. **Hunt** at the top goes back to the segment timer; the run carries on.

### Who has paid

Barnacle reads the game's "Ye have received … pieces of eight from …" lines, so there's nothing to tick. Pirates can pay for every sink at once or before each one:

- **Owes** means they can't have the next sink yet, and how much is missing. Someone who sent part of it shows what they sent.
- **Fill crew list** adds the pirates who were aboard before you ([how it works](crew.md#fill-crew-list)).
- **Ready** means the next sink is paid. Pirates who paid for every sink left are folded under one line.
- When the ship goes down, one sink is taken from everyone who was aboard. The game lists them all in the same second, so a pirate who got off before isn't charged.

**Ask in vessel chat** tells the ship which sink is next and who still has to pay. **Copy** gives you the same lines to paste yourself.

**Who is this for?** shows up when someone pays more than they need, or pays without being aboard, while others still owe. That's usually a friend's share or an alt's. Pick the pirate, or say it's paid ahead.

**Sails free** is for anyone you don't charge. A trade, or money sent to another of your pirates, isn't seen: type the name and the amount, then **Add payment**. If you were paid for something else, open **Every payment** and click **Remove**.

### Ships sunk

Each ship is listed with its name, its type, the time and how many pirates were aboard. **Remove** takes one off if it wasn't part of the run. Barnacle can't tell who got an injury: the game doesn't write that down in the chat log.

### Giving money back

The run ends after the last sink, or when you click **End the sink run**. Barnacle then shows who paid for more than they got, and how much to give back. The money goes to whoever sent it.

- **Pay back** types a `/pay` for each of them, after you confirm. It waits for the game's "Success" before the next one, and never gives back more than a pirate has left. It only does this when you click.
- **Pay by hand** has each `/pay` ready to copy. When the game says "Success", that pirate goes off the list.

**Sink one more** carries on after the end. **Close** puts the run away. It stays under **Your past sink runs**, and in **Pillage › History** with your other runs. It isn't in the full history window.

Barnacle counts for one pirate: the one it's following when the money comes in. Take the payments on the pirate who's hosting.
