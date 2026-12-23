// Keyboard shortcuts for the damage counter, the kraken bombing timer and the trophy lookup. They work while the game is in front, so the
// officer never has to leave the battle board. Each one can be changed in Settings.
import { IS_MAC } from "./platform";
import type { DamageAction } from "./damage";

export interface ShortcutDef {
  id: string;
  label: string;
  action: DamageAction | { type: "krakenDown" } | { type: "lookUp" };
  defaultKeys: string;
}

export const SHORTCUTS: ShortcutDef[] = [
  { id: "themOne", label: "Enemy: one shot", action: { type: "hit", side: "them", kind: "shot", count: 1 }, defaultKeys: "Ctrl+Alt+Digit1" },
  { id: "themTwo", label: "Enemy: two shots", action: { type: "hit", side: "them", kind: "shot", count: 2 }, defaultKeys: "Ctrl+Alt+Digit2" },
  { id: "themRock", label: "Enemy: rock / edge", action: { type: "hit", side: "them", kind: "rock", count: 1 }, defaultKeys: "Ctrl+Alt+Digit3" },
  { id: "themRam", label: "Ram (both ships take it)", action: { type: "hit", side: "them", kind: "ram", count: 1 }, defaultKeys: "Ctrl+Alt+Digit4" },
  { id: "usOne", label: "Our ship: one shot", action: { type: "hit", side: "us", kind: "shot", count: 1 }, defaultKeys: "Ctrl+Alt+Shift+Digit1" },
  { id: "usTwo", label: "Our ship: two shots", action: { type: "hit", side: "us", kind: "shot", count: 2 }, defaultKeys: "Ctrl+Alt+Shift+Digit2" },
  { id: "usRock", label: "Our ship: rock / edge", action: { type: "hit", side: "us", kind: "rock", count: 1 }, defaultKeys: "Ctrl+Alt+Shift+Digit3" },
  { id: "usRam", label: "Ram (both ships take it, second key)", action: { type: "hit", side: "us", kind: "ram", count: 1 }, defaultKeys: "Ctrl+Alt+Shift+Digit4" },
  { id: "undo", label: "Undo the last click", action: { type: "undoLast" }, defaultKeys: "Ctrl+Alt+KeyZ" },
  { id: "krakenDown", label: "Kraken: head down", action: { type: "krakenDown" }, defaultKeys: "Ctrl+Alt+KeyB" },
  { id: "lookUp", label: "Look up a pirate (SMH mode)", action: { type: "lookUp" }, defaultKeys: "Ctrl+Alt+KeyL" },
];

const MODS = ["Ctrl", "Alt", "Shift"] as const;

// Key names the shortcut library accepts (the same names browsers report as KeyboardEvent.code).
const ALLOWED = new RegExp(
  "^(Digit[0-9]|Key[A-Z]|Numpad[0-9]|NumpadAdd|NumpadSubtract|NumpadMultiply|NumpadDivide|NumpadDecimal|NumpadEnter|F([1-9]|1[0-9]|2[0-4])|" +
    "Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|Insert|Delete|Backquote|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$",
);
const ALWAYS_OK = /^(F([1-9]|1[0-9]|2[0-4])|Numpad.+)$/; // fine without Ctrl/Alt

export type RecordResult = { ok: true; keys: string } | { ok: false; reason: string } | { ok: false; reason: null };

/** Turns a key press into a shortcut like "Ctrl+Alt+Digit1", or explains why it can't be one. */
export function fromKeyEvent(e: { code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): RecordResult {
  if (/^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(e.code)) return { ok: false, reason: null }; // still holding modifiers
  if (e.metaKey) return { ok: false, reason: `The ${IS_MAC ? "Command" : "Windows"} key can't be part of a shortcut.` };
  if (!ALLOWED.test(e.code)) return { ok: false, reason: "That key can't be used for a shortcut." };
  if (!e.ctrlKey && !e.altKey && !ALWAYS_OK.test(e.code)) {
    return { ok: false, reason: `Add ${IS_MAC ? "Control or Option" : "Ctrl or Alt"}, so the shortcut doesn't block normal typing in the game.` };
  }
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean);
  return { ok: true, keys: [...mods, e.code].join("+") };
}

/** "Ctrl+Alt+Digit1" → "Ctrl + Alt + 1" for display. */
export function prettyKeys(keys: string): string {
  return keys
    .split("+")
    .map((k) => k.replace(/^Digit/, "").replace(/^Key/, "").replace(/^Numpad/, "Num ").replace(/^Arrow/, "")
      .replace(/^Ctrl$/, IS_MAC ? "Control" : "Ctrl").replace(/^Alt$/, IS_MAC ? "Option" : "Alt"))
    .join(" + ");
}

/** Normalises modifier order so "Alt+Ctrl+X" and "Ctrl+Alt+X" compare equal. */
export function normalise(keys: string): string {
  const parts = keys.split("+");
  const key = parts.pop()!;
  return [...MODS.filter((m) => parts.includes(m)), key].join("+");
}

/** Finds shortcuts that share the same keys. */
export function duplicates(map: Record<string, string>): Set<string> {
  const seen = new Map<string, string[]>();
  for (const [id, keys] of Object.entries(map)) {
    if (!keys) continue;
    const k = normalise(keys);
    seen.set(k, [...(seen.get(k) ?? []), id]);
  }
  return new Set([...seen.values()].filter((ids) => ids.length > 1).flat());
}

export const defaultShortcutMap = () => Object.fromEntries(SHORTCUTS.map((s) => [s.id, s.defaultKeys]));
