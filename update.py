#!/usr/bin/env python3
"""Tucson Local updater.

Runs on a schedule in GitHub Actions. Reads site.json, pulls local news, the
federal/state feeds, Senate stock trades, the National Weather Service forecast
and alerts, OpenStreetMap places and approved neighbor submissions, then writes
the JSON files in data/ that index.html reads. Builds a daily newsletter issue
and, if a Buttondown API key is set, sends it once per day after 6 AM Arizona time.

Every source is optional: if one fails, its old data is kept and the failure is
recorded in data/status.json.
"""
import datetime as dt
import email.utils
import html
import json
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urljoin

import requests

HERE = Path(__file__).resolve().parent
ROOT = HERE if (HERE / "site.json").exists() else HERE.parent  # works in the repo root or in scripts/
DATA = ROOT / "data"
SITE = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))
AZ = dt.timezone(dt.timedelta(hours=-7))  # Arizona does not use daylight saving time
NOW = dt.datetime.now(dt.timezone.utc)
TODAY = NOW.astimezone(AZ).date().isoformat()
contact = SITE.get("contact_email") or "no-contact-set"
UA = f"TucsonLocal/1.0 (community news site; {contact})"
S = requests.Session()
S.headers.update({"User-Agent": UA, "Accept": "*/*"})
STATUS = {"updated": None, "sources": {}}


# ---------------------------------------------------------------- helpers
def load(name, default):
    p = DATA / f"{name}.json"
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        pass
    # First run: start from the data built into index.html so curated events aren't lost.
    try:
        page = (ROOT / "index.html").read_text(encoding="utf-8")
        m = re.search(r'<script type="application/json" id="seed">(.*?)</script>', page, re.S)
        seed = json.loads(m.group(1).replace("<\\/", "</"))
        if seed.get(name) is not None:
            return seed[name]
    except Exception:
        pass
    return default


def seed(name):
    """Items built into index.html (curated events and places)."""
    try:
        page = (ROOT / "index.html").read_text(encoding="utf-8")
        m = re.search(r'<script type="application/json" id="seed">(.*?)</script>', page, re.S)
        return json.loads(m.group(1).replace("<\\/", "</")).get(name) or []
    except Exception:
        return []


def with_seed(name, items):
    """Add any curated item from index.html that the saved data is missing."""
    have = {x.get("id") for x in items}
    return items + [x for x in seed(name) if x.get("id") not in have]


def save(name, obj):
    DATA.mkdir(exist_ok=True)
    (DATA / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def get(url, **kw):
    r = S.get(url, timeout=30, **kw)
    r.raise_for_status()
    return r


def clean(text, limit=260):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text


def iso(value):
    """Parse RSS/Atom/ISO dates to ISO-8601 UTC, or None."""
    if not value:
        return None
    value = value.strip()
    try:
        d = email.utils.parsedate_to_datetime(value)
    except Exception:
        try:
            d = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        except Exception:
            return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=dt.timezone.utc)
    return d.astimezone(dt.timezone.utc).isoformat()


def date_from_url(url):
    m = re.search(r"/(20\d{2})/(\d{2})(?:/(\d{2}))?/", url)
    if not m:
        return None
    return f"{m.group(1)}-{m.group(2)}-{m.group(3) or '01'}T12:00:00+00:00"


def record(name, ok, count, note=""):
    STATUS["sources"][name] = {"ok": ok, "count": count, "note": note[:200]}


def parse_feed(xml_text):
    """Return items from RSS 2.0 or Atom."""
    xml_text = re.sub(r"^[^<]+", "", xml_text)
    root = ET.fromstring(xml_text.encode("utf-8") if isinstance(xml_text, str) else xml_text)
    items = []
    for it in root.iter():
        tag = it.tag.split("}")[-1]
        if tag not in ("item", "entry"):
            continue
        f = {c.tag.split("}")[-1]: c for c in it}
        title = clean(f["title"].text if "title" in f else "", 200)
        link = ""
        if "link" in f:
            link = (f["link"].text or "").strip() or f["link"].get("href", "")
        desc = ""
        for k in ("description", "summary", "content"):
            if k in f and f[k].text:
                desc = f[k].text
                break
        pub = None
        for k in ("pubDate", "published", "updated", "date"):
            if k in f and f[k].text:
                pub = iso(f[k].text)
                break
        if title and link:
            items.append({"title": title, "url": link.strip(), "summary": clean(desc), "published": pub})
    return items


