#!/usr/bin/env python3
"""Zero-dependency repository validator for douyin-creator-warroom v1.5 P0."""
import csv
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ERRORS = []


def check(cond, msg):
    if not cond:
        ERRORS.append(msg)


required = [
    "index.html",
    "抖音创作者作战室-演示版.html",
    "README.md",
    "LICENSE",
    "assets/styles.css",
    "assets/app-core.js",
    "assets/app-charts.js",
    "assets/app-stage.js",
    "assets/csv-import.js",
    "assets/app-ui.js",
    "assets/img/advisor.svg",
    "vendor/three.min.js",
    "data/douyin.json",
    "data/app-data.js",
    "examples/sample-import.csv",
    "prompts/doubao-work-oneclick-clone.md",
    "tools/pack_public.py",
    "tools/generate_demo_data.py",
    "docs/schema-v1.5-p0.md",
]
for rel in required:
    check((ROOT / rel).is_file(), f"Missing required file: {rel}")

# ---------- data/douyin.json: work / post / snapshot / metric dict ----------
data_path = ROOT / "data/douyin.json"
if data_path.is_file():
    try:
        data = json.loads(data_path.read_text(encoding="utf-8"))
        meta = data.get("meta") or {}
        works = data.get("works") or []
        videos = data.get("videos") or []
        snapshots = data.get("snapshots") or []
        metric_dict = data.get("metricDict") or {}

        check(meta.get("schemaVersion", "").startswith("1.5"), "meta.schemaVersion must be 1.5.x")
        check(bool(meta.get("demo")) is True, "meta.demo must be true")
        check("演示" in json.dumps(meta, ensure_ascii=False), "meta must be clearly marked as demo")
        check(len(meta.get("platforms") or []) == 5, "meta.platforms must list 5 platforms")
        check(len(works) >= 120, f"works too small: {len(works)}")
        check(len(videos) >= 300, f"platform posts too small: {len(videos)}")
        check(len(snapshots) >= 800, f"snapshots too small: {len(snapshots)}")

        platforms = {"douyin", "xhs", "channels", "bilibili", "kuaishou"}
        check(set(meta.get("platforms") or []) == platforms, "meta.platforms mismatch")
        check(set(metric_dict) == platforms, "metricDict must contain exactly the 5 platforms")

        work_ids = set()
        for w in works:
            check(w.get("work_id", "").startswith("W"), f"bad work_id: {w.get('work_id')}")
            check(bool(w.get("title")), f"work missing title: {w.get('work_id')}")
            check(isinstance(w.get("first_at"), (int, float)), f"work missing first_at: {w.get('work_id')}")
            check(w.get("content_type") in {"口播", "教程", "实测", "图文", "其他"},
                  f"bad content_type: {w.get('work_id')}")
            check(w.get("status") in {"active", "archived", "merged"},
                  f"bad work status: {w.get('work_id')}")
            work_ids.add(w.get("work_id"))

        post_ids = set()
        platform_counts = {p: 0 for p in platforms}
        for v in videos:
            check(bool(v.get("post_id")), f"post missing post_id: {v.get('id')}")
            check(bool(v.get("work_id")), f"post missing work_id: {v.get('post_id')}")
            check(v.get("work_id") in work_ids, f"post references unknown work: {v.get('post_id')}")
            check(v.get("platform") in platforms, f"bad platform: {v.get('post_id')}")
            check(v.get("status") in {"published", "private", "deleted"},
                  f"bad post status: {v.get('post_id')}")
            check(not (v.get("platform") == "xhs" and v.get("comp") not in (None, 0)),
                  f"xhs must not fake completion: {v.get('post_id')}")
            post_ids.add(v.get("post_id"))
            platform_counts[v.get("platform")] += 1

        check(platform_counts.get("douyin", 0) >= 120, "douyin posts must be >= 120")
        check(platform_counts.get("xhs", 0) >= 80, "xhs posts must be >= 80")
        check(platform_counts.get("channels", 0) >= 50, "channels posts must be >= 50")
        check(platform_counts.get("bilibili", 0) >= 30, "bilibili posts must be >= 30")
        check(platform_counts.get("kuaishou", 0) >= 20, "kuaishou posts must be >= 20")

        snap_ids = set()
        for s in snapshots:
            check(bool(s.get("snapshot_id")), "snapshot missing snapshot_id")
            check(s.get("post_id") in post_ids, f"snapshot references unknown post: {s.get('snapshot_id')}")
            check(s.get("checkpoint") in {"T24h", "T72h", "T7d"},
                  f"bad checkpoint: {s.get('snapshot_id')}")
            snap_ids.add(s.get("snapshot_id"))
        check(len(snap_ids) == len(snapshots), "snapshot_id must be unique")

        for p in platforms:
            d = metric_dict.get(p) or {}
            for key in ("view", "c2", "c5", "comp", "like", "cmt", "fav", "shr", "sub"):
                check(key in d, f"metricDict missing {p}.{key}")
            check(d.get("c2", {}).get("comparable") == 0, f"{p}.c2 must be non-comparable")
            check(d.get("c5", {}).get("comparable") == 0, f"{p}.c5 must be non-comparable")
            check(d.get("comp", {}).get("comparable") == 0, f"{p}.comp must be non-comparable")
    except Exception as exc:
        ERRORS.append(f"Invalid data/douyin.json: {exc}")

