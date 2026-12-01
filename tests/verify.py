#!/usr/bin/env python3
"""
검증 스크립트
  python3 tests/verify.py

1) 계산 로직 테스트 (tests/calc.test.js) — node가 있으면 node로, 없으면 QuickJS로 실행
2) HTML/CSS/JS 구조 검사 — 광고 슬롯, 내부 링크, id, JSON-LD, sitemap, robots, 필수 고지 문구
"""

import json
import os
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = [
    "index.html",
    "guide-2027-living-cost.html",
    "guide-eligibility.html",
    "guide-liquidation-value.html",
    "privacy.html",
]
REQUIRED_FILES = PAGES + ["styles.css", "app.js", "robots.txt", "sitemap.xml", "favicon.svg"]

results = {"pass": 0, "fail": 0, "failures": []}


def check(name, cond, detail=""):
    if cond:
        results["pass"] += 1
    else:
        results["fail"] += 1
        results["failures"].append(f"{name}{(' → ' + str(detail)) if detail else ''}")
    return bool(cond)


def read(name):
    return (ROOT / name).read_text(encoding="utf-8")


# --------------------------------------------------------------- 1) 계산 로직
def run_calc_tests():
    app_js = read("app.js")
    test_js = (ROOT / "tests" / "calc.test.js").read_text(encoding="utf-8")

    if shutil.which("node"):
        proc = subprocess.run(
            ["node", "tests/calc.test.js"], cwd=ROOT, capture_output=True, text=True
        )
        out = (proc.stdout + proc.stderr).strip()
        check("계산 로직 테스트 (node)", proc.returncode == 0, out.splitlines()[-1] if out else "")
        if out:
            print("  " + out.replace("\n", "\n  "))
        return

    try:
        import quickjs  # pip install quickjs
    except ImportError:
        check("계산 로직 테스트", False, "node와 quickjs가 모두 없습니다. pip install quickjs")
        return

    try:
        ctx = quickjs.Context()
        ctx.eval(app_js)
        ctx.eval(test_js)
        check("계산 로직 테스트 (quickjs)", True)
        print("  계산 로직 테스트 통과 (quickjs)")
    except Exception as err:  # noqa: BLE001
        check("계산 로직 테스트 (quickjs)", False, str(err).split("\n")[0])
        print("  " + str(err))


def run_ui_tests():
    """DOM 스텁을 올려 app.js의 렌더링 레이어를 실제로 실행한다."""
    try:
        import quickjs  # pip install quickjs
    except ImportError:
        check("UI 렌더링 테스트", False, "quickjs가 필요합니다. pip install quickjs")
        return

    try:
        ctx = quickjs.Context()
        ctx.eval((ROOT / "tests" / "dom-stub.js").read_text(encoding="utf-8"))
        ctx.eval(read("app.js"))
        ctx.eval((ROOT / "tests" / "ui.test.js").read_text(encoding="utf-8"))
        check("UI 렌더링 테스트", True)
        print("  UI 렌더링 테스트 통과 (quickjs + DOM 스텁)")
    except Exception as err:  # noqa: BLE001
        check("UI 렌더링 테스트", False, str(err).split("\n")[0])
        print("  " + str(err))


# ------------------------------------------------------------ 2) 파일 구조 --
def check_files():
    for f in REQUIRED_FILES:
        check(f"파일 존재: {f}", (ROOT / f).exists())


def check_ads():
    index = read("index.html")
    for slot in ("ad-slot-top", "ad-slot-result", "ad-slot-bottom"):
        check(f"광고 슬롯: {slot}", f'id="{slot}"' in index)


def check_links():
    subs = ["guide-2027-living-cost.html", "guide-eligibility.html", "guide-liquidation-value.html"]
    index = read("index.html")
    for s in subs:
        check(f"index → {s}", f'href="{s}"' in index)

    for page in PAGES:
        html = read(page)
        if page != "index.html":
            check(f"{page} → index.html", 'href="index.html' in html)
        for target in re.findall(r'href="(?!__|https?:|//)([^"#:?]+\.[a-zA-Z]{2,4})(?:#[^"]*)?"', html):
            check(f"{page} 링크 대상 존재: {target}", (ROOT / target).exists())


def check_ids():
    for page in PAGES:
        ids = re.findall(r'\sid="([^"]+)"', read(page))
        seen, dup = set(), []
        for i in ids:
            if i in seen:
                dup.append(i)
            seen.add(i)
        check(f"{page} id 중복 없음", not dup, ", ".join(dup))

    index = read("index.html")
    app_js = read("app.js")
    for ref in sorted(set(re.findall(r"getElementById\('([^']+)'\)", app_js))):
        check(f"app.js 참조 id 존재: {ref}", f'id="{ref}"' in index)