def scrape(url, pattern, base=None, exclude=None, opts=None):
    """Pull article links that match a URL pattern from a listing page.
    opts (from site.json): min_title, include (regex the title must match),
    prefix (text put before each title), mode "headings" for pages that list
    notices as headings with no links of their own (like Sun Tran alerts)."""
    opts = opts or {}
    page = get(url).text
    if opts.get("mode") == "headings":
        items = []
        for m in re.finditer(r"<h[2-4][^>]*>(.*?)</h[2-4]>(.*?)(?=<h[1-4]|$)", page, re.S | re.I):
            title = clean(m.group(1), 160)
            if opts.get("include") and not re.search(opts["include"], title, re.I):
                continue
            slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60]
            items.append({"title": (opts.get("prefix") or "") + title, "url": f"{url}#{slug}",
                          "summary": clean(m.group(2), 220), "published": None})
        return items[:15]
    seen, items = set(), []
    for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', page, re.S | re.I):
        href, inner = m.group(1), m.group(2)
        if not re.search(pattern, href):
            continue
        full = urljoin(base or url, href)
        if exclude and re.search(exclude, full):
            continue
        title = clean(inner, 200)
        if len(title) < opts.get("min_title", 12) or full in seen:
            continue
        if opts.get("include") and not re.search(opts["include"], title, re.I):
            continue
        seen.add(full)
        items.append({"title": (opts.get("prefix") or "") + title, "url": full, "summary": "", "published": date_from_url(full)})
    return items


def keep_first_seen(new_items, old_items):
    """Undated items get the date we first saw them so the newest stay on top."""
    first = {o["url"]: o.get("published") for o in old_items}
    stamp = NOW.isoformat()
    for it in new_items:
        if not it.get("published"):
            it["published"] = first.get(it["url"]) or stamp
    return new_items


def meta_description(url):
    page = get(url).text[:200000]
    for pat in (r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\']([^"\']+)',
                r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)',
                r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\'](?:og:)?description'):
        m = re.search(pat, page, re.I)
        if m:
            return clean(m.group(1), 220)
    m = re.search(r"<p[^>]*>(.{80,}?)</p>", page, re.S)
    return clean(m.group(1), 220) if m else ""


def add_insights(items, old_items, limit=8):
    """Give every item a short summary: keep the feed's own, reuse one we saved before,
    or read the article's description (a few new ones per source each run)."""
    saved = {o["url"]: o.get("summary") for o in old_items if o.get("summary")}
    fetched = 0
    for it in items:
        if it.get("summary"):
            continue
        if saved.get(it["url"]):
            it["summary"] = saved[it["url"]]
        elif fetched < limit and "news.google.com" not in it["url"]:
            fetched += 1
            try:
                it["summary"] = meta_description(it["url"])
            except Exception:
                pass
    return items


def newest(items, n):
    return sorted(items, key=lambda x: x.get("published") or "", reverse=True)[:n]


# ---------------------------------------------------------------- local news
def update_news():
    old = load("news", [])
    out = []
    for src in SITE.get("news_sources", []):
        try:
            if src["type"] == "rss":
                items = parse_feed(get(src["url"]).text)[:12]
            else:
                items = scrape(src["url"], src["pattern"])[:12]
            items = add_insights(items, old)
            for it in items:
                it["source"] = src["name"]
                it["id"] = re.sub(r"\W+", "-", it["url"])[-80:]
            out += items
            record("News: " + src["name"], True, len(items))
        except Exception as e:
            out += [o for o in old if o.get("source") == src["name"]]
            record("News: " + src["name"], False, 0, str(e))
    out = keep_first_seen(out, old)
    save("news", newest(out, 60))


