#!/usr/bin/env python3
"""Spreadsheet <-> JSON for the site's data.

  python3 tools/sheet.py build    # data/gaming.xlsx  -> data/*.json  (run after editing the sheet)
  python3 tools/sheet.py export   # data/*.json       -> data/gaming.xlsx (rebuild the sheet from JSON)

The site only ever reads data/*.json. The spreadsheet is the hand-edited source.
Needs: pip install openpyxl
"""
import json
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
XLSX = DATA / "gaming.xlsx"

PLATFORMS = ["steam", "gog", "ps5", "ps4", "ps3", "ps2", "ps1", "psp", "xbox", "rpcs3", "pcsx2", "ppsspp", "duckstation", "dolphin"]
STATUSES = ["platinum", "beaten", "completed", "100%", "playing", "unfinished", "played", "dropped"]
PRIORITIES = ["high", "med", "low"]
ACH_SITES = ["steam", "psn", "retroachievements", "gog"]

GAME_COLS = ["order", "id", "title", "platform", "steamAppId", "thumb", "genre", "status", "dateBeaten",
             "playtimeHours", "score", "achSite", "achEarned", "achTotal", "retro", "lastPlayed", "demo",
             "platNo", "platDifficulty", "platFun", "platHours", "review"]
PLAT_KEYS = {"platNo": "no", "platDifficulty": "difficulty", "platFun": "fun", "platHours": "hours"}
BACKLOG_COLS = ["title", "platform", "steamAppId", "thumb", "priority", "progress", "wantsPlatinum", "demo", "notes", "addedDate"]
WRAPPED_SCALARS = ["tagline", "totalHours", "gamesBeaten", "mostPlayed", "topPlatform", "avgScore",
                   "achievementsEarned", "gameOfTheYear"]
WRAPPED_COLS = ["year"] + WRAPPED_SCALARS + ["topGames"] + [f"hours_{p}" for p in PLATFORMS]
HIGHLIGHT_COLS = ["year", "label", "value", "detail", "gif"]
FACT_COLS = ["year", "fact"]
PROFILE_BASE = ["site", "profileUrl"]

HEAD = Font(bold=True, color="FFFFFF")
HEAD_FILL = PatternFill("solid", fgColor="1F7A3A")


