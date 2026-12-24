// The native code only talks to our own server (security audit): its address must match the window's.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { WORKER_URL } from "../src/config";

it("the server's address is the same in the window and in the native code", () => {
  const rust = readFileSync(new URL("../src-tauri/src/lib.rs", import.meta.url), "utf8");
  expect(/const SERVER: &str = "(.*)";/.exec(rust)?.[1]).toBe(WORKER_URL);
});
