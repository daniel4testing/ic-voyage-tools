// 2.0: shoppes several people run together: the locking, and two people's changes becoming one. All made up.
import { describe, expect, it } from "vitest";
import { addLines, type Ledger, type Line } from "../src/biz-ledger";
import { checkDoc, codeIn, codeKey, codePrint, docOf, inviteLink, invitesIn, lastLook, lock, mergeDocs, mergeRecords, moreSeen, newCode, newKey, news, putDoc, sameDoc, tell, unlock, type Doc, type Link } from "../src/biz-share";
import { newShoppe, type Helper, type Shoppe } from "../src/biz-types";

const shoppe = (more: Partial<Shoppe> = {}) => newShoppe({ id: "a", ocean: "emerald", name: "Test Forge", trade: "Iron monger", island: "Admiral Island", owner: "Testmate", changedAt: 1, ...more });
const helper = (pirate: string, more: Partial<Helper> = {}): Helper => ({ id: pirate, ocean: "emerald", pirate, badge: null, jobs: [{ shoppe: "a" }], crafts: {}, changedAt: 1, ...more });
const doc = (s: Shoppe, staff: Helper[] = [], own: Shoppe["own"] = s.own) => docOf({ ...s, own }, { staff }, {}, []);
const wire = (d: Doc) => JSON.parse(JSON.stringify(d)) as Doc;

