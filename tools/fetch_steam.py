#!/usr/bin/env python3
"""Pull Steam achievement progress into data/steam_achievements.json.

  set STEAM_API_KEY=your-web-api-key      (Windows)   |  export STEAM_API_KEY=...   (mac/linux)
  python tools/fetch_steam.py [steamid64]

Get the key at https://steamcommunity.com/dev/apikey (any domain name works, e.g. localhost).
The key is only read from the environment and is never written to any file.
Your Steam profile AND "Game details" must be public, or Steam hides achievements.
"""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request
from collections import Counter
from datetime import datetime
from pathlib import Path

STEAMID = sys.argv[1] if len(sys.argv) > 1 else "76561199174149166"
KEY = os.environ.get("STEAM_API_KEY") or sys.exit("Set STEAM_API_KEY first (see the top of this file).")
API = "https://api.steampowered.com"
DATA = Path(__file__).resolve().parent.parent / "data"
OUT = DATA / "steam_achievements.json"


def get(url, **params):
    req = urllib.request.Request(f"{url}?{urllib.parse.urlencode(params)}", headers={"User-Agent": "game-log-site/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


owned = get(f"{API}/IPlayerService/GetOwnedGames/v1/", key=KEY, steamid=STEAMID,
            include_appinfo=1, include_played_free_games=1).get("response", {}).get("games", [])
if not owned:
    sys.exit("Steam returned no games. Make your profile and 'Game details' public, then retry.")

# thumbnails we already have (games.json / backlog.json) so we only ask the store for new ones
known = {}
for f in ("games.json", "backlog.json"):
    for g in json.loads((DATA / f).read_text(encoding="utf-8")):
        if g.get("steamAppId") and g.get("thumb"):
            known[g["steamAppId"]] = g["thumb"]

year = datetime.now().year
games, months = [], Counter()
played = [g for g in owned if g.get("playtime_forever", 0) > 0]
print(f"{len(owned)} owned, checking achievements for {len(played)} played games...")
for g in played:
    appid = g["appid"]
    try:
        ps = get(f"{API}/ISteamUserStats/GetPlayerAchievements/v1/", key=KEY, steamid=STEAMID, appid=appid)["playerstats"]
    except urllib.error.HTTPError:
        continue  # game has no achievements
    ach = ps.get("achievements") or []
    if not ach:
        continue
    got = [a for a in ach if a.get("achieved")]
    for a in got:
        t = datetime.fromtimestamp(a.get("unlocktime", 0))
        if t.year == year:
            months[t.strftime("%Y-%m")] += 1
    thumb = known.get(appid)
    if not thumb:
        try:
            d = get("https://store.steampowered.com/api/appdetails", appids=appid)[str(appid)]
            thumb = d.get("data", {}).get("header_image", "").split("?")[0] or None
        except Exception:
            thumb = None
        time.sleep(0.4)
    games.append({
        "appid": appid,
        "title": g.get("name") or ps.get("gameName"),
        "earned": len(got),
        "total": len(ach),
        "hours": round(g.get("playtime_forever", 0) / 60, 1),
        "lastPlayed": datetime.fromtimestamp(g["rtime_last_played"]).date().isoformat() if g.get("rtime_last_played") else None,
        "thumb": thumb,
    })
    time.sleep(0.2)

games.sort(key=lambda x: x["earned"] / x["total"], reverse=True)
data = {
    "steamid": STEAMID,
    "updated": datetime.now().date().isoformat(),
    "year": year,
    "earnedThisYear": sum(months.values()),
    "months": [{"month": m, "count": n} for m, n in sorted(months.items())],
    "games": games,
}
OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {OUT.name}: {len(games)} games with achievements, "
      f"{sum(g['earned'] for g in games)} unlocked, {data['earnedThisYear']} in {year}")