# ---------------------------------------------------------------- federal / state feeds
def update_feeds():
    old = load("feeds", {"items": []})
    old_items = old.get("items", [])
    items = []
    sources = []
    for f in SITE.get("feeds", []):
        if f["type"] == "efd":
            continue
        sources.append({"id": f["id"], "name": f["name"], "group": f["group"], "home": f["home"]})
        got, err = [], ""
        for u in f.get("urls", []):
            try:
                got += parse_feed(get(u).text) if f["type"] == "rss" else scrape(u, f.get("pattern", ""), f.get("base"), f.get("exclude"), f)
            except Exception as e:
                err = str(e)
        for u in f.get("rss", []):  # optional feed tried alongside a scraped page
            try:
                got += parse_feed(get(u).text)
            except Exception:
                pass
        if f.get("scrape_url"):
            try:
                got += scrape(f["scrape_url"], f["pattern"], f.get("base"), f.get("exclude"), f)
            except Exception as e:
                err = err or str(e)
        if f.get("strip"):
            for it in got:
                if it["title"].endswith(f["strip"]):
                    it["title"] = it["title"][: -len(f["strip"])].strip()
                if it.get("summary", "").startswith(it["title"][:40]):
                    it["summary"] = ""  # Google News repeats the headline as its description
        uniq = {}
        for it in got:
            uniq.setdefault(it["url"].rstrip("/"), it)
        got = list(uniq.values())
        if got:
            got = newest(keep_first_seen(got, old_items), 10)
            got = add_insights(got, old_items, limit=5)
            for it in got:
                it["source"] = f["id"]
            items += got
            record("Feed: " + f["name"], True, len(got))
        else:
            items += [o for o in old_items if o.get("source") == f["id"]]
            record("Feed: " + f["name"], False, 0, err or "no items found")
    save("feeds", {"sources": sources, "items": items})


# ---------------------------------------------------------------- Senate stock trades
def efd_trades():
    """Periodic Transaction Reports from the official Senate eFD search."""
    base = "https://efdsearch.senate.gov"
    home = get(base + "/search/home/").text
    tok = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', home).group(1)
    S.post(base + "/search/home/", data={"prohibition_agreement": "1", "csrfmiddlewaretoken": tok},
           headers={"Referer": base + "/search/home/"}, timeout=30).raise_for_status()
    csrf = S.cookies.get("csrftoken") or tok
    start = (NOW - dt.timedelta(days=60)).strftime("%m/%d/%Y 00:00:00")
    r = S.post(base + "/search/report/data/", timeout=30, headers={"Referer": base + "/search/", "X-CSRFToken": csrf}, data={
        "start": "0", "length": "40", "report_types": "[11]", "filer_types": "[]",
        "submitted_start_date": start, "submitted_end_date": "", "candidate_state": "",
        "senator_state": "", "office_id": "", "first_name": "", "last_name": "",
        "csrfmiddlewaretoken": csrf})
    r.raise_for_status()
    trades = []
    for row in r.json().get("data", [])[:25]:
        first, last = clean(row[0]), clean(row[1])
        m = re.search(r'href="([^"]+)"', row[3])
        link = urljoin(base, m.group(1)) if m else base + "/search/"
        filed = row[4]
        name = f"{first} {last}".strip()
        if "/ptr/" not in link:  # scanned paper filing: link only
            trades.append({"senator": name, "ticker": "", "asset": "Paper filing (open the report)", "type": "", "amount": "",
                           "date": "", "disclosed": filed, "url": link, "source": "Senate eFD"})
            continue
        try:
            page = get(link, headers={"Referer": base + "/search/"}).text
        except Exception:
            continue
        for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", page, re.S):
            cells = [clean(c, 120) for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)]
            if len(cells) >= 8 and re.match(r"\d{2}/\d{2}/\d{4}", cells[1]):
                trades.append({"senator": name, "date": cells[1], "owner": cells[2], "ticker": "" if cells[3] == "--" else cells[3],
                               "asset": cells[4], "type": cells[6], "amount": cells[7], "disclosed": filed,
                               "url": link, "source": "Senate eFD"})
    return trades


