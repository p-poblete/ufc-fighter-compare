"""groups.json (spec 15.1 #1): one averaged profile per category (division, archetype, discipline, belt)."""

from __future__ import annotations

import pandas as pd

from pipeline import metrics
from pipeline.data import CAREER_METRICS, slugify
from pipeline.export import belts_for, clean

MIN_N = 5  # categories with fewer members are not published
KINDS = {"division": "div", "archetype": "arch", "discipline": "disc", "belt": "belt"}
BELTS = {"champion": "Champion", "interim": "Interim", "former": "Former"}
INITIALS = {  # closed table: id -> monogram (a test checks they are unique)
    "div:flyweight": "FLY",
    "div:bantamweight": "BW",
    "div:featherweight": "FW",
    "div:lightweight": "LW",
    "div:welterweight": "WW",
    "div:middleweight": "MW",
    "div:light-heavyweight": "LHW",
    "div:heavyweight": "HW",
    "div:catchweight": "CW",
    "div:womens-strawweight": "W-SW",
    "div:womens-flyweight": "W-FLY",
    "div:womens-bantamweight": "W-BW",
    "div:womens-featherweight": "W-FW",
    "arch:striker": "STR",
    "arch:grappler": "GRP",
    "arch:balanced": "BAL",
    "disc:bjj": "BJJ",
    "disc:boxing": "BOX",
    "disc:muay-thai": "MT",
    "disc:wrestling": "WR",
    "disc:kickboxing": "KB",
    "disc:karate": "KAR",
    "disc:judo": "JUD",
    "disc:sambo": "SAM",
    "disc:kung-fu": "KF",
    "disc:taekwondo": "TKD",
    "belt:champion": "CH",
    "belt:interim": "INT",
    "belt:former": "FMR",
}


def _mean(frame: pd.DataFrame) -> dict:
    return {m: clean(round(float(frame[m].mean()), 1)) for m in CAREER_METRICS}


def _profile(
    gid: str,
    kind: str,
    label: str,
    division: str | None,
    members: pd.DataFrame,
    fights: pd.DataFrame,
    global_pct: pd.DataFrame,
    division_pct: pd.DataFrame,
    rank: dict[str, tuple[int, float, str]],
) -> dict:
    slugs = set(members["fighter_slug"])
    own = fights[fights["fighter_slug"].isin(slugs)]
    wins_by, losses_by = metrics.method_breakdown(own, "W"), metrics.method_breakdown(own, "L")
    wins = sum(wins_by.values())
    duration = metrics.durations(own)
    timed = own[own["fight_time_s"].notna()]
    first = int(((timed["round"] == 1) & (timed["method"] != "DEC")).sum())
    duration["r1_pct"] = round(first / len(timed) * 100, 1) if len(timed) else None
    career = _mean(members)
    # positions in index.json (same build), best composite index first, then name
    ordered = sorted(slugs, key=lambda s: (-rank[s][1], rank[s][2]))
    return {
        "id": gid,
        "kind": kind,
        "label": label,
        "n": len(members),
        "career": career,
        "percentiles": {
            "global": _mean(global_pct.loc[members.index]),
            "division": _mean(division_pct.loc[members.index]) if kind == "division" else None,
            "inverted": sorted(metrics.INVERTED),
        },
        "wins_by": wins_by,
        "losses_by": losses_by,
        "duration": duration,
        "finish": round((wins_by["KO/TKO"] + wins_by["SUB"]) / wins * 100, 1) if wins else None,
        "sl": career["slpm"],
        "td": career["td_avg"],
        "division": division,
        "initials": INITIALS[gid],
        "members": [rank[s][0] for s in ordered],
    }


def build_groups(
    fights: pd.DataFrame,
    fighters: pd.DataFrame,
    global_pct: pd.DataFrame,
    division_pct: pd.DataFrame,
    champions: pd.DataFrame,
    directory: list[dict],
    min_n: int = MIN_N,
) -> list[dict]:
    """Deterministic list of profiles with n >= min_n, sorted by kind then id.

    `directory` has the same order as index.json: its position is the member id, `ix` the composite index.
    """
    rank = {r["s"]: (i, r["ix"], r["n"]) for i, r in enumerate(directory) if r.get("ix") is not None}
    pop = metrics.percentile_population(fighters)
    pop = pop[pop.index.isin(global_pct.index)]
    by_fighter = dict(tuple(fights.groupby("fighter_slug", sort=False)))
    held = {slug: {b["kind"] for b in belts_for(slug, by_fighter[slug], champions)} for slug in pop["fighter_slug"]}
    candidates: list[tuple[str, str, str, str | None, pd.DataFrame]] = []

    def add(kind: str, label: str, members: pd.DataFrame, division: str | None = None) -> None:
        candidates.append((f"{KINDS[kind]}:{slugify(label)}", kind, label, division, members))

    in_division = pop[pop.index.isin(division_pct.index)]
    for label in sorted(in_division["weight_class"].dropna().unique()):
        add("division", label, in_division[in_division["weight_class"] == label], label)
    for column, kind in (("archetype", "archetype"), ("discipline", "discipline")):
        for label in sorted(pop[column].dropna().unique()):
            add(kind, label, pop[pop[column] == label])
    for key, label in BELTS.items():
        add("belt", label, pop[pop["fighter_slug"].map(lambda s, k=key: k in held[s])])
    return [
        _profile(gid, kind, label, division, members, fights, global_pct, division_pct, rank)
        for gid, kind, label, division, members in sorted(candidates, key=lambda c: (list(KINDS).index(c[1]), c[0]))
        if len(members) >= min_n
    ]
