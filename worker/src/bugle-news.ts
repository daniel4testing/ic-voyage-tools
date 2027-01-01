// The ways to get The Barnacle Bugle's ocean and special editions: barnacle.here/bugle/papers (all of them), the RSS feeds,
// the bot's post in the Barnacle server (other servers can follow that channel), and a Discord DM or a phone notification for
// players who ask. Only papers the admin has published: never a draft, and never a crew's own paper.
import { named, type Issue } from "./bugle-press";
import { EDITION_DAYS, hiddenIn, html, read, unnamedOf, type Row } from "./bugle-shared";
import type { Db } from "./db";
import { EPHEMERAL, ResponseType, type Interaction, type InteractionResponse } from "./discord";
import { tooFast } from "./gate";
import { leagueHtml } from "./league-shell";
import { esc, isBanned, json, type ModEnv } from "./moderation";
import { OCEANS, type Ocean } from "./names";
import { isPushAddress, push, pushKeys } from "./push";
import { siteFoot } from "./site-frame";

const SITE = "https://barnacle.here", SERVER = "https://discord.gg/Ae5wU2MKzx";
const A_PAGE = 30, IN_FEED = 25;
/** Time for the admin to delete a paper with a mistake in it before it's in everybody's DMs. */
export const WAIT = 10 * 60;
/** How many readers one run of the timer sends to (every five minutes): Cloudflare allows 50 calls in a run, and others share them. */
export const EACH_RUN = 10;
/** A paper older than this isn't news any more: nobody gets it late. */
const STALE = 2 * 86_400;
const nowSeconds = () => Math.floor(Date.now() / 1000);

// ---------- The papers that are out ----------

/** Search engines may list the page with all the papers, so pirates' names stay out of it. */
const nobody = (s: string) => s.replace(/^\[\[[^\]]*\]\]/, "A pirate").replace(/\[\[[^\]]*\]\]/g, "a pirate");
export interface Paper { /** Headline and line under it without pirates' names. */ open: string; openSub: string; code: string; at: number; /** "": a special edition, for every ocean. */ ocean: Ocean | ""; label: string; date: string; head: string; sub: string; scene: string }
const isOcean = (o: string): o is Ocean => (OCEANS as readonly string[]).includes(o);
function paperOf(r: Row, unnamed: Set<string>): Paper | null {
  const o = read<Issue>(r.issue);
  if (!o?.edition || o.edition.draft || o.edition.unlisted) return null;
  const hidden = hiddenIn(r, o, unnamed), t = (s: string) => named(s, hidden), ocean = !o.edition.special && isOcean(o.ocean) ? o.ocean : "";
  return { code: r.code, at: r.created_at, ocean, open: nobody(o.head), openSub: nobody(o.sub ?? ""), label: ocean ? `${ocean} edition` : "Special edition", date: o.date, head: t(o.head), sub: o.sub ? t(o.sub) : "", scene: o.scene };
}
/** Newest first. `ocean`: that ocean's and the special ones. */
export async function papers(db: Db, ocean: Ocean | "", before: number, since: number, most: number): Promise<Paper[]> {
  const rows = (await db.prepare(`SELECT * FROM bugles WHERE run LIKE 'edition:%' AND json_extract(issue, '$.edition.draft') IS NULL AND json_extract(issue, '$.edition.unlisted') IS NULL AND created_at < ? AND created_at > ?
    AND (? = '' OR json_extract(issue, '$.ocean') = ? OR json_extract(issue, '$.edition.special') = 1 OR json_extract(issue, '$.ocean') NOT IN (${OCEANS.map((o) => `'${o}'`).join(",")})) ORDER BY created_at DESC, code LIMIT ?`)
    .bind(before, since, ocean, ocean, most).all<Row>()).results;
  if (!rows.length) return [];
  const unnamed = await unnamedOf(db);
  return rows.flatMap((r) => paperOf(r, unnamed) ?? []);
}
const link = (p: Paper) => `${SITE}/bugle/${p.code}`;

// ---------- barnacle.here/bugle/papers, /bugle/feed.xml and /bugle/get ----------

