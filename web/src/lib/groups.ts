// Pure rules of /groups/ (docs/spec.md §11.1 #3): URL parsing, percentile population, best per row.
import type { Fighter, GroupProfile, Metric } from "./data";

export const MIN_GROUP = 2;
/** First four: Okabe-Ito picks (kept so existing groups do not change colour); the rest, chosen so every pair is >= ~13.8 CIEDE2000 apart
 *  and away from the corner red/blue (spec §11.5, §15 P2). By list position. */
export const GROUP_COLORS = [
  "#E69F00", "#56B4E9", "#00B98A", "#CC79A7", "#CEF034", "#8E964B", "#87F3F6", "#EEA285",
  "#B4ADF4", "#B6F0B4", "#AE66ED", "#F8DC90", "#D37121", "#2BA2A5", "#1EAC2E",
] as const;

/** Colour of member `i`: the palette for the first 15, then golden-angle hues in OKLCH at fixed lightness (spec §15.1 #12). */
export function groupColor(i: number): string {
  if (i < GROUP_COLORS.length) return GROUP_COLORS[i];
  const h = ((((i - GROUP_COLORS.length) * 137.508 + 40) % 360) * Math.PI) / 180;
  const L = 0.78, C = 0.13;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + lin.map((c) => {
    const x = Math.min(1, Math.max(0, c));
    const g = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
    return Math.round(g * 255).toString(16).padStart(2, "0");
  }).join("");
}

/** From this many members the radar drops the fill and thins the line, and the cards go compact. */
export const BIG_GROUP = 16;
export const NOTE_FEW = "Add at least 2 fighters";
export const notFound = (slug: string) => `Fighter not found: ${slug}`;
export const notFoundCategory = (id: string) => `Category not found: ${id}`;
export const NOTE_DIV_AVG = "Division average: its percentiles sit near 50 by definition";
export const NOTE_NO_PERIOD = "Categories always use all fights since 2010";
export const NOTE_PER_FIGHT = "Categories are averages: not shown in per-fight charts";
export const NOTE_CATEGORIES = "Categories could not load";
/** `div:`, `arch:`, `disc:` or `belt:` ids are categories (spec §15.1 #2). */
export const isCategoryId = (s: string) => /^(div|arch|disc|belt):/.test(s);

export interface GroupUrl {
  slugs: string[]; // fighter slugs and category ids, in URL order
  notes: string[];
}

/** A group member: a fighter or a category average, told apart by `kind` (only categories have it). */
export type Member = Fighter | GroupProfile;
export const isGroup = (m: Member): m is GroupProfile => "kind" in m;

/** `?f=a,b,id`: slugs and category ids mixed; drops empties and duplicates, discards unknown ones (with a notice). */
export function parseGroup(raw: string | null, exists: (slug: string) => boolean, existsCategory: (id: string) => boolean = () => false): GroupUrl {
  const notes: string[] = [];
  const seen = new Set<string>();
  const valid: string[] = [];
  for (const part of (raw ?? "").split(",")) {
    const slug = part.trim();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    if (isCategoryId(slug)) {
      if (existsCategory(slug)) valid.push(slug);
      else notes.push(notFoundCategory(slug));
    } else if (exists(slug)) valid.push(slug);
    else notes.push(notFound(slug));
  }
  const slugs = valid;
  // A lone category is enough: it shows its own fighters (spec §15.1 #10).
  if (slugs.length < MIN_GROUP && !(slugs.length === 1 && isCategoryId(slugs[0]))) notes.push(NOTE_FEW);
  return { slugs, notes };
}

/** Query string of a group; an empty list gives `?f=`. `keep` carries the chart block's tab and mode (spec §12.1 #1), when valid. */
export function groupQuery(slugs: string[], keep?: URLSearchParams): string {
  let qs = `?f=${slugs.join(",")}`;
  const chart = keep?.get("chart");
  const mode = keep?.get("mode");
  if (chart && ["performance", "returns", "length", "methods"].includes(chart)) qs += `&chart=${chart}`;
  if (mode === "points" || mode === "line") qs += `&mode=${mode}`;
  return qs;
}

export type Population = "division" | "global";
export type Pcts = Record<Metric, number>;

/**
 * Division percentiles when every fighter with data fights in the same division (and has division percentiles);
 * otherwise all fighters. Fighters without data do not take part in the decision. `forceGlobal` is the viewer setting.
 */
export function groupPopulation(fs: Member[], forceGlobal = false): { pop: Population; division: string | null } {
  // A category counts as its `division` (null for archetype, discipline and belt, which forces global).
  const divOf = (m: Member) => (isGroup(m) ? m.division : m.weight_class);
  const withData = fs.filter((f) => f.percentiles);
  const div = withData[0] ? divOf(withData[0]) : null;
  const shared = !forceGlobal && !!div && withData.every((f) => divOf(f) === div && f.percentiles!.division);
  return shared ? { pop: "division", division: div } : { pop: "global", division: null };
}

/** The percentiles a fighter brings to the chosen population, or null (No data: no polygon, no competing). */
export const groupPcts = (f: Member, pop: Population): Pcts | null => f.percentiles?.[pop] ?? null;

/**
 * Per row, which columns are best: highest rounded percentile (SApM is already inverted in the data); ties mark all.
 * Columns without data never compete, and a lone competitor is not "best" of anything.
 */
export function bestPerRow(cols: (Pcts | null)[], metrics: Metric[]): Record<Metric, boolean[]> {
  const out = {} as Record<Metric, boolean[]>;
  const competing = cols.filter(Boolean).length;
  for (const m of metrics) {
    const vals = cols.map((p) => (p ? Math.round(p[m]) : null));
    const top = Math.max(...vals.filter((v): v is number => v != null));
    out[m] = vals.map((v) => competing >= 2 && v != null && v === top);
  }
  return out;
}