describe("the invite and the lock", () => {
  it("a code is found alone, in the link or in a message", async () => {
    const code = newCode();
    expect(code).toMatch(/^([2-9A-HJ-NP-Z]{4}-){4}[2-9A-HJ-NP-Z]{4}$/);
    for (const t of [code, code.toLowerCase(), code.replaceAll("-", ""), code.replaceAll("-", " "), inviteLink([{ code }]), `Join my shoppe! ${inviteLink([{ code }])} see you there`, `code: ${code}.`]) expect(codeIn(t), t).toBe(code);
    for (const t of ["", "hello", "ABCD-EFGH", "https://barnacle.here/join"]) expect(codeIn(t), t).toBeNull();
    expect(new URL(inviteLink([{ code }])).pathname + new URL(inviteLink([{ code }])).search).toBe("/join"); // the code is never sent
    expect(await codePrint(code)).toMatch(/^[0-9a-f]{32}$/);
    expect(await codeKey(code)).not.toContain(await codePrint(code));
  });
  it("says which shoppe it is, for several in one link, and older apps still find the code", () => {
    const some = [{ code: newCode(), name: "Bob's (Best) Forge, no. 2~", what: "Iron monger stall", island: "Admiral Island" }, { code: newCode(), name: "Été_Tailor", what: "Tailor", island: undefined }], url = inviteLink(some);
    expect(url).toMatch(/^https:\/\/barnacle\.here\/join#[\w%~,-]+$/); // nothing a chat would end the link at
    expect(invitesIn(`Join us: ${url} see you`)).toEqual([some[0], { ...some[1], name: "Été Tailor" }]);
    expect(codeIn(url)).toBe(some[0].code);
    expect(invitesIn(`${inviteLink([some[0]])}\n${inviteLink([{ code: some[1].code }])}`).map((x) => x.code)).toEqual(some.map((x) => x.code));
    expect(invitesIn(some[0].code.toLowerCase())).toEqual([{ code: some[0].code }]);
    for (const t of ["", "#", "https://barnacle.here/join#ABCD~x", "#%E0%A4%A~%"]) expect(invitesIn(t), t).toEqual([]);
    const many = inviteLink(Array.from({ length: 30 }, () => ({ ...some[0], code: newCode() })));
    expect(many.length).toBeLessThanOrEqual(1900);
    expect(invitesIn(many)).toHaveLength(30);
  });
  it("only the right key opens it, and only as what it is", async () => {
    const key = newKey(), text = await lock(key, "x/shoppe", { coffers: 120500, notes: "my secret" });
    expect(text).toMatch(/^[A-Za-z0-9+/=]+$/);
    expect(atob(text)).not.toContain("secret");
    expect(await unlock(key, "x/shoppe", text)).toEqual({ coffers: 120500, notes: "my secret" });
    await expect(unlock(newKey(), "x/shoppe", text)).rejects.toThrow();
    await expect(unlock(key, "x/ledger", text)).rejects.toThrow();
  });
});

describe("two people's changes", () => {
  const had = shoppe({ notes: "old", wages: { basic: 10, skilled: 20, expert: 30 } }), people = [helper("Ann"), helper("Bob")], base = doc(had, people);
  it("both stay when they changed different things", () => {
    const mine = doc({ ...had, notes: "mine", changedAt: 5 }, people), theirs = doc({ ...had, coffers: 900, coffersAt: 9, rent: 5000, changedAt: 9 }, [...people, helper("Cat", { notes: "Ann's alt" })]);
    const both = mergeDocs(base, mine, theirs);
    expect(both.about).toMatchObject({ notes: "mine", rent: 5000 });
    expect(both.coffers.coffers).toBe(900);
    expect(Object.keys(both.staff)).toEqual(["ann", "bob", "cat"]);
    expect(sameDoc(both, mergeDocs(base, theirs, mine))).toBe(true); // it doesn't matter who's first
  });
  it("the same thing changed twice: the later one stays, and a reading is as new as it was read", () => {
    const early = doc({ ...had, notes: "early", stock: [{ item: "Iron", have: 5, buy: 1, sell: null, use: null, min: 0, max: 0 }], stockAt: 50, changedAt: 5 }), late = doc({ ...had, notes: "late", stock: [], stockAt: 20, changedAt: 9 });
    for (const m of [mergeDocs(base, early, late), mergeDocs(base, late, early)]) { expect(m.about.notes).toBe("late"); expect(m.stock.stockAt).toBe(50); }
  });
  it("one pirate's note and their pay can come from two people; somebody taken off stays off", () => {
    const mine = doc(had, [helper("Ann", { notes: "an alt" }), helper("Bob")]), theirs = doc(had, [helper("Ann", { jobs: [{ shoppe: "a", pay: { basic: 12, skilled: null, expert: null } }] })]);
    const both = mergeDocs(base, mine, theirs);
    expect(both.staff.ann).toMatchObject({ notes: "an alt", pay: { basic: 12 } });
    expect(both.staff.bob).toBeUndefined();
  });
  it("the first time two copies meet: what was shared goes first, and nothing filled in is lost to an empty field", () => {
    const mine = doc(shoppe({ id: "a", notes: "from mine", rent: 1, wages: { basic: 9, skilled: null, expert: null }, coffers: 7, coffersAt: 99 }), [helper("Dan")]), theirs = doc(shoppe({ rent: 2, coffers: 8, coffersAt: 50 }), [helper("Ann")]);
    const both = mergeDocs(null, mine, theirs);
    expect(both.about).toMatchObject({ notes: "from mine", rent: 2, wages: { basic: 9 } });
    expect(both.coffers.coffers).toBe(7);
    expect(Object.keys(both.staff)).toEqual(["ann", "dan"]);
  });
  it("comes back into the app without touching other shoppes", () => {
    const s = shoppe({ id: "local" }), ann = helper("Ann", { id: "h1", jobs: [{ shoppe: "local" }, { shoppe: "other" }] }), bob = helper("Bob", { id: "h2", jobs: [{ shoppe: "local" }, { shoppe: "other" }] }), all = { staff: [ann, bob] };
    const old = docOf(s, all, {}, []), next = { ...old, staff: { ann: { ...old.staff.ann, notes: "hers" }, cat: { pirate: "Cat", badge: null, crafts: {} } }, usual: { Iron: { item: "Iron", way: "dock" as const, qty: null, price: 4 } } };
    const put = putDoc(wire(next), old, s, all);
    expect(put.staff.map((h) => [h.pirate, h.notes, h.jobs.map((j) => j.shoppe)])).toEqual([["Ann", "hers", ["local", "other"]], ["Cat", undefined, ["local"]], ["Bob", undefined, ["other"]]]);
    expect(put.shoppe).toMatchObject({ id: "local", role: "owner" });
    expect(put.shoppe.own).toEqual({ Iron: { way: "dock", qty: null, price: 4 } }); // at this shoppe, and at no other
    const after = { staff: put.staff };
    expect(sameDoc(docOf(put.shoppe, after, {}, []), next)).toBe(true); // nothing to send back
    expect(old.usual).toEqual({});
  });
  it("only what this trade uses goes along with the prices", () => {
    const rum = { way: "dock" as const, qty: null, price: 3 }, own = shoppe({ own: { Iron: { way: "dock", qty: null, price: 3 }, "Rum spice": rum } });
    expect(Object.keys(doc(own).usual)).toEqual(["Iron"]);
    const theirs = { ...doc(own), usual: {} };
    expect(putDoc(theirs, doc(own), own, { staff: [] }).shoppe.own).toEqual({ "Rum spice": rum }); // the one that never went along stays
  });
  it("says what changed, once an hour for the same thing", () => {
    const after = doc({ ...had, wages: { basic: 11, skilled: 20, expert: 30 }, orders: [{ buyer: "X", item: "Y", qty: 1, last: "", ready: "Ready", escrow: null }], ordersAt: 5 }, [helper("Ann", { levelsAt: 9 }), helper("Cat")]);
    expect(news(base, after)).toEqual(["read the orders", "added Cat to the staff", "took Bob off the staff", "changed the wages"]);
    const once = tell([], "Ann", ["changed the wages"], 1000);
    expect(tell(once, "Ann", ["changed the wages"], 2000)).toEqual([{ at: 2000, who: "Ann", what: "changed the wages" }]);
    expect(tell(once, "Bob", ["changed the wages"], 2000)).toHaveLength(2);
  });
  it("takes staff whose names end in -East or -West, and says which part it can't read", () => {
    const d = wire(doc(shoppe(), [helper("Bob"), helper("Bob-East"), helper("Ann-West")])), parts: string[] = [];
    expect(checkDoc(d)).toEqual(d);
    for (const bad of ["-east", "bob-", "b", "bob east", "__proto__"]) expect(checkDoc({ ...d, staff: JSON.parse(`{"${bad}":${JSON.stringify({ ...d.staff.bob, pirate: bad })}}`) }, (p) => parts.push(p)), bad).toBeNull();
    expect(parts).toEqual(Array(5).fill("staff"));
  });
  it("doesn't believe what isn't a shoppe", () => {
    expect(checkDoc(wire(base))).toEqual(wire(base));
    expect(checkDoc({ ...wire(base), v: 3 })).toBe("newer");
    for (const bad of [null, 5, {}, { ...base, about: { ...base.about, trade: "Bank" } }, { ...base, stock: { stock: [{ item: 5 }], stockAt: null } }, { ...base, staff: { ann: { pirate: "Bob", crafts: {} } } }, { ...base, usual: { Iron: { item: "Iron", way: "dock", price: "x", qty: null } } }]) expect(checkDoc(bad as unknown)).toBeNull();
  });
});

describe("two people's records", () => {
  const l = (at: number, poe = 5, text = "Sold 1 units of Iron to X at Y."): Line => ({ at: at * 60_000, poe, text }), book = (...lines: Line[]) => { const b = addLines({ id: "", lines: [], spans: [] } as Ledger, lines).ledger; return { lines: b.lines, spans: b.spans }; };
  it("are added together, the same line once and a real double twice", () => {
    const mine = book(l(1), l(2), l(2)), theirs = book(l(2), l(2), l(3)), both = mergeRecords(null, mine, theirs);
    expect(both.lines.map((x) => x.at / 60_000)).toEqual([1, 2, 2, 3]);
    expect(both.spans).toEqual([[60_000, 180_000]]);
    expect(mergeRecords(null, theirs, mine)).toEqual(both);
  });
  it("what somebody deleted or took back stays gone, and what the other added stays", () => {
    const base = book(l(1), l(2));
    expect(mergeRecords(base, { lines: [], spans: [] }, base).lines).toEqual([]);
    expect(mergeRecords(base, book(l(1)), book(l(1), l(2), l(3))).lines.map((x) => x.at / 60_000)).toEqual([1, 3]);
    expect(mergeRecords(base, base, book(l(1)))).toEqual(book(l(1)));
  });
});

describe("who looked at each page last", () => {
  const all = { staff: [] }, H = 3_600_000, NOW = 1_798_500_000_000, link = (told: Doc["told"] = []) => ({ people: [{ id: "1", name: "Ann", owner: true, you: true, joinedAt: 0 }, { id: "2", name: "Bob", owner: false, you: false, joinedAt: 0 }], base: { told } }) as unknown as Link;
  it("goes along with your name, and comes back as yours", () => {
    const s = shoppe({ seen: { orders: { at: NOW } } }), d = docOf(s, all, {}, [], "Ann");
    expect(d.seen).toEqual({ orders: { at: NOW, who: "Ann" } });
    expect(checkDoc(wire(d))).toEqual(wire(d));
    expect(checkDoc({ ...wire(d), seen: { orders: { at: "now", who: "Ann" } } })).toBeNull();
    expect(putDoc(d, d, s, all, "Ann").shoppe.seen).toEqual({ orders: { at: NOW } });
    expect(putDoc(d, d, shoppe(), all, "Bob").shoppe.seen).toEqual({ orders: { at: NOW, who: "Ann" } });
  });
  it("the newest look counts, page by page, also when nothing else changed", () => {
    const base = docOf(shoppe({ seen: { orders: { at: 10, who: "Bob" }, wages: { at: 10, who: "Bob" } } }), all, {}, [], "Ann"), mine = { ...base, seen: { ...base.seen, wages: { at: 20, who: "Ann" } } }, theirs = { ...base, seen: { orders: { at: 30, who: "Bob" }, wages: { at: 10, who: "Bob" } } };
    for (const m of [mergeDocs(base, mine, theirs), mergeDocs(base, theirs, mine)]) expect(m.seen).toEqual({ orders: { at: 30, who: "Bob" }, wages: { at: 20, who: "Ann" } });
    expect(sameDoc(mine, base)).toBe(true);
    expect(moreSeen(mine, base, 0)).toBe(true);
    expect(moreSeen(base, mine, 0)).toBe(false);
  });
  it("an older Barnacle that leaves it out isn't corrected over and over", () => {
    const mine = docOf(shoppe({ seen: { orders: { at: 10 } } }), all, {}, [], "Ann"), { seen: _, ...old } = mine;
    expect(mergeDocs(old, mine, old).seen).toEqual(mine.seen);
    expect(moreSeen(mine, old, 5)).toBe(true); // read since the last time: sent
    expect(moreSeen(mine, old, 15)).toBe(false); // known already
  });
  it("says who, from the look or from the latest changes, and nobody when it isn't known", () => {
    expect(lastLook(shoppe({ seen: { wages: { at: NOW, who: "Bob" } } }), "wages", NOW, link())).toEqual({ at: NOW, who: "Bob", you: false });
    expect(lastLook(shoppe({ seen: { wages: { at: NOW } } }), "wages", NOW, link())).toMatchObject({ at: NOW, you: true });
    const told = link([{ at: NOW, who: "Bob", what: "read the orders" }]);
    expect(lastLook(shoppe(), "orders", NOW - 5000, told)).toEqual({ at: NOW, who: "Bob", you: false });
    expect(lastLook(shoppe(), "orders", NOW + H, told)).toEqual({ at: NOW + H, who: null, you: false }); // read again since, by an older Barnacle
    expect(lastLook(shoppe(), "records", NOW, link())).toBeNull();
    expect(lastLook(shoppe(), "staff", null, link())).toBeNull();
  });
});