// Readers and Discord servers have these addresses already: /bugle/feed.xml and /bugle/<ocean>.xml never change.
const papersAt = (o: Ocean | "") => `/bugle/papers${o ? `/${o.toLowerCase()}` : ""}`, feedAt = (o: Ocean | "") => `/bugle/${o ? o.toLowerCase() : "feed"}.xml`;
const oceanOf = (word: string | undefined) => OCEANS.find((o) => o.toLowerCase() === word?.toLowerCase());
const sheet = (title: string, tag: string, inside: string) => `<main class="w sheet"><span class="nail"></span><div class="paper"><header><h1>${title}</h1><p class="tag">${tag}</p></header>${inside}</div></main>${siteFoot()}`;

/** The inside of the page: the ocean and the tabs above it are league-shell.ts's. */
function archive(list: Paper[], ocean: Ocean | "", older: number | null, first: boolean): string {
  const item = (p: Paper, top: boolean) => `<li${top ? ' class="top"' : ""}><a href="/bugle/${esc(p.code)}"><img src="/bugle/${esc(p.scene)}.svg" alt="" width="1000" height="480"${top ? "" : ' loading="lazy"'}><div><small>${esc(p.label)} · ${esc(p.date)}</small><h3>${esc(p.open)}</h3>${p.openSub ? `<p>${esc(p.openSub)}</p>` : ""}</div></a></li>`;
  const none = `<div class="none"><img src="/img/pirate/calm.svg" alt="" width="120" height="112"><div><h3>${first ? `No paper${ocean ? ` from ${ocean}` : ""} yet` : "That's the bottom of the pile"}</h3><p>${first ? "The press is warming up. Barney is looking for his glasses, which he doesn't wear." : "Older papers went to the bottom of the sea. Barney reads them down there."}</p></div></div>`;
  return `<h2 class="mast">The Barnacle Bugle</h2><p class="tag">Every paper still afloat</p>${list.length ? `<ul class="papers">${list.map((p, i) => item(p, first && i === 0)).join("")}</ul>` : none}
${older ? `<p class="more"><a class="btn" href="${papersAt(ocean)}?before=${older}">Older papers</a></p>` : ""}
<section class="get"><img src="/img/pirate/cheer.svg" alt="" width="120" height="112"><div><h3>Get each new paper</h3><p>In yer crew's or flag's Discord server, as a DM, on yer phone, or in any feed reader. It's free, like the gossip.</p><a class="btn" href="/bugle/get${ocean ? `?ocean=${ocean.toLowerCase()}` : ""}">Get the Bugle</a></div></section>`;
}

