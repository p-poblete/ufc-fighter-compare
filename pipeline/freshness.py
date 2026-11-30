"""Fail when the published data has stopped advancing (last step of the weekly workflow).

python -m pipeline.freshness
"""

from __future__ import annotations

import json
import sys
from datetime import UTC, date, datetime
from pathlib import Path

from pipeline.paths import WEB_DATA

MAX_AGE_DAYS = 35
META = WEB_DATA / "meta.json"
INVALID = "STALE: meta.json missing or invalid"


def check(meta_path: Path = META, today: date | None = None) -> tuple[int, str]:
    """(exit code, message). `today` defaults to the current UTC date."""
    today = today or datetime.now(UTC).date()
    try:
        raw = json.loads(meta_path.read_text(encoding="utf-8"))["data_through"]
        through = datetime.strptime(raw, "%Y-%m-%d").date()
    except (OSError, ValueError, KeyError, TypeError):
        return 1, INVALID
    age = (today - through).days
    if age > MAX_AGE_DAYS:
        return 1, f"STALE: data through {through.isoformat()}, {age} days old"
    return 0, f"OK: data through {through.isoformat()}, {age} days old"


def main() -> int:
    code, message = check()
    print(message)
    return code


if __name__ == "__main__":
    sys.exit(main())
