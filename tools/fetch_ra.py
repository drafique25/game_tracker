#!/usr/bin/env python3
"""Pull RetroAchievements stats into data/retroachievements.json.

  set RA_API_KEY=your-web-api-key      (Windows)   |  export RA_API_KEY=...   (mac/linux)
  python tools/fetch_ra.py [username]

Get the key at retroachievements.org -> Settings -> Keys (Web API Key).
The key is only read from the environment and is never written to any file.
"""
import json, os, sys, time, urllib.parse, urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

USER = sys.argv[1] if len(sys.argv) > 1 else "XxYoDude123"
KEY = os.environ.get("RA_API_KEY") or sys.exit("Set RA_API_KEY first (see the top of this file).")
API = "https://retroachievements.org/API/"
MEDIA = "https://media.retroachievements.org"
OUT = Path(__file__).resolve().parent.parent / "data" / "retroachievements.json"


def call(endpoint, **params):
    q = urllib.parse.urlencode({"y": KEY, **params})
    req = urllib.request.Request(f"{API}{endpoint}?{q}", headers={"User-Agent": "game-log-site/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


profile = call("API_GetUserProfile.php", u=USER)
summary = call("API_GetUserSummary.php", u=USER, g=0, a=0)

games, offset = [], 0
while True:
    page = call("API_GetUserCompletionProgress.php", u=USER, c=500, o=offset)
    games += page.get("Results", [])
    offset += 500
    if offset >= page.get("Total", 0):
        break

# achievements earned this year, by month (points + count)
year = datetime.now().year
start = int(datetime(year, 1, 1, tzinfo=timezone.utc).timestamp())
earned = call("API_GetAchievementsEarnedBetween.php", u=USER, f=start, t=int(time.time()))
months = defaultdict(lambda: {"points": 0, "count": 0})
for a in earned:
    m = a["Date"][:7]
    months[m]["points"] += a.get("Points", 0)
    months[m]["count"] += 1
biggest = sorted(earned, key=lambda a: a.get("Points", 0), reverse=True)[:5]

data = {
    "user": USER,
    "profileUrl": f"https://retroachievements.org/user/{USER}",
    "updated": datetime.now().date().isoformat(),
    "points": profile.get("TotalPoints"),
    "softcorePoints": profile.get("TotalSoftcorePoints"),
    "truePoints": profile.get("TotalTruePoints"),
    "rank": summary.get("Rank"),
    "memberSince": (profile.get("MemberSince") or "")[:10],
    "userPic": MEDIA + profile["UserPic"] if profile.get("UserPic") else None,
    "games": [{
        "title": g["Title"], "console": g["ConsoleName"],
        "earned": g.get("NumAwardedHardcore") or g.get("NumAwarded", 0), "total": g.get("MaxPossible", 0),
        "award": g.get("HighestAwardKind"), "icon": MEDIA + g["ImageIcon"] if g.get("ImageIcon") else None,
        "last": (g.get("MostRecentAwardedDate") or "")[:10],
    } for g in games],
    "year": year,
    "months": [{"month": m, **v} for m, v in sorted(months.items())],
    "biggestThisYear": [{"name": a["Title"], "game": a["GameTitle"], "points": a.get("Points"), "date": a["Date"][:10]} for a in biggest],
}
OUT.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"wrote {OUT.name}: {len(data['games'])} games, {data['points']} points, {len(earned)} achievements in {year}")
