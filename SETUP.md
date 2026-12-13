# Setup guide

No command line needed: everything happens in GitHub, the Cloudflare dashboard and the Discord developer portal. Button names in the dashboards can change slightly over time.

## 0. Collect your Discord IDs and keys

Turn on Developer Mode in Discord: User Settings → Advanced → Developer Mode.

Write these down in a private note. The last two are secret, so never post them anywhere.

| What | Where to find it |
|---|---|
| Application ID | Developer portal → your app → General Information |
| Public Key | Same page |
| Server ID | Discord: right-click your server icon → Copy Server ID |
| Blocklist channel ID | Discord: right-click the blocklist channel → Copy Channel ID |
| Client Secret (secret) | Developer portal → OAuth2 → Reset Secret |
| Bot token (secret) | Developer portal → Bot → Reset Token |

## 1. Put the code on GitHub

1. Unzip `ic-voyage-tools.zip`.
2. On github.com, click **New repository**, name it `ic-voyage-tools`, choose Public or Private, and click **Create repository**. Don't add a README.
3. On the empty repository page, click **uploading an existing file**.
4. Open the unzipped `ic-voyage-tools` folder and drag everything inside it (`README.md`, `SETUP.md`, `.gitignore` and the `worker` folder) into the browser. Click **Commit changes**.
5. Check: the repository's front page shows `worker` and `README.md` directly, not another `ic-voyage-tools` folder.

## 2. Create the database

1. In the Cloudflare dashboard, go to **Storage & Databases → D1 SQL Database → Create**.
2. Name it `ic-voyage-tools` and create it.
3. Copy the **Database ID** shown on the database page.

## 3. Create the tables

1. On the database page, open the **Console** tab.
2. In GitHub, open `worker/migrations/0001_blocklist.sql`, copy all of it, paste it into the console and click **Execute**.
3. Do the same with `worker/migrations/0002_audit_detail.sql`, then `worker/migrations/0003_list_version.sql`, then `worker/migrations/0004_shared_lists.sql`.
4. Check: the database now lists the tables `blocklist_entries` and `blocklist_audit`.

## 4. Fill in your IDs

1. In GitHub, open `worker/wrangler.toml` and click the pencil icon.
2. Replace the four `REPLACE_WITH_...` values with your Application ID, Server ID, Blocklist channel ID and Database ID. Keep the quotes.
3. Click **Commit changes**. These IDs aren't secret, so they're fine in the file.

## 5. Create the Worker

1. In Cloudflare, go to **Workers & Pages → Create → Import a repository** and pick `ic-voyage-tools`.
2. Settings:
   - **Project name:** `ic-voyage-tools` (must match the name in `wrangler.toml`)
   - **Build command:** leave empty
   - **Deploy command:** `npx wrangler deploy`
   - **Root directory / Path** (under advanced settings): `worker`
3. Click **Deploy** and wait for it to finish.
4. Copy the Worker's address. It looks like `https://ic-voyage-tools.<your-name>.workers.dev`. This guide calls it `WORKER_URL`.

From now on, every change committed to GitHub redeploys the Worker automatically.

## 6. Add the secrets

In the Worker: **Settings → Variables and Secrets → Add**. Choose type **Secret** for each:

| Name | Value |
|---|---|
| `DISCORD_PUBLIC_KEY` | Public Key from step 0 |
| `DISCORD_CLIENT_SECRET` | Client Secret from step 0 |
| `DISCORD_BOT_TOKEN` | Bot token from step 0 |
| `SESSION_SECRET` | A long random string (40+ letters and numbers, e.g. from a password generator) |
| `APP_API_KEY` | Another long random string. Keep a copy; step 8 uses it. |

## 7. Connect Discord

In the developer portal:

1. **General Information → Interactions Endpoint URL:** enter `WORKER_URL/discord/interactions` and save. Discord tests the address when you save; if it refuses, the `DISCORD_PUBLIC_KEY` secret is wrong or missing.
2. **OAuth2 → Redirects:** add `WORKER_URL/auth/callback` and save.
3. **Installation → Guild Install:** make sure the scopes include `applications.commands` and `bot`. Open the install link and add the app to your server again (this just updates it).

In Discord:

4. Open the blocklist channel's settings → **Permissions** → add the app's role → allow **View Channel** and **Send Messages**. The bot needs to see the channel to check who else can, and to post changes made in the app.

## 8. Register the /block command

Open this in your browser, with your `APP_API_KEY` at the end:

```
WORKER_URL/admin/register-commands?key=YOUR_APP_API_KEY
```

It should say "Done". Do this again whenever the `/block` options change.

## 9. Test it

1. In the blocklist channel, run `/block add` with a test pirate, then `/block list`.
2. Open `WORKER_URL` in your browser, click **Sign in with Discord**, and check the pirate shows up.
3. Remove the test entry with `/block remove`.

## 10. Build the desktop app

