"""groups.json (spec 15.1 #1, CA54)."""

import json

import pandas as pd

from pipeline.data import CAREER_METRICS
from pipeline.groups import INITIALS, build_groups
from pipeline.metrics import compute_percentiles
from pipeline.paths import WEB_DATA

NO_BELTS = pd.DataFrame(columns=["division", "slug", "interim", "since"])


def _fixture():
    rows = [("a", 10.0, 1), ("b", 20.0, 2), ("c", 30.0, 3)]
    fighters = pd.DataFrame(
        [
            {
                "fighter_slug": s,
                "fighter": s,
                "weight_class": "Lightweight",
                "archetype": "Striker",
                "discipline": pd.NA,
                "ufc_fights": 3,
                **{m: v + i for i, m in enumerate(CAREER_METRICS)},
            }
            for s, v, _ in rows
        ]
    )
    for i, m in enumerate(CAREER_METRICS):
        fighters[m] = [r[1] + i for r in rows]
    fights = []
    for slug, result, method, rnd, secs in [
        ("a", "W", "KO/TKO", 1, 120),
        ("a", "W", "DEC", 3, 900),
        ("a", "L", "SUB", 2, 400),
        ("b", "W", "SUB", 1, 200),
        ("b", "L", "DEC", 3, 900),
        ("c", "W", "DEC", 3, 900),
        ("c", "W", "DEC", 3, 900),
    ]:
        fights.append(
            {
                "fighter_slug": slug,
                "result": result,
                "method": method,
                "round": rnd,
                "fight_time_s": secs,
                "title_bout": False,
                "weight_class": "Lightweight",
            }
        )
    return pd.DataFrame(fights), fighters


def _group(min_n):
    fights, fighters = _fixture()
    g, d = compute_percentiles(fighters)
    # index.json order is by slug; ix: b best, a and c tied (name breaks the tie)
    directory = [
        {"s": "a", "n": "Ann", "ix": 50.0},
        {"s": "b", "n": "Bob", "ix": 70.0},
        {"s": "c", "n": "Abe", "ix": 50.0},
    ]
    return build_groups(fights, fighters, g, d, NO_BELTS, directory, min_n=min_n), g, d


def test_means_sums_and_finish_of_sums():
    groups, g, d = _group(1)
    by_id = {x["id"]: x for x in groups}
    lw = by_id["div:lightweight"]
    assert lw["n"] == 3 and lw["division"] == "Lightweight" and lw["initials"] == "LW"
    assert lw["career"]["slpm"] == 20.0
    assert lw["percentiles"]["global"]["slpm"] == round(g["slpm"].mean(), 1)
    assert lw["percentiles"]["division"]["slpm"] == round(d["slpm"].mean(), 1)
    assert lw["wins_by"] == {"KO/TKO": 1, "SUB": 1, "DEC": 3, "OTHER": 0}
    assert lw["losses_by"]["SUB"] == 1 and lw["losses_by"]["DEC"] == 1
    assert lw["finish"] == 40.0  # 2 finishes / 5 wins, not a mean of per-fighter rates
    assert lw["duration"]["n"] == 7 and lw["duration"]["r1_pct"] == round(2 / 7 * 100, 1)
    arch = by_id["arch:striker"]
    assert arch["division"] is None and arch["percentiles"]["division"] is None
    assert "disc:bjj" not in by_id and "belt:champion" not in by_id


def test_members_are_index_positions_by_composite_then_name():
    groups, _, _ = _group(1)
    for g in groups:
        assert len(g["members"]) == g["n"] == 3
    assert {x["id"]: x for x in groups}["div:lightweight"]["members"] == [1, 2, 0]  # Bob, Abe, Ann


def test_published_members_exist_in_index():
    gpath, ipath = WEB_DATA / "groups.json", WEB_DATA / "index.json"
    if not (gpath.exists() and ipath.exists()):
        return
    size = len(json.loads(ipath.read_text(encoding="utf-8")))
    for g in json.loads(gpath.read_text(encoding="utf-8")):
        assert len(g["members"]) == g["n"] == len(set(g["members"]))
        assert all(0 <= m < size for m in g["members"])


def test_min_n_hides_small_categories():
    assert _group(5)[0] == []


def test_deterministic():
    assert _group(1)[0] == _group(1)[0]


def test_initials_unique():
    assert len(set(INITIALS.values())) == len(INITIALS)


def test_published_ids_are_the_known_ones():
    path = WEB_DATA / "groups.json"
    if not path.exists():
        return
    ids = [g["id"] for g in json.loads(path.read_text(encoding="utf-8"))]
    assert len(ids) == len(set(ids))
    assert set(ids) <= set(INITIALS)
    assert ids == EXPECTED_IDS


EXPECTED_IDS = [
    "div:bantamweight",
    "div:featherweight",
    "div:flyweight",
    "div:heavyweight",
    "div:light-heavyweight",
    "div:lightweight",
    "div:middleweight",
    "div:welterweight",
    "div:womens-bantamweight",
    "div:womens-featherweight",
    "div:womens-flyweight",
    "div:womens-strawweight",
    "arch:balanced",
    "arch:grappler",
    "arch:striker",
    "disc:bjj",
    "disc:boxing",
    "disc:judo",
    "disc:karate",
    "disc:kickboxing",
    "disc:kung-fu",
    "disc:muay-thai",
    "disc:sambo",
    "disc:wrestling",
    "belt:champion",
    "belt:former",
]
