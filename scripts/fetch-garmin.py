#!/usr/bin/env python3
"""Fetch the last ~13 months of Garmin Connect workouts into data/sports.json.

Runs daily in GitHub Actions (or locally). Credentials, in order of preference:
  GARMIN_TOKENS                  contents of ~/.garminconnect/garmin_tokens.json,
                                 created once on your own computer with scripts/garmin-login.py
  GARMIN_EMAIL + GARMIN_PASSWORD fallback; may hit MFA or rate limits on shared CI machines

Only the date, sport, duration and distance are stored: no GPS, heart rate, titles or places.
On any failure the existing data/sports.json is kept and the script exits 0, so the site still builds.
Uses the unofficial garminconnect library (pip install "garminconnect>=0.3.2").
"""
import datetime as dt
import json
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "sports.json"


def classify(type_key: str) -> str:
    k = (type_key or "").lower()
    if "swim" in k:
        return "swim"
    if "run" in k:
        return "run"
    if any(s in k for s in ("cycl", "bik", "ride")):
        return "bike"
    return "other"


def to_days(activities):
    """Garmin activity dicts -> {"YYYY-MM-DD": [{"t", "min", "km"?}, ...]}."""
    parents = {a.get("parentId") for a in activities if a.get("parentId")}
    days = {}
    for a in activities:
        if a.get("activityId") in parents:  # multisport parent: its legs are listed separately
            continue
        day = str(a.get("startTimeLocal") or a.get("startTimeGMT") or "")[:10]
        minutes = round(float(a.get("duration") or a.get("movingDuration") or 0) / 60)
        if len(day) != 10 or minutes <= 0:
            continue
        t = classify((a.get("activityType") or {}).get("typeKey", ""))
        item = {"t": t, "min": minutes}
        km = round(float(a.get("distance") or 0) / 1000, 1)
        if km > 0 and t != "other":
            item["km"] = km
        days.setdefault(day, []).append(item)
    return dict(sorted(days.items()))


def main() -> int:
    tokens = os.environ.get("GARMIN_TOKENS", "").strip()
    email, password = os.environ.get("GARMIN_EMAIL"), os.environ.get("GARMIN_PASSWORD")
    if not tokens and not (email and password):
        print("garmin: not connected (no GARMIN_TOKENS or GARMIN_EMAIL + GARMIN_PASSWORD), skipping")
        return 0
    try:
        from garminconnect import Garmin
    except ImportError:
        print('garmin: library missing, run: pip install "garminconnect>=0.3.2"')
        return 0
    import logging

    class _OnlyLoadErrors(logging.Filter):  # surface why saved tokens failed, never the tokens themselves
        def filter(self, record):
            return "Failed to cleanly load tokens" in record.getMessage()

    handler = logging.StreamHandler(sys.stdout)
    handler.addFilter(_OnlyLoadErrors())
    lib_log = logging.getLogger("garminconnect")
    lib_log.addHandler(handler)
    lib_log.setLevel(logging.DEBUG)
    try:
        if tokens:
            import re
            # a terminal copy can wrap long tokens and Windows can add a BOM; the JSON is plain ASCII without spaces
            tokens = re.sub(r"[^\x21-\x7e]", "", tokens)
            if not tokens.startswith("{"):  # base64-encoded token JSON
                import base64
                try:
                    decoded = base64.b64decode(tokens + "=" * (-len(tokens) % 4)).decode("utf-8")
                    if decoded.lstrip().startswith("{"):
                        tokens = re.sub(r"[^\x21-\x7e]", "", decoded)
                        print("garmin: GARMIN_TOKENS was base64, decoded it")
                except ValueError:
                    pass
            if "'" in tokens and '"' not in tokens:  # Python dict printed instead of JSON
                tokens = tokens.replace("'", '"')
            if not tokens.startswith("{"):  # pasted without the outer braces
                tokens = "{" + tokens.rstrip().rstrip(",") + "}"
            try:
                keys = sorted(json.loads(tokens))
                print(f"garmin: GARMIN_TOKENS is JSON with keys {keys}")
            except ValueError as err:
                print(f"garmin: GARMIN_TOKENS is not valid JSON (length {len(tokens)}): {err.msg} at char {err.pos}")
                found = {}
                for key in ("di_token", "di_refresh_token", "di_client_id"):
                    m = re.search(rf'"?{key}"?\W*"([^"]+)"', tokens)
                    if m:
                        found[key] = m.group(1)
                print(f"garmin: recovered fields {sorted(found)}")
                shape = re.sub(r"[A-Za-z]", "a", re.sub(r"[0-9]", "9", tokens))  # structure only, no secret letters
                print(f"garmin: token shape head={shape[:40]!r} tail={shape[-60:]!r}")
                found.setdefault("di_client_id", "GARMIN_CONNECT_MOBILE_ANDROID_DI")
                tokens = json.dumps(found)
        api = Garmin(email, password) if (email and password) else Garmin()
        api.login(tokens or str(pathlib.Path("~/.garminconnect").expanduser()))
        end = dt.date.today()
        start = end - dt.timedelta(days=400)
        activities = api.get_activities_by_date(start.isoformat(), end.isoformat()) or []
    except Exception as e:  # network, auth, MFA, API changes on Garmin's side
        print(f"garmin: failed ({type(e).__name__}: {str(e)[:200]}), keeping {OUT.name}")
        return 0
    days = to_days(activities)
    if not days:
        print("garmin: no workouts returned, keeping the old file")
        return 0
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps({"source": "garmin", "generated": dt.date.today().isoformat(), "days": days}, separators=(",", ":")))
    print(f"garmin: {sum(len(v) for v in days.values())} workouts on {len(days)} days")
    return 0


if __name__ == "__main__":
    sys.exit(main())