1. In GitHub, open `app/src/config.ts`, click the pencil icon, and replace the address with your Worker URL (no slash at the end). Commit.
2. Go to the repository's **Actions** tab. If GitHub asks, click to enable workflows.
3. Pick **Build app** on the left, click **Run workflow**, type a short "What's new" note if you like (officers see it in the update banner), then click the green **Run workflow** button.
4. Wait about 10–15 minutes for the first build (later builds are faster). A green check means it worked.
5. Open the repository's **Releases** (right side of the front page). Download the file ending in `-setup.exe` and run it.
6. Windows will warn that the app is from an unknown publisher, because it isn't code-signed. Click **More info → Run anyway**.

To release a new version later, change `"version"` in `app/src-tauri/tauri.conf.json` (e.g. `0.1.0` → `0.1.1`), commit, and run the workflow again.

## 11. Turn on in-app updates (once)

The app updates itself from your GitHub releases, but only installs updates signed with your private key.

1. Open the file `updater-signing-key-PRIVATE.txt` you were given.
2. In GitHub, go to the repository's **Settings → Secrets and variables → Actions → New repository secret** and add two secrets, copying each value exactly:
   - Name `TAURI_SIGNING_PRIVATE_KEY`, value: the long key from the file
   - Name `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, value: the password from the file
3. Keep a copy of that file somewhere private and offline (a password manager is ideal), then delete any other copies. Without the key you can't publish updates; anyone else with it could sign one.
4. Run **Build app**. The release now includes `latest.json`, which installed apps check.

Officers on 0.7.0 or older install 0.8.0 by hand once; after that, updates arrive through the app.

## Updating to 1.0

In the blocklist channel's permissions, also allow the app's role **Send Messages** (step 7.4), so changes made in the app are posted there. Without it, changes still work, and the app says they couldn't be posted.

## Updating to 1.5.2 (the chat log is found by itself)

1.5.2 finds the chat log by itself once the game is open, and the setup guide shows how to turn chat logging on when there's none yet. Nothing to do on Cloudflare: upload the files and run **Build app** (stable).

If you never released 1.5.1, release 1.5.2 instead, doing the 1.5.1 steps below first (the database step, then the upload).

## Updating to 1.5.1 (temporary entries, closing warnings)

1.5.1 adds **Days** to the Add form (temporary entries), shows pirate names only (never Discord names: "listed by", list owners and members, the name at the top right), lets officers close warnings, and labels old History entries. Lists made before 1.5.1 get their owner's and members' pirate names the next time each of them opens 1.5.1 with the game running; until then they show no name. Do these in order:

1. **Database:** open Cloudflare › D1 › `ic-voyage-tools` › Console, paste all of `worker/migrations/0005_list_extras.sql`, and click **Execute** (once). It only adds two empty columns, so 1.5.0 keeps working while you do the rest.
2. **Upload** the new files to GitHub as usual, and check the Worker finished redeploying (Workers & Pages › your Worker › Deployments). The Worker must be updated before anyone uses 1.5.1's Days field on a shared list.
3. **Run Build app** (stable). Then send the Store package to Partner Center as usual.

Older apps keep working: they can't set Days, and editing a reason from an older app keeps an entry's end date.

## Updating to 1.5 (personal and shared blocklists)

1.5 replaces the flag's Discord-based blocklist with personal lists that people share by invitation. Do these in order:

1. **Database:** open Cloudflare › D1 › `ic-voyage-tools` › Console, paste all of `worker/migrations/0004_shared_lists.sql`, and click **Execute** (once).
2. **Upload** the new files to GitHub as usual. The Worker redeploys by itself; check it finished (Workers & Pages › your Worker › Deployments). The new app needs it.
3. **Move the flag's list into a shared list you own.** You need your Discord user ID (Discord › Settings › Advanced › Developer Mode on, then right-click your name › Copy User ID). Open this address in your browser, filling in your Worker address, your `APP_API_KEY`, your ID and your name:

   `https://YOUR-WORKER/admin/import-flag-list?key=APP_API_KEY&owner=YOUR_DISCORD_ID&owner_name=YOUR_NAME&name=IC%20blocklist`

   It answers with the list's `invite` link and how many pirates it moved (active entries only). Opening it again doesn't duplicate anything: it returns the same list.
4. **Run Build app** (stable) and release as usual.
5. **Post the invitation link** in the flag's officer channel: in the app, **Warnings › Join a list**, paste it. In the app you'll see it under **Manage lists** as a list you own, where you can let other officers edit it.
6. **Later, once everyone has updated:** switch off the old system. Remove `/block` from Discord (Server Settings › Integrations › your app) and stop using the blocklist channel. Older app versions keep reading the old list until then, so there's no rush.

## Testing a beta before releasing it

Betas are built from a separate **`beta` branch**, so the stable version (`main`) is never touched, and they're published as **pre-releases**, which installed apps never update to. Stable users never get a beta.

