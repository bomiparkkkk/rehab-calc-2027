/* ==========================================================================
   계산 로직 테스트
   - node: `node tests/calc.test.js` (app.js를 require)
   - QuickJS 등: app.js를 먼저 실행한 뒤 이 파일을 실행 (globalThis.RehabCalc 사용)
   ========================================================================== */

var calc = (typeof require !== 'undefined' && typeof module !== 'undefined')
  ? require('../app.js')
  : globalThis.RehabCalc;

var pass = 0;
var failures = [];

function eq(name, actual, expected) {
  if (actual === expected) {
    pass += 1;
  } else {
    failures.push(name + ' → expected ' + expected + ', got ' + actual);
  }
}

/* ------------------------------------------------------- 1. 기준 데이터 -- */
var households = [1, 2, 3, 4, 5, 6];
var expectedLiving = {
  2026: { 1: 1538543, 2: 2519575, 3: 3215422, 4: 3896843, 5: 4534031, 6: 5133571 },
  2027: { 1: 1641625, 2: 2688387, 3: 3430855, 4: 4157931, 5: 4837811, 6: 5477521 }
};

['2026', '2027'].forEach(function (y) {
  households.forEach(function (h) {
    eq('생계비(60%) ' + y + '년 ' + h + '인', calc.LIVING_COST[y][h], expectedLiving[y][h]);
    eq('생계비 = 중위소득×60% 반올림 ' + y + '년 ' + h + '인',
      calc.LIVING_COST[y][h], Math.round(calc.MEDIAN_INCOME[y][h] * 0.6));
  });
});

eq('2027년 인상률 6.70% (1인)',
  (calc.MEDIAN_INCOME[2027][1] / calc.MEDIAN_INCOME[2026][1]).toFixed(4), '1.0670');
eq('2027년 인상률 6.70% (4인)',
  (calc.MEDIAN_INCOME[2027][4] / calc.MEDIAN_INCOME[2026][4]).toFixed(4), '1.0670');

/* -------------------------------------------------------- 2. 계산 사례 -- */
// A. 1인 / 250만 / 채무 5,000만 / 재산 500만 / 36개월 (index.html 초기값)
var a27 = calc.compute({ household: 1, income: 2500000, extra: 0, debt: 50000000, assets: 5000000, months: 36, year: 2027 });
var a26 = calc.compute({ household: 1, income: 2500000, extra: 0, debt: 50000000, assets: 5000000, months: 36, year: 2026 });
eq('A. 2027 가용소득', a27.disposable, 858375);
eq('A. 2027 월 변제금', a27.monthly, 858375);
eq('A. 2027 총 변제액', a27.total, 30901500);
eq('A. 2027 탕감액', a27.forgiven, 19098500);
eq('A. 2027 탕감률', a27.rate.toFixed(1), '38.2');
eq('A. 2027 청산가치 보정 없음', a27.flags.liquidation, false);
eq('A. 2026 월 변제금', a26.monthly, 961457);
eq('A. 2026 총 변제액', a26.total, 34612452);

var cmpA = calc.compare({ household: 1, income: 2500000, extra: 0, debt: 50000000, assets: 5000000, months: 36 });
eq('A. 월 절감액', cmpA.diffMonthly, 103082);
eq('A. 총 절감액', cmpA.diffTotal, 3710952);
eq('A. 생계비 차이', cmpA.diffLiving, 103082);

// B. 1인 / 220만 / 채무 8,000만 / 재산 3,000만 / 24개월 → 청산가치 보정
var b24 = calc.compute({ household: 1, income: 2200000, extra: 0, debt: 80000000, assets: 30000000, months: 24, year: 2027 });
eq('B. 가용소득', b24.disposable, 558375);
eq('B. 보정 전 총액', b24.rawTotal, 13401000);
eq('B. 청산가치 보정 적용', b24.flags.liquidation, true);
eq('B. 보정 후 월 변제금', b24.monthly, 1250000);
eq('B. 보정 후 총 변제액', b24.total, 30000000);
eq('B. 탕감률', b24.rate.toFixed(1), '62.5');
eq('B. 청산가치 보정은 산정 가능', b24.formable, true);
eq('B. 청산가치 보정은 noPlan 아님', b24.flags.noPlan, false);

var b36 = calc.compute({ household: 1, income: 2200000, extra: 0, debt: 80000000, assets: 30000000, months: 36, year: 2027 });
eq('B-36. 보정 후 월 변제금(올림)', b36.monthly, 833334);