const xml = (s: string) => esc(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
/** RSS 2.0, which every reader and every Discord feed bot understands. */
function feed(list: Paper[], ocean: Ocean | ""): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">
<channel>
<title>The Barnacle Bugle${ocean ? `, ${ocean}` : ""}</title>
<link>${SITE}${papersAt(ocean)}</link>
<atom:link href="${SITE}${feedAt(ocean)}" rel="self" type="application/rss+xml"/>
<description>The funny newspaper of the ${ocean ? `${ocean} Ocean` : "Puzzle Pirates oceans"}: blockades, leagues, prices and nonsense. Written by Barney, a barnacle.</description>
<language>en</language>
<ttl>30</ttl>
<image><url>${SITE}/img/barnacle-icon.png</url><title>The Barnacle Bugle${ocean ? `, ${ocean}` : ""}</title><link>${SITE}${papersAt(ocean)}</link></image>
${list.map((p) => `<item>
<title>${xml(p.head)}</title>
<link>${link(p)}</link>
<guid isPermaLink="true">${link(p)}</guid>
<pubDate>${new Date(p.at * 1000).toUTCString()}</pubDate>
<category>${xml(p.label)}</category>
<description>${xml(`${p.sub ? `${p.sub} ` : ""}(${p.label}, ${p.date})`)}</description>
<enclosure url="${SITE}/bugle/${xml(p.scene)}.png" type="image/png" length="0"/>
<media:content url="${SITE}/bugle/${xml(p.scene)}.png" medium="image" type="image/png" width="1200" height="630"/>
</item>`).join("\n")}
</channel>
</rss>
`;
}

const PHONE_HEAD = '<link rel="manifest" href="/bugle/app.webmanifest"><link rel="apple-touch-icon" href="/phone/icon-180.png"><script src="/bugle/get.js" defer></script>';
function getPage(ocean: Ocean | "", at: ChannelRow | null): string {
  const feeds = (["", ...OCEANS] as const).map((o) => `<li><a href="${feedAt(o)}">${o || "All oceans"}</a></li>`).join("");
  const step = (icon: string, title: string, inside: string) => `<section class="way"><h3><span class="i i-${icon}"></span>${title}</h3>${inside}</section>`;
  return sheet("Get the Bugle", "Delivered by a barnacle, so give it a minute", `
${step("scroll", "In yer Discord server", `<p>For a crew's or a flag's server, where ye're allowed to manage webhooks.</p>${at?.news ? `<ol><li>Join <a href="${SERVER}">the Barnacle server</a> and open <b>#${esc(at.name)}</b>.</li><li>Press <b>Follow</b>, then pick yer own server and channel.</li></ol><p>Each new paper shows up there by itself. Want only one ocean? Use a bot that reads feeds, like <a href="https://monitorss.xyz" rel="noopener">MonitoRSS</a>, with a feed from the list below.</p>` : `<p>Add a bot that reads feeds, like <a href="https://monitorss.xyz" rel="noopener">MonitoRSS</a>, and give it a feed from the list below. Each new paper shows up there by itself.</p>`}`)}
${at ? step("bottle", "As a Discord DM", `<p>Join <a href="${SERVER}">the Barnacle server</a>, find <b>Send me the Bugle</b> in <b>#${esc(at.name)}</b>, and press it. Ye can pick one ocean. Every DM has a button to stop.</p>`) : ""}
${step("compass", "On this phone or computer", `<div id="phone" aria-live="polite"><p>This needs JavaScript. The other ways don't.</p></div>`)}
${step("book", "In a feed reader", `<p>Copy the address of the one ye want. Special editions are in all of them.</p><ul class="feeds">${feeds}</ul><label for="feed">The feed${ocean ? ` for ${ocean}` : " for all oceans"}</label><input id="feed" readonly value="${SITE}${feedAt(ocean)}">`)}
<p class="more"><a class="btn" href="${papersAt(ocean)}">Read the papers</a></p>`);
}

/** Null: not one of these addresses. */
export async function handleBugleNews(request: Request, env: ModEnv): Promise<Response | null> {
  const url = new URL(request.url), path = url.pathname.replace(/\/$/, "").toLowerCase(), db = env.DB, now = nowSeconds(), look = request.method === "GET" || request.method === "HEAD";
  if (path === "/bugle/phone" && request.method === "POST") return phoneCall(request, env, url.origin);
  const p = /^\/bugle\/papers(?:\/([a-z]+))?$/.exec(path), f = /^\/bugle\/([a-z]+)\.xml$/.exec(path);
  if (!look || !(p || f || path === "/bugle/get")) return null;
  const word = p?.[1] ?? (f?.[1] === "feed" ? undefined : f?.[1]), ocean = oceanOf(word) ?? "";
  if (word && !ocean) return null;
  if (path === "/bugle/get") return html("Get the Bugle · The Barnacle Bugle", "Each new paper in yer Discord server, as a DM, on yer phone or in a feed reader.", "/img/social-card.png", getPage(oceanOf(url.searchParams.get("ocean") ?? "") ?? "", await channelOf(db).catch(() => null)), 200, false, null, PHONE_HEAD, "/bugle/get");
  const since = now - EDITION_DAYS * 86_400, before = Number(url.searchParams.get("before")) || 0;
  const some = await papers(db, ocean, p && before > 0 ? before : now + 60, since, p ? A_PAGE + 1 : IN_FEED).catch(() => []); // migration 0018 not run yet: no papers
  if (f) return new Response(feed(some, ocean), { headers: { "content-type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" } });
  const list = some.slice(0, A_PAGE);
  return leagueHtml({ league: "bugle", ocean, title: `${ocean ? `${ocean} papers` : "All the papers"} · The Barnacle Bugle`, about: "Every paper still afloat: blockades, leagues, prices and nonsense.", picture: list[0] ? `/bugle/${list[0].scene}.png` : "/img/social-card.png", address: papersAt(ocean), index: !before,
    head: '<link rel="alternate" type="application/rss+xml" title="The Barnacle Bugle" href="/bugle/feed.xml">', body: archive(list, ocean, some.length > A_PAGE ? list[A_PAGE - 1].at : null, !before) });
}

// ---------- The bot's post in the Barnacle server ----------

export interface Channel { id: string; name: string; news: boolean }
interface ChannelRow { channel: string; name: string; news: number }
const isId = (s: unknown): s is string => typeof s === "string" && /^\d{15,22}$/.test(s);

/** One call to Discord. Status 0: it didn't answer. */
async function bot(env: ModEnv, method: string, path: string, body?: unknown, ms = 8000): Promise<{ status: number; data: Record<string, unknown> }> {
  try {
    const res = await fetch(`https://discord.com/api/v10${path}`, { method, headers: { Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    return { status: res.status, data: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
  } catch { return { status: 0, data: {} }; }
}
const fine = (r: { status: number }) => r.status >= 200 && r.status < 300;
const why = (r: { status: number }, channel: string) => r.status === 403 ? `The bot isn't allowed to write in #${channel}: give it View Channel and Send Messages there, and Embed Links.` : r.status === 404 ? `Discord can't find #${channel} any more. Pick another channel.` : `Discord answered ${r.status || "nothing"}. Try again.`;

/** The Barnacle server's text and announcement channels, or what's wrong. */
export async function listChannels(env: ModEnv): Promise<Channel[] | string> {
  if (!isId(env.BARNACLE_GUILD_ID)) return "BARNACLE_GUILD_ID isn't set on the Worker.";
  const r = await bot(env, "GET", `/guilds/${env.BARNACLE_GUILD_ID}/channels`);
  if (!fine(r) || !Array.isArray(r.data)) return `Discord didn't show the server's channels (${r.status || "no answer"}).`;
  return (r.data as unknown as { id: string; name: string; type: number }[]).filter((c) => c.type === 0 || c.type === 5).map((c) => ({ id: c.id, name: c.name, news: c.type === 5 })).sort((a, b) => Number(b.news) - Number(a.news) || a.name.localeCompare(b.name));
}
const channelOf = (db: Db) => db.prepare("SELECT channel, name, news FROM bugle_channel WHERE id = 1").first<ChannelRow>();

/** Words as Discord shows them: no formatting or mentions of their own. */
const flat = (s: string) => s.replace(/[\\`*_~|<>[\]()#@]/g, "\\$&");
const button = (label: string, url: string) => ({ type: 2, style: 5, label, url });
const embed = (p: Paper) => ({ title: flat(p.head).slice(0, 250), url: link(p), description: flat(p.sub).slice(0, 1000) || undefined, color: 0xd1b82a, image: { url: `${SITE}/bugle/${p.scene}.png` }, footer: { text: `The Barnacle Bugle · ${p.label} · ${p.date}` } });
// Only links in the post: it's copied into the servers that follow the channel, where a button of the bot's own may not work
const postOf = (p: Paper) => ({ content: "Extra, extra! A new Barnacle Bugle is out.", embeds: [embed(p)], allowed_mentions: { parse: [] }, components: [{ type: 1, components: [button("Read the Bugle", link(p)), button("Get each new one", `${SITE}/bugle/get`)] }] });

/** Posts a published paper, and publishes the post to the servers that follow the channel. What to tell the admin, with a space in front; "" when no channel is picked. */
export async function postPaper(env: ModEnv, row: Row): Promise<string> {
  const db = env.DB, channel = await channelOf(db).catch(() => null), paper = channel && paperOf(row, await unnamedOf(db));
  if (!channel || !paper) return "";
  if (await db.prepare("SELECT 1 AS x FROM bugle_posts WHERE code = ?").bind(row.code).first()) return " It's already in Discord.";
  const r = await bot(env, "POST", `/channels/${channel.channel}/messages`, postOf(paper));
  if (!fine(r) || !isId(r.data.id)) return ` It isn't in Discord yet. ${why(r, channel.name)} Then press Post it in Discord.`;
  await db.prepare("INSERT OR REPLACE INTO bugle_posts (code, channel, message) VALUES (?, ?, ?)").bind(row.code, channel.channel, r.data.id).run();
  if (!channel.news) return ` The bot posted it in #${channel.name}.`;
  const out = await bot(env, "POST", `/channels/${channel.channel}/messages/${r.data.id}/crosspost`);
  return fine(out) ? ` The bot posted it in #${channel.name}, and in every server that follows it.` : ` The bot posted it in #${channel.name}, but couldn't publish it to the servers that follow it (Discord answered ${out.status || "nothing"}). Press Publish under the message in Discord.`;
}
/** A deleted paper takes its post with it. */
export async function deletePost(env: ModEnv, code: string): Promise<string> {
  const post = await env.DB.prepare("SELECT channel, message FROM bugle_posts WHERE code = ?").bind(code).first<{ channel: string; message: string }>().catch(() => null);
  if (!post) return "";
  const r = await bot(env, "DELETE", `/channels/${post.channel}/messages/${post.message}`);
  if (!fine(r) && r.status !== 404) return " The bot's post in Discord is still there: delete it by hand.";
  await env.DB.prepare("DELETE FROM bugle_posts WHERE code = ?").bind(code).run();
  return " So is the bot's post in Discord.";
}
export async function setChannel(env: ModEnv, id: string): Promise<string> {
  const all = await listChannels(env), c = typeof all === "string" ? null : all.find((x) => x.id === id);
  if (!c) return typeof all === "string" ? all : "Nothing changed: that isn't a channel of the Barnacle server.";
  await env.DB.prepare("INSERT OR REPLACE INTO bugle_channel (id, channel, name, news) VALUES (1, ?, ?, ?)").bind(c.id, c.name, c.news ? 1 : 0).run();
  return `From now on, every paper you publish is posted in #${c.name}.${c.news ? "" : " It isn't an announcement channel, so other servers can't follow it."}`;
}
export async function removeChannel(db: Db): Promise<string> { await db.prepare("DELETE FROM bugle_channel").run(); return "The bot doesn't post the papers any more. Pick a channel to start again."; }

/** The message with the button for DMs, to pin in the channel. */
export async function postButtonMessage(env: ModEnv): Promise<string> {
  const channel = await channelOf(env.DB);
  if (!channel) return "Pick a channel first.";
  const r = await bot(env, "POST", `/channels/${channel.channel}/messages`, {
    content: "**The Barnacle Bugle, straight to ye**\nPress the button and I'll send ye each new paper as a DM. Ye can pick one ocean, and stop whenever ye like.\nFor yer crew's or flag's own server, press **Follow** at the top of this channel.", allowed_mentions: { parse: [] },
    components: [{ type: 1, components: [{ type: 2, style: 3, label: "Send me the Bugle", custom_id: "bugle-start" }, button("On my phone", `${SITE}/bugle/get`), button("All the papers", `${SITE}/bugle/papers`)] }],
  });
  return fine(r) ? `The message with the button is in #${channel.name}. Pin it in Discord, so new papers don't bury it.` : `Nothing was posted. ${why(r, channel.name)}`;
}

// ---------- Players who ask for each new paper ----------

const ids = new Set(["bugle-start", "bugle-stop", "bugle-ocean"]);
export const isBugleButton = (id: string | undefined) => !!id && ids.has(id);
const stopButton = { type: 2, style: 2, label: "Stop sending me these", custom_id: "bugle-stop" };
const startButton = { type: 2, style: 3, label: "Send me the Bugle", custom_id: "bugle-start" };
const oceanPick = (now: string) => ({ type: 1, components: [{ type: 3, custom_id: "bugle-ocean", placeholder: "Which papers?", options: [{ label: "Every ocean's papers", value: "all", default: now === "" }, ...OCEANS.map((o) => ({ label: `Only ${o}, and special editions`, value: o, default: now === o }))] }] });

/** The buttons: start, which ocean, and stop. Discord wants its answer within three seconds. */
export async function handleBugleButton(i: Interaction, env: ModEnv): Promise<InteractionResponse> {
  const db = env.DB, uid = (i.member?.user ?? i.user)?.id, what = i.data?.custom_id, now = nowSeconds();
  const say = (content: string, components: unknown[] = [], type: number = ResponseType.CHANNEL_MESSAGE): InteractionResponse => ({ type, data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] }, components } });
  if (!isId(uid)) return say("I couldn't tell who pressed that. Please try again.");
  try {
    if (what === "bugle-stop") {
      await db.prepare("DELETE FROM bugle_readers WHERE id = ?").bind(uid).run();
      return say("Done. No more papers from me, and I've forgotten ye asked.", [{ type: 1, components: [startButton] }]);
    }
    const have = await db.prepare("SELECT ocean FROM bugle_readers WHERE id = ?").bind(uid).first<{ ocean: string }>();
    if (what === "bugle-ocean") {
      if (!have) return say("Ye aren't on the list any more. Press the button to get the Bugle again.", [{ type: 1, components: [startButton] }]);
      const ocean = oceanOf(i.data?.values?.[0]) ?? "";
      await db.prepare("UPDATE bugle_readers SET ocean = ? WHERE id = ?").bind(ocean, uid).run();
      return say(ocean ? `Aye. Ye get the papers from ${ocean}, and the special editions.` : "Aye. Ye get every ocean's papers.", [oceanPick(ocean), { type: 1, components: [stopButton] }], ResponseType.UPDATE_MESSAGE);
    }
    if (have) return say("Ye're already on the list. I only have one of ye.", [oceanPick(have.ocean), { type: 1, components: [stopButton] }]);
    if (await isBanned(db, uid)) return say("This account can't use Barnacle's online features.");
    // One DM at once: it shows that they arrive, and it's where the button to stop is
    const dm = await bot(env, "POST", "/users/@me/channels", { recipient_id: uid }, 1200);
    const sent = isId(dm.data.id) ? await bot(env, "POST", `/channels/${dm.data.id}/messages`, { content: `Ahoy! I'll bring ye each new Barnacle Bugle right here. The ones already out are at ${SITE}/bugle/papers`, flags: 4, allowed_mentions: { parse: [] }, components: [{ type: 1, components: [stopButton] }] }, 1200) : dm;
    if (sent.status === 403) return say("Discord won't let me send ye a DM. Open this server's menu, then Privacy Settings, allow Direct Messages, and press the button again.");
    if (!fine(sent)) return say("Discord didn't answer in time. Please press the button again in a moment.");
    await db.prepare("INSERT INTO bugle_readers (id, kind, channel, told_at, asked_at) VALUES (?, 'dm', ?, ?, ?) ON CONFLICT (id) DO NOTHING").bind(uid, dm.data.id, now, now).run();
    return say("Aye aye! I've sent ye a DM to check the way. Want only one ocean? Pick it here.", [oceanPick(""), { type: 1, components: [stopButton] }]);
  } catch (err) {
    console.warn("The Bugle's button:", err instanceof Error ? err.message : err); // never who pressed it
    return say("Something jammed in the press. Please try again in a moment.");
  }
}