def bargo_trades():
    """Fallback: free Bargo API (attribution required, last 3 months only)."""
    r = get("https://www.bargo.ai/free-apis/congress/v1/trades", params={"chamber": "senate", "limit": 40})
    out = []
    for t in r.json().get("trades", []):
        out.append({"senator": t.get("member", ""), "state": t.get("state", ""), "ticker": t.get("ticker", ""),
                    "asset": t.get("asset", ""), "type": t.get("type", ""), "amount": t.get("amount_range", ""),
                    "date": t.get("transaction_date", ""), "disclosed": t.get("disclosure_date", ""),
                    "url": "https://efdsearch.senate.gov/search/", "source": "Bargo"})
    return out


def update_trades():
    for name, fn in (("Senate eFD", efd_trades), ("Bargo (fallback)", bargo_trades)):
        try:
            t = fn()
            if t:
                save("trades", t[:60])
                record("Trades: " + name, True, len(t))
                return
            record("Trades: " + name, False, 0, "no trades returned")
        except Exception as e:
            record("Trades: " + name, False, 0, str(e))


# ---------------------------------------------------------------- weather
def update_weather():
    lat, lon = SITE["lat"], SITE["lon"]
    try:
        pts = get(f"https://api.weather.gov/points/{lat},{lon}", headers={"Accept": "application/geo+json"}).json()
        fc = get(pts["properties"]["forecast"], headers={"Accept": "application/geo+json"}).json()
        periods = [{"name": p["name"], "temp": p["temperature"], "short": p["shortForecast"], "detail": p["detailedForecast"]}
                   for p in fc["properties"]["periods"][:6]]
        save("weather", {"periods": periods, "updated": NOW.isoformat()})
        record("NWS forecast", True, len(periods))
    except Exception as e:
        record("NWS forecast", False, 0, str(e))
    try:
        al = get(f"https://api.weather.gov/alerts/active?point={lat},{lon}", headers={"Accept": "application/geo+json"}).json()
        alerts = [{"title": a["properties"]["headline"] or a["properties"]["event"],
                   "url": "https://forecast.weather.gov/MapClick.php?lat=%s&lon=%s" % (lat, lon),
                   "source": "National Weather Service", "severity": a["properties"].get("severity", "")}
                  for a in al.get("features", [])]
        save("alerts", alerts)
        record("NWS alerts", True, len(alerts))
    except Exception as e:
        record("NWS alerts", False, 0, str(e))


# ---------------------------------------------------------------- events
def ics_events(url):
    text = get(url).text.replace("\r\n ", "").replace("\n ", "")
    out = []
    for block in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", text, re.S):
        def f(k):
            m = re.search(rf"^{k}[^:\n]*:(.*)$", block, re.M)
            return m.group(1).strip() if m else ""
        start = f("DTSTART")
        if len(start) < 8:
            continue
        d = f"{start[:4]}-{start[4:6]}-{start[6:8]}"
        time = ""
        if "T" in start and len(start) >= 13:
            h, mi = int(start[9:11]), int(start[11:13])
            time = dt.time(h, mi).strftime("%-I:%M %p")
        out.append({"id": "ics-" + re.sub(r"\W+", "", f("UID"))[-40:], "title": clean(f("SUMMARY").replace("\\,", ","), 140),
                    "date": d, "end_date": None, "time": time, "location": clean(f("LOCATION").replace("\\,", ","), 120),
                    "url": f("URL") or url, "source": "Calendar feed", "category": "Community", "description": ""})
    return out


def github_submissions(kind):
    repo = os.environ.get("GITHUB_REPOSITORY") or SITE.get("github_repo")
    token = os.environ.get("GITHUB_TOKEN")
    if not repo or not token:
        return []
    r = get(f"https://api.github.com/repos/{repo}/issues", params={"labels": f"approved,{kind}", "state": "all", "per_page": 100},
            headers={"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"})
    out = []
    for issue in r.json():
        body = issue.get("body") or ""
        fields = {}
        for m in re.finditer(r"### (.+?)\n\n(.*?)(?=\n### |\Z)", body, re.S):
            v = m.group(2).strip()
            fields[m.group(1).strip().lower()] = "" if v == "_No response_" else v
        fields["_id"] = f"gh-{issue['number']}"
        out.append(fields)
    return out