// C. 소득이 생계비보다 적음 (2인 / 200만)
var c = calc.compute({ household: 2, income: 2000000, extra: 0, debt: 50000000, assets: 5000000, months: 36, year: 2027 });
eq('C. 가용소득 0', c.disposable, 0);
eq('C. 가용소득 0 플래그', c.flags.zeroDisposable, true);
eq('C. 변제 불가 → 총액 0', c.total, 0);
eq('C. 청산가치 보정 없음', c.flags.liquidation, false);
eq('C. 변제계획 산정 불가 플래그', c.flags.noPlan, true);
eq('C. formable=false (탕감률 표시 불가)', c.formable, false);

// C-1. 2026년에는 가용소득이 있었지만 2027년에는 0원이 되는 경계 (1인 / 160만)
var c1_27 = calc.compute({ household: 1, income: 1600000, extra: 0, debt: 50000000, assets: 5000000, months: 36, year: 2027 });
var c1_26 = calc.compute({ household: 1, income: 1600000, extra: 0, debt: 50000000, assets: 5000000, months: 36, year: 2026 });
eq('C-1. 2027 가용소득 0', c1_27.disposable, 0);
eq('C-1. 2027 formable=false', c1_27.formable, false);
eq('C-1. 2026 가용소득 > 0', c1_26.disposable, 61457);
eq('C-1. 2026 formable=true', c1_26.formable, true);

// C-2. 소득 0 → 산정 불가(탕감률 100% 표시 금지), 채무 0은 산정 불가 아님
var c2 = calc.compute({ household: 1, income: 0, extra: 0, debt: 50000000, assets: 5000000, months: 36, year: 2027 });
eq('C-2. 소득 0 → formable=false', c2.formable, false);
eq('C-2. 소득 0 → noIncome', c2.flags.noIncome, true);
eq('C-2. 채무 0 → noPlan=false', calc.compute({ household: 1, income: 2500000, debt: 0, assets: 0, months: 36 }).flags.noPlan, false);

// D. 채무 전액 변제 (1인 / 500만 / 채무 1,000만)
var d = calc.compute({ household: 1, income: 5000000, extra: 0, debt: 10000000, assets: 1000000, months: 36, year: 2027 });
eq('D. 전액 변제 플래그', d.flags.fullRepay, true);
eq('D. 총 변제액 = 채무', d.total, 10000000);
eq('D. 탕감액 0', d.forgiven, 0);
eq('D. 탕감률 0', d.rate, 0);

// E. 추가 생계비 반영 (1인 / 300만 + 40만)
var e = calc.compute({ household: 1, income: 3000000, extra: 400000, debt: 50000000, assets: 5000000, months: 36, year: 2027 });
eq('E. 생계비+추가', e.need, 2041625);
eq('E. 월 변제금', e.monthly, 958375);

// F. 4인 / 500만
var f = calc.compute({ household: 4, income: 5000000, extra: 0, debt: 80000000, assets: 5000000, months: 36, year: 2027 });
eq('F. 4인 월 변제금', f.monthly, 842069);

// G. 재산이 채무보다 많음
var g = calc.compute({ household: 1, income: 2500000, extra: 0, debt: 10000000, assets: 20000000, months: 36, year: 2027 });
eq('G. 재산>채무 플래그', g.flags.assetsOverDebt, true);

// H. 무담보 한도 초과
var h = calc.compute({ household: 1, income: 4000000, extra: 0, debt: 1200000000, assets: 5000000, months: 36, year: 2027 });
eq('H. 10억 초과 플래그', h.flags.overUnsecuredLimit, true);

// 경계값
eq('가구원 수 0 → 1', calc.compute({ household: 0, income: 1000000, debt: 1, assets: 0, months: 36 }).household, 1);
eq('가구원 수 9 → 6', calc.compute({ household: 9, income: 1000000, debt: 1, assets: 0, months: 36 }).household, 6);
eq('기간 12 → 36', calc.compute({ household: 1, income: 3000000, debt: 1, assets: 0, months: 12 }).months, 36);
eq('빈 입력 처리', calc.compute({ household: 1, income: '', debt: '', assets: '', months: 36 }).monthly, 0);

// 포맷 유틸
eq('formatNumber', calc.formatNumber(30901500), '30,901,500');
eq('parseMoney (콤마)', calc.parseMoney('30,901,500'), 30901500);
eq('parseMoney (원 문자)', calc.parseMoney('3,000,000원'), 3000000);

/* ------------------------------------------------------------- 결과 -- */
if (failures.length) {
  throw new Error('CALC TESTS FAILED (' + failures.length + ')\n' + failures.join('\n'));
}
if (typeof console !== 'undefined' && console.log) {
  console.log('CALC TESTS: ' + pass + ' passed, 0 failed');
}