/** barnacle.here/bugle/phone, for the page's own script. No sign-in: a phone is only known by the address its browser gave it. */
async function phoneCall(request: Request, env: ModEnv, origin: string): Promise<Response> {
  const db = env.DB, now = nowSeconds();
  if (request.headers.get("Origin") !== origin) return json({ error: "not_found" }, 404);
  try {
    const text = await request.text(), body = (text.length < 4000 ? read<Record<string, unknown>>(text) : null) ?? {};
    if (body.what === "key") return json({ key: (await pushKeys(db, env.SESSION_SECRET)).publicKey });
    const id = String(body.endpoint ?? ""), ocean = oceanOf(String(body.ocean ?? "")) ?? "";
    if (!isPushAddress(id) || id.length > 1000) return json({ error: "This browser's notifications don't work with Barnacle." }, 400);
    if (body.what === "stop") { await db.prepare("DELETE FROM bugle_readers WHERE id = ?").bind(id).run(); return json({ on: false }); }
    const have = await db.prepare("SELECT ocean FROM bugle_readers WHERE id = ?").bind(id).first<{ ocean: string }>();
    if (body.what === "look") return json({ on: !!have, ocean: have?.ocean ?? "" });
    if (body.what !== "start") return json({ error: "not_found" }, 404);
    if (have) { await db.prepare("UPDATE bugle_readers SET ocean = ? WHERE id = ?").bind(ocean, id).run(); return json({ on: true, ocean }); }
    // 20 a minute from one connection, counted by Cloudflare in memory: nothing about it is stored
    if (await tooFast(env, "/api/notify", `bugle:${request.headers.get("CF-Connecting-IP") ?? ""}`)) return json({ error: "Too many tries. Wait a minute." }, 429);
    const p256dh = String(body.p256dh ?? ""), auth = String(body.auth ?? "");
    if (!/^[\w-]{87}$/.test(p256dh) || !/^[\w-]{22}$/.test(auth)) return json({ error: "This browser's notifications don't work with Barnacle." }, 400);
    const sent = await push({ endpoint: id, p256dh, auth }, { title: "The Bugle knows where ye live", body: "On this phone, that is. I'll knock when there's a new paper.", tag: "bugle", url: "/bugle/papers" }, await pushKeys(db, env.SESSION_SECRET), now, 600);
    if (sent !== "sent") return json({ error: "The first notification couldn't be sent. Try again in a moment." }, 502);
    await db.prepare("INSERT INTO bugle_readers (id, kind, p256dh, auth, ocean, told_at, asked_at) VALUES (?, 'phone', ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET ocean = excluded.ocean").bind(id, p256dh, auth, ocean, now, now).run();
    return json({ on: true, ocean });
  } catch (err) {
    console.warn("The Bugle on a phone:", err instanceof Error ? err.message : err);
    return json({ error: "This isn't working right now. Try again later." }, 503);
  }
}