def update_events():
    old = with_seed("events", load("events", []))
    keep = [e for e in old if (e.get("end_date") or e["date"]) >= TODAY and e.get("source") not in ("Calendar feed", "Neighbor")]
    for url in SITE.get("event_ics", []):
        try:
            ev = ics_events(url)
            keep += ev
            record("Events: " + url[:40], True, len(ev))
        except Exception as e:
            record("Events: " + url[:40], False, 0, str(e))
    try:
        subs = github_submissions("event")
        for s in subs:
            if re.match(r"\d{4}-\d{2}-\d{2}$", s.get("date", "")):
                keep.append({"id": s["_id"], "title": s.get("event name", "Community event"), "date": s["date"],
                             "end_date": s.get("end date") or None, "time": s.get("time", ""), "location": s.get("location", ""),
                             "url": s.get("link") or "#", "source": "Neighbor", "category": s.get("category") or "Community",
                             "description": clean(s.get("description", ""))})
        record("Events: submissions", True, len(subs))
    except Exception as e:
        record("Events: submissions", False, 0, str(e))
    uniq = {}
    for e in keep:
        if (e.get("end_date") or e["date"]) >= TODAY:
            uniq[e["id"]] = e
    save("events", sorted(uniq.values(), key=lambda e: (e["date"], e.get("time", ""))))


# ---------------------------------------------------------------- places
OSM = {
    "restaurants": '["amenity"~"restaurant|cafe|bar"]', "parks": '["leisure"="park"]', "entertainment": '["amenity"~"theatre|cinema|arts_centre"]',
    "shopping": '["shop"~"supermarket|mall|department_store"]', "health": '["amenity"~"hospital|clinic|pharmacy"]',
    "schools": '["amenity"~"school|college|university"]', "museums": '["tourism"="museum"]', "gyms": '["leisure"~"fitness_centre|sports_centre"]',
    "lodging": '["tourism"~"hotel|motel"]',
}


def update_places():
    old = with_seed("places", load("places", []))
    curated = [p for p in old if p.get("source") in ("Curated", "Neighbor")]
    s, w, n, e = SITE["bbox"]
    found = []
    try:
        for cat, flt in OSM.items():
            q = f'[out:json][timeout:60];(node{flt}["name"]({s},{w},{n},{e});way{flt}["name"]({s},{w},{n},{e}););out center 60;'
            r = S.post("https://overpass-api.de/api/interpreter", data={"data": q}, timeout=90)
            r.raise_for_status()
            for el in r.json().get("elements", [])[:60]:
                t = el.get("tags", {})
                addr = " ".join(x for x in [t.get("addr:housenumber", ""), t.get("addr:street", "")] if x)
                found.append({"id": f"osm-{el['type']}-{el['id']}", "name": t["name"], "category": cat, "address": addr,
                              "phone": t.get("phone", ""), "website": t.get("website", ""), "hours": t.get("opening_hours", ""),
                              "description": "", "lat": el.get("lat") or el.get("center", {}).get("lat"),
                              "lon": el.get("lon") or el.get("center", {}).get("lon"), "source": "OpenStreetMap"})
        record("OpenStreetMap places", True, len(found))
    except Exception as ex:
        found = [p for p in old if p.get("source") == "OpenStreetMap"]
        record("OpenStreetMap places", False, len(found), str(ex))
    try:
        for sub in github_submissions("listing"):
            curated.append({"id": sub["_id"], "name": sub.get("business or place name", "Place"), "category": sub.get("category", "services").lower(),
                            "address": sub.get("address", ""), "phone": sub.get("phone", ""), "website": sub.get("website", ""),
                            "hours": sub.get("hours", ""), "description": clean(sub.get("description", "")), "lat": None, "lon": None, "source": "Neighbor"})
    except Exception as ex:
        record("Places: submissions", False, 0, str(ex))
    uniq = {p["id"]: p for p in curated + found}
    save("places", list(uniq.values()))


