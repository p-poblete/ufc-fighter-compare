"""Freshness check (pipeline.freshness.check) with injected path and date."""

import json
from datetime import date

from pipeline.freshness import INVALID, check

TODAY = date(2026, 11, 29)


def _meta(tmp_path, content):
    path = tmp_path / "meta.json"
    path.write_text(content if isinstance(content, str) else json.dumps(content), encoding="utf-8")
    return path


def test_35_days_ok(tmp_path):
    code, msg = check(_meta(tmp_path, {"data_through": "2026-10-25"}), TODAY)
    assert code == 0 and msg.startswith("OK")


def test_36_days_stale(tmp_path):
    code, msg = check(_meta(tmp_path, {"data_through": "2026-10-24"}), TODAY)
    assert code == 1
    assert msg == "STALE: data through 2026-10-24, 36 days old"


def test_missing_file(tmp_path):
    assert check(tmp_path / "nope.json", TODAY) == (1, INVALID)


def test_invalid_json(tmp_path):
    assert check(_meta(tmp_path, "{not json"), TODAY) == (1, INVALID)


def test_missing_key(tmp_path):
    assert check(_meta(tmp_path, {"other": 1}), TODAY) == (1, INVALID)


def test_malformed_date(tmp_path):
    for bad in ["21/11/2026", "20261121", "2026-13-01", "", None, 5]:
        assert check(_meta(tmp_path, {"data_through": bad}), TODAY) == (1, INVALID)
