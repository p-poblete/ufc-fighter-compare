"""Shared guard for the source refreshes: never overwrite a snapshot with a much smaller one."""

from __future__ import annotations

MIN_KEEP = 0.95


def ensure_enough_rows(name: str, new: int, previous: int | None) -> None:
    """Print an error and exit with 1 when `new` is below MIN_KEEP of `previous` rows."""
    if previous and new < MIN_KEEP * previous:
        print(f"ERROR: {name}: {new} rows < 95% of {previous}")
        raise SystemExit(1)
