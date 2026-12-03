// Pure rules for the Striking and Grappling panels of the fight page (docs/spec.md §14.1 #6, #7). No imports at runtime.
import type { FightStats } from "./data";

type Stats = Partial<FightStats> | null | undefined;

/** Striking has data only if stats exist and sig_landed, clinch and ground are all present. */
export function hasStrikingData(s: Stats): s is Stats & { sig_landed: number; clinch: number; ground: number } {
  return s != null && s.sig_landed != null && s.clinch != null && s.ground != null;
}

/** Grappling has data only if stats exist and td, td_attempted, taken_down and sub_att are all present. */
export function hasGrapplingData(s: Stats): boolean {
  return s != null && s.td != null && s.td_attempted != null && s.taken_down != null && s.sub_att != null;
}

/** Where the significant strikes landed: distance = sig_landed − clinch − ground (never below 0), clinch, ground. */
export function strikeSplit(s: Stats): { distance: number; clinch: number; ground: number } | null {
  if (!hasStrikingData(s)) return null;
  return { distance: Math.max(0, s.sig_landed - s.clinch - s.ground), clinch: s.clinch, ground: s.ground };
}
