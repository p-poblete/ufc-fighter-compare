// Build-only (Node): every fight of public/data/fighters/ grouped by id, read once and cached in the module.
// Side `a` is the winner, or the lower slug on a draw / no contest, so the URL and the order never depend on where you came from.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Fight, Fighter } from "./data";

export interface FightSide {
  f: Fighter;
  x: Fight;
}
export interface FightPair {
  id: string;
  a: FightSide;
  b: FightSide;
}

/** One row of a fighter's career around a fight (`here` marks the fight of the page). */
export interface CareerRow {
  id: string;
  here: boolean;
  /** False when the other side has no data, so there is no page to link to. */
  linked: boolean;
  x: Fight;
}
export interface CareerContext {
  before: CareerRow[];
  here: CareerRow;
  after: CareerRow[];
}

interface Indexes {
  pairs: FightPair[];
  career: Map<string, Fight[]>; // slug -> fights by date
  byDate: Map<string, FightPair[]>; // date -> pairs in SAME_NIGHT order
  ids: Set<string>;
}

/** Fixed division order of the Same night list (docs/spec.md §14.1 #9); anything else, and no division, goes last. */
export const DIVISION_ORDER = [
  "Heavyweight", "Light Heavyweight", "Middleweight", "Welterweight", "Lightweight", "Featherweight", "Bantamweight", "Flyweight",
  "Women's Featherweight", "Women's Bantamweight", "Women's Flyweight", "Women's Strawweight", "Catch Weight",
];
const divRank = (w: string | null) => {
  const i = w ? DIVISION_ORDER.indexOf(w) : -1;
  return i < 0 ? DIVISION_ORDER.length : i;
};

let cache: Promise<Indexes> | null = null;

async function load(): Promise<Indexes> {
  const dir = join(process.cwd(), "public/data/fighters");
  const files = (await readdir(dir)).filter((n) => n.endsWith(".json")).sort();
  const sides = new Map<string, FightSide[]>();
  const career = new Map<string, Fight[]>();
  for (const n of files) {
    const f: Fighter = JSON.parse(await readFile(join(dir, n), "utf-8"));
    career.set(f.slug, [...f.fights].sort((m, n) => (m.date < n.date ? -1 : m.date > n.date ? 1 : m.id < n.id ? -1 : 1)));
    for (const x of f.fights) {
      const list = sides.get(x.id) ?? [];
      list.push({ f, x });
      sides.set(x.id, list);
    }
  }
  const out: FightPair[] = [];
  for (const [id, list] of sides) {
    if (list.length !== 2) continue;
    const [p, q] = list;
    const pFirst = p.x.result === "W" && q.x.result !== "W" ? true : q.x.result === "W" && p.x.result !== "W" ? false : p.f.slug < q.f.slug;
    out.push(pFirst ? { id, a: p, b: q } : { id, a: q, b: p });
  }
  out.sort((m, n) => (m.id < n.id ? -1 : 1));
  const byDate = new Map<string, FightPair[]>();
  for (const p of out) byDate.set(p.a.x.date, [...(byDate.get(p.a.x.date) ?? []), p]);
  for (const list of byDate.values())
    list.sort((m, n) => Number(n.a.x.title) - Number(m.a.x.title) || divRank(m.a.x.weight_class) - divRank(n.a.x.weight_class) || (m.id < n.id ? -1 : 1));
  return { pairs: out, career, byDate, ids: new Set(out.map((p) => p.id)) };
}

/** All fights as pairs, sorted by id; the first call reads the fighter files, later calls reuse the result. */
export async function allFights(): Promise<FightPair[]> {
  return (await (cache ??= load())).pairs;
}

/** The fighter's 2 fights before and 2 after the fight `id`, in date order (indexes built once). */
export async function careerContext(slug: string, id: string): Promise<CareerContext> {
  const ix = await (cache ??= load());
  const list = ix.career.get(slug) ?? [];
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) throw new Error(`fight ${id} is not in ${slug}'s record`); // cannot happen: pairs come from the same files
  const row = (x: Fight): CareerRow => ({ id: x.id, here: x.id === id, linked: ix.ids.has(x.id), x });
  return { before: list.slice(Math.max(0, i - 2), i).map(row), here: row(list[i]), after: list.slice(i + 1, i + 3).map(row) };
}

/** The other fights of the same date: title bouts first, then the fixed division order, then id. */
export async function sameNight(id: string, date: string): Promise<FightPair[]> {
  const ix = await (cache ??= load());
  return (ix.byDate.get(date) ?? []).filter((p) => p.id !== id);
}
