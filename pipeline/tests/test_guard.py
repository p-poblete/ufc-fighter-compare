"""95 % row guard for the source refreshes, without network."""

import pandas as pd
import pytest

from pipeline import photos, refresh_enrichment
from pipeline.guard import ensure_enough_rows


def test_guard_threshold(capsys):
    ensure_enough_rows("x.csv", 95, 100)
    ensure_enough_rows("x.csv", 1, None)
    with pytest.raises(SystemExit) as exc:
        ensure_enough_rows("x.csv", 94, 100)
    assert exc.value.code == 1
    assert capsys.readouterr().out.strip() == "ERROR: x.csv: 94 rows < 95% of 100"


def test_photos_refresh_does_not_write_when_shrinking(tmp_path, monkeypatch):
    snap = tmp_path / "photos.csv"
    snap.write_text("slug\n" + "\n".join(f"s{i}" for i in range(10)) + "\n", encoding="utf-8")
    before = snap.read_text(encoding="utf-8")
    monkeypatch.setattr(photos, "SNAPSHOT", snap)
    monkeypatch.setattr(photos.pd, "read_parquet", lambda *a, **k: pd.DataFrame({"fighter": [], "fighter_slug": []}))
    monkeypatch.setattr(photos, "_sparql", lambda q: [])
    monkeypatch.setattr(photos, "_image_info", lambda files: {})
    with pytest.raises(SystemExit) as exc:
        photos.refresh()
    assert exc.value.code == 1
    assert snap.read_text(encoding="utf-8") == before


def test_enrichment_main_does_not_write_when_shrinking(tmp_path, monkeypatch):
    target = tmp_path / "enrichment.parquet"
    pd.DataFrame({"a": range(10)}).to_parquet(target, index=False)
    before = target.read_bytes()
    monkeypatch.setattr(refresh_enrichment, "ENRICHMENT", target)
    monkeypatch.setattr(refresh_enrichment.kagglehub, "dataset_download", lambda d: str(tmp_path))
    monkeypatch.setattr(refresh_enrichment, "build_snapshot", lambda a, b: pd.DataFrame({"a": range(3)}))
    with pytest.raises(SystemExit) as exc:
        refresh_enrichment.main()
    assert exc.value.code == 1
    assert target.read_bytes() == before


def test_enrichment_main_skips_identical_snapshot(tmp_path, monkeypatch, capsys):
    target = tmp_path / "enrichment.parquet"
    pd.DataFrame({"a": range(10)}).to_parquet(target, index=False)
    mtime = target.stat().st_mtime_ns
    monkeypatch.setattr(refresh_enrichment, "ENRICHMENT", target)
    monkeypatch.setattr(refresh_enrichment.kagglehub, "dataset_download", lambda d: str(tmp_path))
    monkeypatch.setattr(refresh_enrichment, "build_snapshot", lambda a, b: pd.DataFrame({"a": range(10)}))
    refresh_enrichment.main()
    assert target.stat().st_mtime_ns == mtime
    assert "Unchanged" in capsys.readouterr().out
