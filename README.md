# 2027 개인회생 월 변제금 계산기

2027년 기준 중위소득(6.70% 인상)을 반영한 개인회생 월 변제금 계산기입니다.
순수 정적 HTML5 + CSS3 + Vanilla JS로 만들어져 **빌드 과정 없이** GitHub Pages나 Cloudflare Pages에 바로 올릴 수 있습니다.

## 파일 구성

| 파일 | 설명 |
| --- | --- |
| `index.html` | 계산기 본체 (입력 폼, 결과, 2026 vs 2027 비교표, FAQ, 광고 슬롯 3개) |
| `styles.css` | 공통 스타일 (모바일 우선, 외부 폰트/프레임워크 없음) |
| `app.js` | 계산 로직 + 화면 렌더링 (의존성 없음) |
| `guide-2027-living-cost.html` | 2027년 생계비 인상 총정리 · 2026년 비교표 |
| `guide-eligibility.html` | 신청자격 · 채무한도 · 변제기간 단축 조건 |
| `guide-liquidation-value.html` | 청산가치 보장의 원칙 · 추가 생계비 인정 팁 |
| `privacy.html` | 개인정보처리방침 (애드센스 심사 대비) |
| `favicon.svg` | 파비콘 |
| `robots.txt` / `sitemap.xml` | 검색엔진용 |
| `tests/` | 검증 스크립트 (아래 참고) |

## 배포 정보

- **사이트 주소**: https://bomiparkkkk.github.io/rehab-calc-2027/
  HTML 5개·`sitemap.xml`·`robots.txt`의 도메인 자리에 이미 반영되어 있습니다(canonical, og:url, JSON-LD, sitemap loc, robots Sitemap).
- **문의 이메일**: `privacy.html`에 `parkbomi0201@gmail.com`으로 반영되어 있습니다.

다른 도메인으로 옮길 때는 위 주소 문자열을 한 번에 치환하면 됩니다.

```bash
# 예: 다른 계정/저장소로 옮길 때
grep -rl 'bomiparkkkk.github.io/rehab-calc-2027' *.html sitemap.xml robots.txt \
  | xargs sed -i 's|https://bomiparkkkk.github.io/rehab-calc-2027|https://새주소|g'
```

## 배포 방법

### GitHub Pages

```bash
cd projects/rehab-calc-2027
git init
git add .
git commit -m "2027 개인회생 월 변제금 계산기"
git branch -M main
git remote add origin https://github.com/bomiparkkkk/rehab-calc-2027.git
git push -u origin main
```

저장소 → Settings → Pages → Source를 `Deploy from a branch` / `main` / `/ (root)`로 지정하면
`https://bomiparkkkk.github.io/rehab-calc-2027/`에서 열립니다. (`.nojekyll` 파일이 포함되어 있어 Jekyll 처리를 건너뜁니다.)

### Cloudflare Pages

프로젝트 생성 → 저장소 연결 → **Build command 비움**, **Output directory `/`** (또는 이 폴더)로 지정.

## 광고 슬롯 넣는 법

`index.html`(가이드 페이지는 상·하단)에 빈 컨테이너가 있습니다.

```html
<div class="ad-slot" id="ad-slot-top"><!-- AD SLOT: TOP --></div>
<div class="ad-slot" id="ad-slot-result"><!-- AD SLOT: RESULT --></div>
<div class="ad-slot" id="ad-slot-bottom"><!-- AD SLOT: BOTTOM --></div>
```

CSS의 `.ad-slot:empty { display: none; }` 규칙 때문에 지금은 화면에 보이지 않습니다.
애드센스 코드를 넣으면 자동으로 표시됩니다. 예:

```html
<div class="ad-slot" id="ad-slot-result">
  <ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-XXXX" data-ad-slot="1234567890"
       data-ad-format="auto" data-full-width-responsive="true"></ins>
  <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>
```

`<head>`에 애드센스 기본 스크립트도 함께 넣어야 합니다.

## 검증

```bash
python3 tests/verify.py     # 계산 로직 + UI 렌더링 + HTML/SEO 구조 검사
node tests/calc.test.js     # (Node가 있을 때) 계산 로직만 따로
```

`verify.py`는 Node가 있으면 Node로, 없으면 `pip install quickjs`로 JS를 실행합니다.
현재 결과: **216개 검사 통과 / 0개 실패** (계산 로직 75개 + UI 47개 포함).

> `app.js`를 수정해 배포하면 `index.html`의 `<script src="app.js?v=...">` 버전 숫자도 함께 올려 주세요.
> GitHub Pages는 `app.js`를 10분간 캐시하므로, 버전을 올리지 않으면 한동안 예전 스크립트가 실행됩니다.

검사 항목 요약:

- 2026·2027 기준 중위소득 × 60% = 생계비 데이터 일치, 인상률 6.70% 확인
- 계산 사례 8종 (일반, 청산가치 보정, 가용소득 0원, 전액 변제, 추가 생계비, 4인, 재산>채무, 한도 초과)
- 가용소득 0원일 때 탕감액·탕감률이 '산정 불가'/'-'로 표시되고, 절감 문구가 청산가치 보정과 구분되는지
- 화면 표시값·배지·경고문구·칩·콤마 포맷·초기화·인쇄 버튼 동작
- 내부 링크·id 중복·JSON-LD 파싱·sitemap·robots·면책 고지

## 계산 기준

- 가용소득 = max(0, 월 소득 − (기준 생계비 + 추가 생계비))
- 총 변제액 = max(가용소득 × 변제기간, 보유 재산) — 청산가치 보장
- 총 변제액이 총 채무를 넘으면 전액 변제로 처리 (탕감률 0%)
- 탕감률 = (총 채무 − 총 변제액) ÷ 총 채무 × 100
- 가용소득이 0원이면 변제계획 자체를 세울 수 없으므로 탕감액·탕감률은 100%가 아니라 **산정 불가**로 표시

자료: 보건복지부 2027년 기준 중위소득(2026. 7. 28. 의결, 6.70% 인상), 채무자 회생 및 파산에 관한 법률,
서울회생법원 실무준칙 제424호(2026. 10. 1. 시행 개정 포함).