# ---------------------------------------------------------------- newsletter
def build_issue():
    issues = load("issues", [])
    if any(i["date"] == TODAY for i in issues):
        return None
    news = load("news", [])[:6]
    feeds = load("feeds", {"items": [], "sources": []})
    names = {s["id"]: s["name"] for s in feeds.get("sources", [])}
    fed = []
    for sid in names:
        latest = newest([i for i in feeds["items"] if i["source"] == sid], 1)
        if latest and (latest[0].get("published") or "") >= (NOW - dt.timedelta(days=2)).isoformat():
            fed.append(dict(latest[0], source=names[sid]))
    trades = load("trades", [])[:5]
    events = [e for e in load("events", []) if e["date"] <= (NOW.astimezone(AZ).date() + dt.timedelta(days=7)).isoformat()][:8]
    alerts = load("alerts", [])
    wx = load("weather", None)
    weather = f"{wx['periods'][0]['name']}: {wx['periods'][0]['detail']}" if wx and wx.get("periods") else ""
    day = NOW.astimezone(AZ)
    subject = f"Tucson Local · {day.strftime('%A, %b')} {day.day}"
    md = [f"Good morning, Tucson. Here is what is happening for {day.strftime('%A, %B')} {day.day}.", ""]
    if weather:
        md += [f"**Weather.** {weather}", ""]
    for a in alerts:
        md += [f"**Alert:** [{a['title']}]({a['url']})", ""]
    if news:
        md += ["## Around town"] + [f"- [{n['title']}]({n['url']}) ({n['source']})" for n in news] + [""]
    if fed:
        md += ["## From Washington and Phoenix"] + [f"- **{f['source']}:** [{f['title']}]({f['url']})" for f in fed] + [""]
    if trades:
        md += ["## Recent Senate stock trades"] + [f"- {t['senator']}: {t['type']} {t['ticker'] or t['asset']} ({t['amount']})" for t in trades] + [""]
    if events:
        md += ["## This week"] + [f"- **{e['date']}** [{e['title']}]({e['url']})" + (f" · {e['location']}" if e.get("location") else "") for e in events] + [""]
    md.append("Know of an event or a business we are missing? Submit it on the site and it will show up in the next issue.")
    issue = {"date": TODAY, "subject": subject, "weather": weather, "alerts": alerts,
             "news": [{k: n.get(k) for k in ("title", "url", "source", "summary")} for n in news],
             "federal": [{k: f.get(k) for k in ("title", "url", "source")} for f in fed],
             "trades": trades, "events": [{k: e.get(k) for k in ("title", "date", "time", "location", "url")} for e in events],
             "markdown": "\n".join(md)}
    save("issues", [issue] + issues[:59])
    return issue


def send_issue(issue):
    key = os.environ.get("BUTTONDOWN_API_KEY")
    if not key or not issue or NOW.astimezone(AZ).hour < 6:
        return
    try:
        r = S.post("https://api.buttondown.com/v1/emails", timeout=30, headers={"Authorization": f"Token {key}"},
                   json={"subject": issue["subject"], "body": issue["markdown"], "status": "about_to_send"})
        record("Newsletter send", r.ok, 1 if r.ok else 0, "" if r.ok else r.text)
    except Exception as e:
        record("Newsletter send", False, 0, str(e))


# ---------------------------------------------------------------- main
def main():
    for step in (update_news, update_feeds, update_trades, update_weather, update_events, update_places):
        try:
            step()
        except Exception as e:  # one broken source never stops the rest
            record(step.__name__, False, 0, str(e))
    issue = None
    if NOW.astimezone(AZ).hour >= 6:
        issue = build_issue()
    send_issue(issue)
    STATUS["updated"] = NOW.isoformat()
    save("status", STATUS)
    print(json.dumps(STATUS, indent=1))


if __name__ == "__main__":
    sys.exit(main())
