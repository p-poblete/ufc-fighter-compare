# UFC Fighter Compare

**Demo:** https://ufc-fighter-compare.pages.dev

Side-by-side comparison of two UFC fighters: profile, record, style radar, win/loss methods, fight history, fight duration and performance against the betting odds. Data refreshed weekly.

Work in progress — see [`docs/spec.md`](docs/spec.md).

## Data pipeline

```bash
python3.12 -m venv .venv
.venv/bin/pip install -r pipeline/requirements.txt
.venv/bin/python -m pipeline.build      # downloads UFC-Almanac, writes data/processed/ and web/public/data/
.venv/bin/pytest                         # metric and contract tests
.venv/bin/python -m pipeline.refresh_enrichment   # optional: refresh the Kaggle snapshot
```

`pipeline.build` refuses to write anything if the contract checks in `pipeline/validate.py` fail.

## Automatic data updates

Two GitHub Actions workflows keep the data current without manual steps. Each one lints, tests, builds the pipeline and the site, and commits only `data/` and `web/public/data/` when something changed. Cloudflare Pages deploys every push to `main`. If lint, tests, validation or the site build fail, nothing is committed.

| Workflow | When | What it refreshes | Commit |
|---|---|---|---|
| `update-data.yml` | Tuesdays 06:00 UTC | UFC-Almanac fights and stats | `Update data YYYY-MM-DD` (date of the latest fight) |
| `refresh-sources.yml` | 1st of each month, 07:00 UTC | Kaggle enrichment snapshot and Wikimedia Commons photos | `Update sources YYYY-MM-DD` (run date) |

- **Run by hand:** in the repository's Actions tab, pick the workflow and use *Run workflow*.
- **Both workflows share one concurrency group,** so they never run at the same time. Before pushing, they rebase onto `main`.
- **Partial responses are rejected:** `pipeline/guard.py` refuses to overwrite the enrichment snapshot or `photos.csv` with fewer than 95 % of their previous rows.
- **Stale data warning:** the weekly run ends with `python -m pipeline.freshness`. It fails when the latest fight is more than 35 days old, which usually means UFC-Almanac stopped updating. GitHub then emails the failure. An unusually long break in the UFC calendar can trigger it too without anything being broken.
- **If a run fails:** open the run log, fix the cause and run the workflow again by hand. The site keeps the last valid data in the meantime.
- **GitHub pauses scheduled workflows after 60 days without repository activity.** If you get that email, re-enable the workflow from the Actions tab.
- **Manual inputs:** championship belts (below) are still maintained by hand.

## Championship belts

`data/raw/champions.csv` (`division, slug, interim, since`) is maintained by hand with the current and interim champions; the build fails if a slug or division is unknown, `interim` is not true/false, or a division has more than one current or interim champion. Former champions are fighters who won a title bout in that division and are not current there (the source does not distinguish interim title fights). Title data is complete up to 2026-03-28; after that date only the title fights marked by jerzyszocik are included, up to 2026-05-16. The build also fails if any `fighters/<slug>.json` exceeds 50 KB.

## Data sources and licenses

- [UFC-Almanac](https://github.com/Sam-Armstrong/UFC-Almanac) (MIT): fights, per-fight stats and career profiles.
- [UFC Data: Stats & Rankings & Betting Odds](https://www.kaggle.com/datasets/jerzyszocik/ufc-fight-forecast-complete-gold-modeling-dataset) by jerzyszocik (CC0 1.0): division, gender, odds, nickname, date of birth.
- [Ultimate UFC Dataset](https://www.kaggle.com/datasets/mdabbert/ultimate-ufc-dataset) by Matt Dabbert (CC BY 4.0): fallback odds.

Code under the [MIT License](LICENSE).