def check_head_and_meta():
    for page in PAGES:
        html = read(page)
        check(f"{page} title", re.search(r"<title>[^<]{10,}</title>", html) is not None)
        check(f"{page} description", re.search(r'name="description" content="[^"]{50,}"', html) is not None)
        check(f"{page} canonical", 'rel="canonical" href="' in html)
        check(f"{page} viewport", 'name="viewport"' in html)
        check(f'{page} lang="ko"', '<html lang="ko">' in html)
        check(f"{page} styles.css", 'href="styles.css"' in html)
        check(f"{page} favicon", 'href="favicon.svg"' in html)
        check(f"{page} 면책/출처 고지", "참고용 추정치" in html or "일반 정보" in html)


def check_jsonld():
    for page in PAGES:
        blocks = re.findall(r'<script type="application/ld\+json">([\s\S]*?)</script>', read(page))
        check(f"{page} JSON-LD 존재", len(blocks) > 0)
        for i, block in enumerate(blocks, 1):
            try:
                json.loads(block)
                check(f"{page} JSON-LD #{i} 파싱", True)
            except json.JSONDecodeError as err:
                check(f"{page} JSON-LD #{i} 파싱", False, err)


def check_sitemap_robots():
    try:
        tree = ET.fromstring(read("sitemap.xml").encode("utf-8"))
        ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
        locs = [el.text for el in tree.iter(ns + "loc")]
        check("sitemap URL 5개", len(locs) == 5, len(locs))
        for loc in locs:
            # 배포 전(__SITE_URL__)과 배포 후(실제 URL) 모두 처리한다.
            slug = loc.replace("__SITE_URL__/", "")
            if slug.startswith(("http://", "https://")):
                slug = re.sub(r"^https?://[^/]+/[^/]+/?", "", slug) or loc
            if slug == loc and slug.endswith("/"):
                slug = ""
            check(f"sitemap 대상 존재: {slug or 'index'}", (ROOT / (slug or "index.html")).exists())
    except ET.ParseError as err:
        check("sitemap XML 파싱", False, err)

    robots = read("robots.txt")
    check("robots: Sitemap 라인", re.search(r"Sitemap: \S+/sitemap\.xml", robots) is not None)
    check("robots: 전체 허용", re.search(r"User-agent: \*[\s\S]*?Allow: /", robots) is not None)


def check_data_consistency():
    """표에 적힌 금액이 app.js 데이터와 일치하는지 (대표 값 몇 개)."""
    index = read("index.html")
    living = read("guide-2027-living-cost.html")
    pairs = [
        ("1,538,543", "2026년 1인 생계비"),
        ("1,641,625", "2027년 1인 생계비"),
        ("4,157,931", "2027년 4인 생계비"),
        ("103,082", "1인 생계비 증가액"),
    ]
    for value, label in pairs:
        check(f"index에 {label} 표기", value in index)
        check(f"생계비 가이드에 {label} 표기", value in living)

    # 계산 사례 검산
    check("index 초기 결과 858,375", "858,375" in index)
    check("index 초기 비교 961,457", "961,457" in index)

    # 깨진 값 흔적
    for page in PAGES:
        html = read(page)
        check(f"{page} NaN/undefined 문자열 없음", ("NaN" not in html) and ("undefined" not in html))


def check_placeholders():
    pending = [p for p in PAGES if "__SITE_URL__" in read(p)]
    if pending:
        print("  · 배포 전 치환 필요: __SITE_URL__ (" + ", ".join(pending) + ")")
    if any("__CONTACT_EMAIL__" in read(p) for p in PAGES):
        print("  · 배포 전 치환 필요: __CONTACT_EMAIL__")


def main():
    print("검증 시작:", ROOT)
    run_calc_tests()
    run_ui_tests()
    check_files()
    check_ads()
    check_links()
    check_ids()
    check_head_and_meta()
    check_jsonld()
    check_sitemap_robots()
    check_data_consistency()
    check_placeholders()

    print("─" * 56)
    print(f"통과 {results['pass']} · 실패 {results['fail']}")
    if results["fail"]:
        print("실패 항목:")
        for f in results["failures"]:
            print("  ✗ " + f)
        sys.exit(1)
    print("모든 검증 통과")


if __name__ == "__main__":
    main()