# ---------- helpers ----------
def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def dump(name, obj):
    (DATA / name).write_text(json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def clean(v):
    """Normalise a cell value: blanks -> None, dates -> ISO, whole floats -> int."""
    if v is None:
        return None
    if isinstance(v, str):
        v = v.strip()
        return v or None
    if isinstance(v, (datetime, date)):
        return (v.date() if isinstance(v, datetime) else v).isoformat()
    if isinstance(v, float) and v.is_integer():
        return int(v)
    return v


def rows(ws):
    it = ws.iter_rows(values_only=True)
    header = [clean(h) for h in next(it, [])]
    for r in it:
        rec = {h: clean(v) for h, v in zip(header, r) if h}
        if any(v is not None for v in rec.values()):
            yield rec


def compact(d):
    return {k: v for k, v in d.items() if v is not None}


def sheet(wb, title, cols, data, widths=None):
    ws = wb.create_sheet(title)
    ws.append(cols)
    for c in ws[1]:
        c.font, c.fill = HEAD, HEAD_FILL
    ws.freeze_panes = "A2"
    for rec in data:
        ws.append([rec.get(c) for c in cols])
    for i, c in enumerate(cols, 1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = (widths or {}).get(c, max(12, len(c) + 2))
    return ws


def dropdown(ws, cols, col, options):
    letter = ws.cell(1, cols.index(col) + 1).column_letter
    dv = DataValidation(type="list", formula1='"' + ",".join(options) + '"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"{letter}2:{letter}1000")


# ---------- export: JSON -> xlsx ----------
def export():
    wb = Workbook()
    wb.remove(wb.active)

    games = []
    for g in load("games.json"):
        a = g.get("achievements") or {}
        pl = g.get("platinum") or {}
        games.append({**g, "achSite": a.get("site"), "achEarned": a.get("earned"), "achTotal": a.get("total"),
                      **{col: pl.get(k) for col, k in PLAT_KEYS.items()}})
    ws = sheet(wb, "Games", GAME_COLS, games, {"title": 32, "review": 60, "thumb": 24, "genre": 16})
    for col, opts in (("platform", PLATFORMS), ("status", STATUSES), ("achSite", ACH_SITES)):
        dropdown(ws, GAME_COLS, col, opts)

    ws = sheet(wb, "Backlog", BACKLOG_COLS, load("backlog.json"), {"title": 32, "notes": 50})
    dropdown(ws, BACKLOG_COLS, "platform", PLATFORMS)
    dropdown(ws, BACKLOG_COLS, "priority", PRIORITIES)

    wrapped = load("wrapped.json")
    years, hl, facts = [], [], []
    for year in sorted(wrapped, reverse=True):
        w = wrapped[year]
        rec = {"year": int(year), **{k: w.get(k) for k in WRAPPED_SCALARS},
               "topGames": ", ".join(w.get("topGames") or []) or None}
        for p, h in (w.get("platformHours") or {}).items():
            rec[f"hours_{p}"] = h
        years.append(rec)
        hl += [{"year": int(year), **h} for h in w.get("highlights") or []]
        facts += [{"year": int(year), "fact": f} for f in w.get("funFacts") or []]
    sheet(wb, "Wrapped", WRAPPED_COLS, years, {"tagline": 50, "topGames": 40})
    sheet(wb, "Highlights", HIGHLIGHT_COLS, hl, {"label": 28, "value": 20, "detail": 50, "gif": 24})
    sheet(wb, "FunFacts", FACT_COLS, facts, {"fact": 80})

    profiles = load("profiles.json")
    extra = sorted({k for p in profiles.values() for k in p} - {"profileUrl"})
    sheet(wb, "Profiles", PROFILE_BASE + extra,
          [{"site": s, **p} for s, p in profiles.items()], {"profileUrl": 45})

    site = load("site.json")
    sheet(wb, "Site", ["key", "value"], [{"key": k, "value": v} for k, v in site.items()], {"value": 30})

    wb.save(XLSX)
    print(f"wrote {XLSX.relative_to(ROOT)}")


# ---------- build: xlsx -> JSON ----------
def build():
    wb = load_workbook(XLSX, data_only=True)
    errors = []

    games, seen = [], set()
    for i, r in enumerate(rows(wb["Games"]), 2):
        gid = r.get("id") or slug(r.get("title") or "")
        if not r.get("title"):
            errors.append(f"Games row {i}: missing title")
        if gid in seen:
            errors.append(f"Games row {i}: duplicate id '{gid}'")
        seen.add(gid)
        if r.get("platform") not in PLATFORMS:
            errors.append(f"Games row {i}: unknown platform '{r.get('platform')}'")
        if r.get("status") not in STATUSES:
            errors.append(f"Games row {i}: unknown status '{r.get('status')}'")
        ach = None
        if r.get("achSite") and r.get("achTotal") is not None:
            ach = {"site": r["achSite"], "earned": r.get("achEarned") or 0, "total": r["achTotal"]}
        g = compact({k: r.get(k) for k in GAME_COLS[:13] + ["retro", "lastPlayed", "demo"] if not k.startswith("ach")})
        g["id"] = gid
        g["dateBeaten"] = r.get("dateBeaten")
        g["achievements"] = ach
        pl = compact({k: r.get(col) for col, k in PLAT_KEYS.items()})
        if pl:
            g["platinum"] = pl
        if r.get("review"):
            g["review"] = str(r["review"]).replace("\r\n", "\n")
        games.append({k: g[k] for k in [c for c in GAME_COLS if c in g] + ["achievements", "platinum", "review"] if k in g})

    backlog = []
    for i, r in enumerate(rows(wb["Backlog"]), 2):
        if r.get("platform") and r["platform"] not in PLATFORMS:
            errors.append(f"Backlog row {i}: unknown platform '{r['platform']}'")
        if r.get("priority") not in PRIORITIES:
            errors.append(f"Backlog row {i}: priority must be high/med/low")
        backlog.append(compact({k: r.get(k) for k in BACKLOG_COLS}))

    wrapped = {}
    for r in rows(wb["Wrapped"]):
        w = compact({k: r.get(k) for k in WRAPPED_SCALARS})
        ph = {p: r[f"hours_{p}"] for p in PLATFORMS if r.get(f"hours_{p}") is not None}
        if ph:
            w["platformHours"] = ph
        if r.get("topGames"):
            w["topGames"] = [s.strip() for s in str(r["topGames"]).split(",") if s.strip()]
        wrapped[str(r["year"])] = w
    for r in rows(wb["Highlights"]):
        wrapped.setdefault(str(r.pop("year")), {}).setdefault("highlights", []).append(compact(r))
    for r in rows(wb["FunFacts"]):
        wrapped.setdefault(str(r["year"]), {}).setdefault("funFacts", []).append(r["fact"])
    for y, w in wrapped.items():
        if w.get("gameOfTheYear") and w["gameOfTheYear"] not in seen:
            errors.append(f"Wrapped {y}: gameOfTheYear '{w['gameOfTheYear']}' is not a game id")
        for gid in w.get("topGames", []):
            if gid not in seen:
                errors.append(f"Wrapped {y}: topGames '{gid}' is not a game id")

    profiles = {}
    for r in rows(wb["Profiles"]):
        site_id = r.pop("site")
        profiles[site_id] = compact(r)

    site = {r["key"]: r.get("value") for r in rows(wb["Site"])}
    if isinstance(site.get("sampleData"), str):
        site["sampleData"] = site["sampleData"].lower() == "true"
    site["updated"] = date.today().isoformat()

    if errors:
        print("Not written. Fix these in the sheet first:\n  " + "\n  ".join(errors))
        sys.exit(1)

    dump("games.json", games)
    dump("backlog.json", backlog)
    dump("wrapped.json", dict(sorted(wrapped.items(), reverse=True)))
    dump("profiles.json", profiles)
    dump("site.json", site)
    print(f"wrote data/*.json: {len(games)} games, {len(backlog)} backlog, {len(wrapped)} wrapped years")


def slug(s):
    import re
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


if __name__ == "__main__":
    {"build": build, "export": export}.get(sys.argv[1] if len(sys.argv) > 1 else "", lambda: sys.exit(__doc__))()
