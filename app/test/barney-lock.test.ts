// Barney lock (1.6.0): Barney's look is final (docs/BARNEY.md). Any change to a drawing of him fails here,
// which stops the build. Fingerprints in barney-lock.json are only updated with Pengybr's okay.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as faces from "../src/barney-faces";
import locked from "./barney-lock.json";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));
const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
// Text is compared with Unix line endings, so a Windows checkout (CRLF) gives the same fingerprint.
const text = (path: string) => read(path).toString("utf8").replace(/\r\n/g, "\n");

function headerSvg(): string {
  const html = text("app/index.html");
  const m = html.match(/<svg class="barney"[\s\S]*?<\/svg>/);
  if (!m) throw new Error('The header Barney (<svg class="barney">) is missing from app/index.html');
  return m[0];
}

function iconFiles(dir = "app/src-tauri/icons/"): string[] {
  return readdirSync(new URL(dir, root)).sort().flatMap((name) => {
    const path = dir + name;
    return statSync(new URL(path, root)).isDirectory() ? iconFiles(path + "/") : [path];
  });
}

function current(): Record<string, string> {
  const out: Record<string, string> = { "app/index.html#barney": sha(headerSvg()) };
  for (const [name, svg] of Object.entries(faces).sort()) out[`app/src/barney-faces.ts#${name}`] = sha(svg as string);
  for (const path of iconFiles()) out[path] = sha(read(path));
  out["docs/barney/barney-master.svg"] = sha(text("docs/barney/barney-master.svg"));
  return out;
}

// The parts that never change (docs/BARNEY.md): shadow, plates, seams, opening, lip, outline, shine.
function body(svg: string): string[] {
  const parts = [
    /<ellipse cx="50" cy="85"[^>]*\/>/, /<polygon points="14,84[^>]*\/>/, /<polygon points="27,84[^>]*\/>/,
    /<polygon points="42,84[^>]*\/>/, /<polygon points="58,84[^>]*\/>/, /<polygon points="73,84[^>]*\/>/,
    /<line x1="27"[^>]*\/>/, /<line x1="42"[^>]*\/>/, /<line x1="58"[^>]*\/>/, /<line x1="73"[^>]*\/>/,
    /<ellipse cx="50" cy="50"[^>]*\/>/, /<path d="M33 50 L36\.4[^>]*\/>/, /<path d="M14 84 L33[^>]*\/>/,
    /<path d="M45 56[^>]*\/>/,
  ];
  return parts.map((re) => svg.match(re)?.[0] ?? `missing ${re}`);
}

describe("Barney lock", () => {
  it("every drawing of Barney matches its approved fingerprint", () => {
    const now = current();
    const changed = Object.keys({ ...now, ...locked }).filter((k) => now[k] !== (locked as Record<string, string>)[k]);
    if (changed.length) {
      console.error(
        "Barney changed: " + changed.join(", ") +
          "\nHis look is final (docs/BARNEY.md). Only with Pengybr's okay, put these in app/test/barney-lock.json:\n" +
          JSON.stringify(now, null, 2),
      );
    }
    expect(changed).toEqual([]);
  });

  it("every face is built on the header Barney's exact body", () => {
    const master = body(headerSvg());
    expect(master.some((p) => p.startsWith("missing"))).toBe(false);
    for (const [name, svg] of Object.entries(faces)) expect(body(svg as string), name).toEqual(master);
  });

  it("the master SVG in docs is an exact copy of the header Barney", () => {
    const inner = (svg: string) => svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>")).replace(/<!--[\s\S]*?-->/g, "").trim();
    expect(inner(text("docs/barney/barney-master.svg"))).toBe(inner(headerSvg()));
  });
});