1. **Make the branch (once).** On the repository's front page, open the branch menu (it says **main**), type `beta`, and choose **Create branch beta from main**.
2. **Upload the new version to `beta`.** Switch the branch menu to **beta**, then **Add file → Upload files** as usual. At the bottom, keep **Commit directly to the beta branch**.
3. **Set a beta version.** In `app/src-tauri/tauri.conf.json` on the beta branch, use a version like `1.2.0-beta.1` (then `-beta.2` for the next try).
4. **Build it.** Actions → **Build app** → **Run workflow**: choose **Use workflow from: beta** and **Channel: beta**.
5. **Testers install it** from the Releases page (it's marked *Pre-release*), installing over their current version.
6. **When it's good:** on the front page, GitHub shows "beta had recent pushes" → **Compare & pull request** → **Create pull request** → **Merge pull request**. Then on `main`, set the version to `1.2.0` (no `-beta`) and run **Build app** with **Channel: stable** from **main**. Testers' apps update themselves to the stable version.

## Database updates

When a new zip adds a file in `worker/migrations/`, paste it into the D1 console as in step 3. Run each one only once, in order (0001 to 0005 so far). (For 0.9.0: run `0003_list_version.sql`; that one is harmless if run twice.)

## Installing updates from a new zip

Update zips leave out `worker/wrangler.toml` and `app/src/config.ts`, so uploading everything can't overwrite your IDs and Worker address. Upload the rest as before; files with the same name are replaced.

## If something goes wrong

- **Build fails with a name error:** the Cloudflare project name must be exactly `ic-voyage-tools`.
- **Build fails mentioning the database:** check the Database ID in `wrangler.toml` (step 4).
- **Discord won't save the Interactions Endpoint URL:** check the `DISCORD_PUBLIC_KEY` secret (step 6) and that the address ends with `/discord/interactions`.
- **"This interaction failed" in Discord:** the tables are probably missing (step 3).
- **Sign-in says the account can't see the blocklist:** check step 7.4 and that you can see the channel yourself.
- **Sign-in fails right away:** check the redirect (step 7.2) and the Client Secret.
- **The app build fails at "Check the Worker address":** do step 10.1.
- **The app says "Can't reach the server":** check the address in `app/src/config.ts`, then rebuild.
- **The build fails at "Check the update signing key is set":** do step 11.
- **The build fails while signing:** the password secret doesn't match the key. Copy both again from the file.
- **Settings says it couldn't check for updates:** the repository must be public, and the newest release must be a normal release (not a draft or pre-release).

## Microsoft Store (no virus or SmartScreen warnings)

Store installs are signed by Microsoft, so Windows trusts them: no "Virus detected", no "Windows protected your PC". The GitHub installer stays available for testers, beta builds and PCs without the Store.

### Once

1. **Developer account (free):** go to https://storedeveloper.microsoft.com, choose **Individual developer**, and sign in with your Microsoft account. Complete the identity check it asks for.
2. **Reserve the name:** in Partner Center, **Apps and games › + New product › MSIX or PWA app**, and reserve **IC's Voyage Tools** (or the name you want shown in the Store).
3. **Copy the app's identity:** open the app in Partner Center › **Product management › Product identity**. Copy these three values.
4. **Put them in GitHub as variables** (not secrets): your repository › **Settings › Secrets and variables › Actions › Variables** tab › **New repository variable**, three times:
   - `STORE_IDENTITY_NAME` = **Package/Identity/Name** (like `12345YourName.ICsVoyageTools`)
   - `STORE_PUBLISHER` = **Package/Identity/Publisher** (like `CN=1A2B3C4D-…`)
   - `STORE_PUBLISHER_NAME` = **Package/Properties/PublisherDisplayName**
   - If the reserved name isn't exactly "IC's Voyage Tools", also add `STORE_DISPLAY_NAME` with the reserved name.

### Each release

1. Run **Build app** with **Channel: stable** as usual. With the variables set, it also makes the Store package. Open the finished run (Actions tab) and download **microsoft-store-package** under **Artifacts**. Unzip it to get the `.msix` file.
2. In Partner Center, open the app › **Start your submission** (first time) or **Update** (later releases).
3. The first time, fill in each section (later releases only need **Packages**):
   - **Pricing and availability:** Free. Markets: all. For a first test, you can choose **Private audience** under Visibility and add your own Microsoft account email, then make it public once you've tried it.
   - **Properties:** category **Utilities & tools**. Privacy policy URL: `https://github.com/<you>/ic-voyage-tools/blob/main/docs/PRIVACY.md`.
   - **Age ratings:** answer the questionnaire (no violence, no user-to-user chat inside the app, no purchases).
   - **Packages:** drag in the `.msix` file.
   - **Store listings › English:** copy the text from `docs/store/LISTING.md`, and upload the screenshots from `docs/store/`.
   - **Submission options › Notes for certification:** paste the notes from `docs/store/LISTING.md`.
4. **Submit to the Store.** Microsoft reviews it, usually within a few days. You get an email; it appears in the Store once approved.

If certification asks about the app typing into the game, the notes already explain it; reply pointing to Grey Havens' third-party software rules.

### Things to know

- The Store edition's own updater is off: the Store updates it. Store users and GitHub users are separate installs with separate settings (an officer who switches signs in again and re-chooses their chat log).
- It needs Microsoft Edge WebView2, which Windows 11 and up-to-date Windows 10 already have.
- Store versions must be plain (like 1.4.0); beta builds aren't sent to the Store.