interface Reader { id: string; kind: "dm" | "phone"; channel: string | null; p256dh: string | null; auth: string | null; ocean: string; told_at: number }
/** The timer: each new paper to everybody who asked, a few at a time. How many it sent. */
export async function sendPapers(env: ModEnv, now: number): Promise<number> {
  let sent = 0;
  try {
    const db = env.DB, out = (await papers(db, "", now - WAIT, now - STALE, 20)).reverse(), last = out.at(-1);
    if (!last) return 0;
    const due = (await db.prepare("SELECT * FROM bugle_readers WHERE told_at < ? ORDER BY told_at, asked_at LIMIT 100").bind(last.at).all<Reader>()).results;
    for (const r of due) {
      if (sent >= EACH_RUN) break;
      const p = out.find((x) => x.at > r.told_at && (!r.ocean || !x.ocean || x.ocean === r.ocean));
      // Taken first, so that nobody gets a paper twice when something fails or two runs overlap
      const mine = await db.prepare("UPDATE bugle_readers SET told_at = ? WHERE id = ? AND told_at = ?").bind((p ?? last).at, r.id, r.told_at).run();
      if (!p || !mine.meta.changes) continue;
      const gone = () => db.prepare("DELETE FROM bugle_readers WHERE id = ?").bind(r.id).run();
      if (r.kind === "phone") {
        const done = await push({ endpoint: r.id, p256dh: r.p256dh!, auth: r.auth! }, { title: p.head, body: `${p.label} of the Barnacle Bugle`, tag: `bugle-${p.code}`, url: `/bugle/${p.code}` }, await pushKeys(db, env.SESSION_SECRET), now);
        if (done === "gone") await gone(); else sent++;
        continue;
      }
      if (await isBanned(db, r.id)) { await gone(); continue; }
      const res = await bot(env, "POST", `/channels/${r.channel}/messages`, { embeds: [embed(p)], allowed_mentions: { parse: [] }, components: [{ type: 1, components: [button("Read the Bugle", link(p)), stopButton] }] });
      if (fine(res)) sent++;
      else if ([400, 403, 404].includes(res.status)) await gone(); // they closed their DMs or left the server: that's a stop too
      else { await db.prepare("UPDATE bugle_readers SET told_at = ? WHERE id = ?").bind(r.told_at, r.id).run(); break; } // Discord wants a pause
    }
  } catch (err) { if (!/no such table/i.test(String(err))) console.warn("Sending the Bugle:", err instanceof Error ? err.message : err); } // migration 0023 not run yet
  return sent;
}

