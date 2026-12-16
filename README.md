# GAME LOG

Personal gaming tracker: Wrapped recaps, per-platform pages, achievements, backlog, reviews and stats.
Static HTML/CSS/vanilla JS on GitHub Pages. No build step.

## Run locally

```bash
python -m http.server
```
Then open http://localhost:8000 (`file://` won't work because of `fetch`).

## Deploy

Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)`. Served at `https://<username>.github.io/gaming/`.
All paths are relative, so the `/gaming/` subpath just works. `.nojekyll` skips the Jekyll build.

## Data (`/data`)

**Edit `data/gaming.xlsx`, then run `python tools/sheet.py build`** (needs `pip install openpyxl`).
That validates the sheet (platforms, statuses, priorities, game ids in Wrapped) and rewrites the JSON below; nothing is written if a check fails.
The site only reads the JSON. `python tools/sheet.py export` rebuilds the sheet from the JSON if they drift (e.g. after a GitHub Action updates JSON).

Sheets: **Games** (achievements as `achSite`/`achEarned`/`achTotal`; blank `id` = slug of title), **Backlog**, **Wrapped** (one row per year, `topGames` comma-separated ids, `hours_<platform>` columns = platformHours), **Highlights**, **FunFacts**, **Profiles**, **Site**.


| File | What |
|---|---|
| `site.json` | `sampleData` (shows the yellow banner, so set it to `false` once data is real), `ownerName`, `siteTitle`, `updated` |
| `games.json` | Every game played. See schema in `CLAUDE.md`. `status`: `platinum · beaten · completed · 100%` (count as finished) and `playing · unfinished · played · dropped`. `order` = Game # from the play tracker (orders undated finishes). |
| `backlog.json` | Unplayed games with `priority: high · med · low` |
| `wrapped.json` | Per-year recap, keyed by year |
| `profiles.json` | Per achievement site: `profileUrl` + any extra stats (each non-URL key becomes a chip) |

### Wrapped overrides
Anything not set is computed from games **beaten that year**. Optional manual keys per year:
`totalHours`, `gamesBeaten`, `mostPlayed` (game id or free text), `topPlatform` (platform id), `avgScore`,
`achievementsEarned`, `platformHours` (`{ "steam": 412, ... }`, e.g. from Steam Replay / PS Wrap-Up), `topGames` (ids),
`gameOfTheYear` (id), `tagline`, `highlights` (`[{ label, value, detail?, gif? }]`), `funFacts` (strings).
If `platformHours` is set and `totalHours` isn't, total = sum of platform hours.

### Thumbnails
`thumb` (path under `assets/thumbs/` or URL) → `steamAppId` (Steam CDN header image, works for any platform) →
generated pixel-art placeholder seeded by title (also used if an image fails to load).

## Code

- `js/config.js`: platforms (label, accent color, achievement site), achievement sites, nav
- `js/app.js`: data loading, hash router, all page views
- `js/cards.js`: flip cards
- `js/util.js`: formatting, hearts, progress bars, tags, thumbnails, sorting
- `js/pixelthumb.js`: placeholder art generator

Routes: `#/`, `#/wrapped/<year>`, `#/platforms[/<id>]`, `#/achievements`, `#/backlog[?priority=]`,
`#/reviews[/<id>][?sort=score]`, `#/stats[?year=&platform=&order=desc]`.

## Real data (Dec 2026)

- `games.json` comes from the play tracker CSV (Game #, console, score, hours, completed, date, platinum) plus the 2026 emulator/PS5/GOG hours file.
  Console mapping: PC → steam, PS2/PSP/PS3 Emulation (PC) → pcsx2/ppsspp/rpcs3, original hardware → ps1/ps2/ps3/ps4/ps5/psp/xbox.
  `yes` → beaten (platinum if platinumed or PSN shows a platinum), `no` → unfinished, `NA` → played (beaten if it has a date).
- PSN per-game trophy progress, icons, and `trophies.json` (trophy case, rarity spread, rarest trophies, milestones) were read from PSNProfiles on 2026-12-16.
- Thumbnails: the `thumb` URL wins (Steam store header art, PSN icons, or Wikipedia box art for older console games), then Steam art from `steamAppId`, then the pixel placeholder. Newer Steam games need the exact header URL from the store, because their art lives under a hashed folder.
- The Stats page has an ANALYSIS panel (score tiers, beaten per year, platforms, series) computed live from whatever the filters select.

## RetroAchievements (repeatable)

RA's site blocks automated browsers, so its stats come from the official Web API:

```bash
set RA_API_KEY=...          # Windows (export RA_API_KEY=... on mac/linux); key from retroachievements.org > Settings > Keys
python tools/fetch_ra.py    # writes data/retroachievements.json
```
The Achievements page shows the RA panel whenever that file exists. Keep the key out of the repo (it's only read from the environment).
Later this can run in a scheduled GitHub Action with the key stored as a repo Secret.

## Steam achievements (repeatable)

Same idea, with Steam's Web API. Your Steam profile and its "Game details" setting must be public.

```bash
set STEAM_API_KEY=...          # Windows; key from https://steamcommunity.com/dev/apikey (domain can be localhost)
python tools/fetch_steam.py    # writes data/steam_achievements.json
```
It checks every Steam game you've played, so it takes a minute or two. The site attaches the counts to matching games
(by `steamAppId`) in the Steam section and lists any other Steam games with achievements there too, plus a by-month chart.
