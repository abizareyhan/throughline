// One fully set-up sample world per starter kit (see scripts/samples.ts).
// Every file in ./worlds default-exports a SampleDef; they run in starter-kit order.
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { KITS } from "~/lib/kits";
import type { SampleDef } from "./lib";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "worlds");

export async function loadSamples(): Promise<SampleDef[]> {
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
  const defs = await Promise.all(files.map(async (f) => (await import(pathToFileURL(path.join(dir, f)).href)).default as SampleDef | undefined));
  const order = (kit: string) => KITS.findIndex((k) => k.id === kit);
  return defs.filter((d): d is SampleDef => !!d).sort((a, b) => order(a.kit) - order(b.kit));
}
