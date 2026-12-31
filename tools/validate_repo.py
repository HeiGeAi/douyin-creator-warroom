#!/usr/bin/env python3
"""Zero-dependency repository validator for douyin-creator-warroom."""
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
    "assets/csv-import.js",
    "assets/app-charts.js",
    "assets/app-stage.js",
    "assets/app-ui.js",
    "assets/img/advisor.svg",
    "vendor/three.min.js",
    "data/douyin.json",
    "data/app-data.js",
    "examples/sample-import.csv",
    "prompts/doubao-work-oneclick-clone.md",
    "tools/pack_public.py",
]
for rel in required:
    check((ROOT / rel).is_file(), f"Missing required file: {rel}")

# Validate demo JSON dataset
data_path = ROOT / "data/douyin.json"
if data_path.is_file():
    try:
        data = json.loads(data_path.read_text(encoding="utf-8"))
        items = data.get("items") or data.get("videos") or []
        check(len(items) >= 50, f"Demo dataset too small: {len(items)} items")
        acc = data.get("meta") or data.get("account") or {}
        check("DEMO" in json.dumps(acc, ensure_ascii=False) or "演示" in json.dumps(acc, ensure_ascii=False),
              "Account metadata must be clearly marked as demo")
    except Exception as exc:
        ERRORS.append(f"Invalid data/douyin.json: {exc}")

# Validate sample CSV header
csv_path = ROOT / "examples/sample-import.csv"
expected_header = ["title", "date", "view", "c2", "c5", "comp", "avg", "like", "cmt", "fav", "shr", "sub", "home", "dur"]
if csv_path.is_file():
    with csv_path.open("r", encoding="utf-8") as f:
        rows = list(csv.reader(f))
    check(len(rows) >= 2, "sample-import.csv must have header and sample rows")
    if rows:
        check(rows[0] == expected_header, f"Unexpected CSV header: {rows[0]}")

# Validate zero private leaks across shipped web deliverables
forbidden_tokens = ["V488137", "96658445704", "douyinpic.com", "douyincdn.com", "/Users/"]
scan_files = [
    "index.html",
    "抖音创作者作战室-演示版.html",
    "data/douyin.json",
    "data/app-data.js",
    "assets/app-core.js",
    "assets/csv-import.js",
    "assets/app-stage.js",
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

if ERRORS:
    print("VALIDATION FAILED:")
    for e in ERRORS:
        print(" -", e)
    sys.exit(1)

print("ALL CHECKS PASSED (douyin-creator-warroom)")