# ---------- sample CSV stays backward compatible ----------
csv_path = ROOT / "examples/sample-import.csv"
expected_header = ["title", "date", "view", "c2", "c5", "comp", "avg", "like", "cmt", "fav", "shr", "sub", "home", "dur"]
if csv_path.is_file():
    with csv_path.open("r", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    check(len(rows) >= 2, "sample-import.csv must have header and sample rows")
    if rows:
        check(rows[0] == expected_header, f"Unexpected CSV header: {rows[0]}")

# ---------- shipped web deliverables: no private/local tokens ----------
forbidden_tokens = ["V488137", "96658445704", "douyinpic.com", "douyincdn.com", "/Users/"]
scan_files = [
    "index.html",
    "抖音创作者作战室-演示版.html",
    "data/douyin.json",
    "data/app-data.js",
    "assets/app-core.js",
    "assets/app-stage.js",
    "assets/csv-import.js",
    "assets/app-ui.js",
    "assets/styles.css",
    "tools/pack_public.py",
    "README.md",
]
for rel in scan_files:
    p = ROOT / rel
    if not p.is_file():
        continue
    txt = p.read_text(encoding="utf-8", errors="ignore")
    for tok in forbidden_tokens:
        check(tok not in txt, f"Forbidden private/local token '{tok}' found in {rel}")

# ---------- UI contract: nav, dimensions, calendar, no blocking dialogs ----------
index_txt = (ROOT / "index.html").read_text(encoding="utf-8") if (ROOT / "index.html").is_file() else ""
ui_txt = (ROOT / "assets/app-ui.js").read_text(encoding="utf-8") if (ROOT / "assets/app-ui.js").is_file() else ""
for token in ("navSeg", "conflictBadge", "dimSeg", "pointSeg", "calGrid", "sideBody"):
    check(token in index_txt, f"index.html missing {token}")
check("alert(" not in ui_txt and "confirm(" not in ui_txt, "UI must not use alert/confirm")
check("data-work" in ui_txt and "platformBreakdown" in ui_txt, "work detail / platform breakdown missing")
check("mergeCandidates" in ui_txt and "splitPost" in ui_txt, "merge / split UI missing")

# ---------- offline single file: size, inline list, no local asset refs ----------
pack_txt = (ROOT / "tools/pack_public.py").read_text(encoding="utf-8") if (ROOT / "tools/pack_public.py").is_file() else ""
pack_sources = ["vendor/three.min.js", "data/app-data.js", "assets/app-core.js",
                "assets/app-charts.js", "assets/app-stage.js", "assets/csv-import.js", "assets/app-ui.js"]
for src in pack_sources:
    check(src in pack_txt, f"pack_public.py missing inline source: {src}")

single = ROOT / "抖音创作者作战室-演示版.html"
if single.is_file():
    size = single.stat().st_size
    check(size < 2 * 1024 * 1024, f"single-file demo too large: {size} bytes")
    st = single.read_text(encoding="utf-8", errors="ignore")
    check("assets/app-ui.js" not in st, "single-file still has external app-ui script")
    check("assets/styles.css" not in st, "single-file still has external stylesheet")
    check("schemaVersion" in st and "work_id" in st, "single-file missing v1.5 data model")
    check("发布日历" in st and "平台贡献环" in st, "single-file missing v1.5 UI")

# ---------- README release marker ----------
readme = (ROOT / "README.md").read_text(encoding="utf-8") if (ROOT / "README.md").is_file() else ""
check("1.5.0" in readme or "v1.5" in readme, "README must mention v1.5")
check("120" in readme and "多平台" in readme, "README must describe multi-platform demo data")

# The offline copy must include the same CSV parser and dialog as the web page.
csv_source = ROOT / "assets/csv-import.js"
offline = ROOT / "抖音创作者作战室-演示版.html"
if csv_source.is_file() and offline.is_file():
    check(csv_source.read_text(encoding="utf-8") in offline.read_text(encoding="utf-8"),
          "Offline CSV importer is stale. Run python3 tools/pack_public.py")

if ERRORS:
    print("VALIDATION FAILED:")
    for e in ERRORS:
        print(" -", e)
    sys.exit(1)

print("ALL CHECKS PASSED (douyin-creator-warroom)")