// ---------- The admin page ----------

type Button = (label: string, fields: Record<string, string>, cls?: string) => string;
const back = "/admin#bugle";
export async function postsOf(db: Db): Promise<{ channel: ChannelRow | null; posted: Set<string> }> {
  try { return { channel: await channelOf(db), posted: new Set((await db.prepare("SELECT code FROM bugle_posts").all<{ code: string }>()).results.map((r) => r.code)) }; } catch { return { channel: null, posted: new Set() }; }
}

export async function readersSection(db: Db, token: string, btn: Button, channels: (() => Promise<Channel[] | string>) | null): Promise<string> {
  const pages = `<p>All of them are at <a href="${SITE}/bugle/papers">barnacle.here/bugle/papers</a>, and readers can get each new one: <a href="${SITE}/bugle/get">barnacle.here/bugle/get</a>.</p>`;
  let channel: ChannelRow | null, n: { kind: string; n: number }[];
  try { channel = await channelOf(db); n = (await db.prepare("SELECT kind, COUNT(*) AS n FROM bugle_readers GROUP BY kind").all<{ kind: string; n: number }>()).results; }
  catch { return `<h3>Who gets it</h3>${pages}<p>The bot isn't ready yet: the database needs <code>migrations/0023_bugle_readers.sql</code>.</p>`; }
  const count = (k: string) => n.find((x) => x.kind === k)?.n ?? 0, list = channel ? [] : await channels?.() ?? null; // Discord is only asked when the admin wants to pick one
  return `<h3>Who gets it</h3>${pages}
<p>By Discord DM: <b>${count("dm")}</b>. On a phone: <b>${count("phone")}</b>. They get a paper ten minutes after you publish it, so there's time to delete one with a mistake in it. It goes to about ${EACH_RUN * 12} readers an hour.</p>
${channel ? `<p>Every paper you publish is posted in <b>#${esc(channel.name)}</b>${channel.news ? ", and in every server that follows it" : ". It isn't an announcement channel, so other servers can't follow it"}. ${btn("Stop posting", { action: "bugle-channel-off", back }, "danger")}</p>
<p>${btn("Post the message with the DM button", { action: "bugle-button", back })} <span class="quiet small">Once, and pin it in the channel.</span></p>`
    : !list ? `<p>The bot doesn't post them in Discord yet. <a href="/admin?channels=1#bugle">Pick a channel</a></p>`
    : typeof list === "string" ? `<p>The bot doesn't post them in Discord yet. ${esc(list)}</p>`
    : `<form method="post" action="/admin/do"><input type="hidden" name="t" value="${token}"><input type="hidden" name="back" value="${back}"><input type="hidden" name="action" value="bugle-channel"><p><label>Post every paper I publish in <select name="channel">${list.map((c) => `<option value="${esc(c.id)}">#${esc(c.name)}${c.news ? " (announcements)" : ""}</option>`).join("")}</select></label> <button>Start</button><br><span class="quiet small">Pick an announcement channel, so that other servers can follow it.</span></p></form>`}`;
}
