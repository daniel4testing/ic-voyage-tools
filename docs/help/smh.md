# Sea monster hunts (SMH mode)

Click the button at the top of the app and pick **SMH** (it offers to when a hunt starts). Pillage and Damage make way for two tabs, and greedy features are off, since hunts have no greedies:

- **Atlantis**: the segment timer and gunner pay, for hunts played in segments, and [sink runs](#sink-runs) (from 1.9).
- **Kraken**: the entry clock, who brought what, and the bombing timer, for kraken lairs. It's described [further down](#kraken-hunt).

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

**You're in the list too**, at the top. Tick yourself when you're gunning, so the list and **This hunt** show everyone on the guns. Barnacle never types a `/pay` to yourself, and you're not counted in the pay card's total or the pay report.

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

## Booty before you port

The chat log never says how many boxes are in the booty. After the first segment, **Booty before you port** on the Atlantis tab takes the sunken boxes, ancient lockers, antediluvian chests and the PoE. Type them, or let Barnacle read them:

1. When you aren't in a puzzle, open the booty in the game so the **Inventory** table and the **Coffers** beside it show.
2. Press **Windows + Shift + S** and select them.
3. In Barnacle, click **Paste a screenshot** (or press Ctrl + V), check the numbers, then click **Save to this hunt**.

It stays there after the hunt, with the ship set to Evading, until the booty is divided and you move on. After that, add the numbers in [the full history](history.md#atlantis-and-kraken-runs).

The picture is read on your PC and isn't kept. A number Barnacle isn't sure of stays blank for you to type.

## Sink runs

From 1.9. On a sink run you fill a ship and sink it in Atlantis on purpose, so everyone aboard gets a chance at an injury, and they pay you for each sink. Barnacle keeps track of who paid and which ships went down. You never pay.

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

## Hunts in the full history

**Your past Atlantis runs** and **Your past kraken runs**, at the bottom of their tabs, open the full history, with the segments, chests, booty and your PoE for each run. See [the full history](history.md). Haunted Seas and Cursed Isles aren't included yet.

## Kraken hunt

The **Kraken** tab follows a kraken lair by itself, from the moment your lifeboats go out. When SMH mode starts on a voyage to a lair, it opens on this tab.

### The entry clock

An entry lasts **30 minutes**. The clock starts from the game's "lifeboats have been removed from yer hold" line and shows about the same as the game's **Break in** counter. If **Purser Pete** checks a manifest just after the boats go out, the clock waits for him: the 30 minutes run from when he's done. Going in with only swabbies, the game doesn't write that line, so the clock starts with your first boat. If it's off, click **Fix the clock** and type what the game shows, for example `18:40`.

### Who brought what

The table counts eggs, pods, ink and other treasure (cuttle boxes, chests and tentacle lockers) for each pirate, as it reaches the ship. **Entry** shows this entry, **Whole run** adds up every entry since the run began.

With two games open on the same ocean, Barnacle reads both and counts each load once. With one, a load in the same second your own boat docks or sinks can be missed, because the game doesn't write it down. Compare with the ship totals in the game's left panel now and then.

**Something missing?** The game doesn't always write a load down, for example one in the last second of an entry. Click **Edit** under the table and type the right numbers for anyone, or add a pirate who isn't listed, then click **Done**. A pirate you corrected is marked **edited**, and Barnacle keeps counting new loads on top. An entry that's over has its own **Edit** under **Entries this run**.

**Post to vessel** and **Copy** under the table give a report for vessel chat: this entry pirate by pirate, or the whole run if the table shows **Whole run**.

### Your own loot

The game never says when you load treasure yourself. Barnacle counts what you pick up, and checks what your boat did next: back at the ship, it's **delivered**; if you sink, or the lair closes while you're still out, it's **lost**.

If a number is wrong, click **Edit** under the table. There you can also open **Work mine out from the ship totals** and type the totals from the game's left panel: yours becomes the ship's total less what everyone else brought.

### Bombing

The count starts by itself when a keg sinks the head, because the game's own log says so. Barnacle counts the five turns until the head is back, in step with the game's own turns:

| Turn | What happens |
|---|---|
| 1 and 2 | Safe: no tentacles |
| 3 | The last safe turn: the tentacles come back when its moves have played out |
| 4 | The tentacles are back. This is the turn to get out of the zone (**OOZ next!** in vessel chat): the moves you set now are the last ones played before the head is up |
| 5 | The guard tentacles are back. The head rises when this turn ends, before your moves are played, and its wave sinks boats still in the zone |

**Kraken sunk** under the loot table counts the kegs that hit the head in each entry. If you're in the powder boat, they count for you. If someone else is bombing, pick them from the **Bomber** list, which has everyone who went out in the boats: the game's log says when the head goes down, but not who did it. The next entry keeps the same bomber, and **Edit** can change it later.

A keg that hits while the head is still down starts the five turns over, and Barnacle follows that too. In turns 1 and 2 the game doesn't show it, so Barnacle says **Still down** if the head isn't back after five turns.

The count starts again with the next keg. If it ever doesn't start (the game's own log isn't linked, for example), press **Head down**, or Ctrl + Alt + B in the game once keyboard shortcuts are on in Settings. If your bomb boat sinks, the count stops by itself; **I sank** does the same by hand.

Just before your keg lands, press **Down 1**, **Down 2**, **Down 3** or **Down 4** for the move of the turn the head will likely be hit on. With **Post for me** on, Barnacle tells the ship; otherwise it copies the line for you to paste. It's only a call: the count still starts when the head really goes down.

Open **Warnings for vessel chat** to choose what happens with the warnings for the ship:

- **I copy them** (how it starts): each warning has a **Copy** button, and Barnacle types nothing by itself.
- **Post for me**: Barnacle types each one with `/vessel` at its turn, once the last moves have finished playing, and only while the game or Barnacle is in front. A warning that would come too late isn't typed. When the count starts by itself, only the pirate in the powder boat posts, so the ship doesn't hear it twice.

**Your own words:** double-click a message in that list to change it, then press Enter. Esc leaves it as it was, and **Back to Barney's words** undoes your change. In the line for **Down 1** to **Down 4**, `{move}` becomes the move you press. A message can have up to 120 characters: letters, numbers and simple signs. An apostrophe or a question mark is left out. Your words are used for posting, copying and the shortcuts, and stay on this PC.

If you're writing in the chat box when Barnacle posts, your text is set aside for a moment and put back, so the two don't mix.

**Say it yourself:** with keyboard shortcuts on in Settings, each line has its own keys in the game. It goes out at once, whichever choice you made above, and Barnacle doesn't repeat it for that turn.

| Line | Keys |
|---|---|
| Kraken down! Tentacles back in 3 turns. | Ctrl + Alt + K |
| OOZ next! | Ctrl + Alt + O |
| Head up next! | Ctrl + Alt + H |
| Bomber sunk! No bombing for now. | Ctrl + Alt + S |
| Down 1! to Down 4! | Ctrl + Shift + 1 to 4 |

They only post the line: they don't start or stop the count. Change the keys in **Settings › Shortcuts**.

### The run summary

The run ends when the booty is divided, the ship changes voyage, or you take a ferry, or when you click **End this run**. The summary shows the run's treasure, who brought the most eggs and pods, what you lost and the time spent in lairs. **Post to vessel** and **Copy** give it in one line, and it's saved to History. If the run ended too early, click **Carry on this run**.

Each entry that's over is listed under **Entries this run**: open one for its own table, with **Post to vessel** and **Copy**.
