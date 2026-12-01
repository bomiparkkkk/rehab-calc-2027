/* ==========================================================================
   UI 렌더링 테스트 (dom-stub.js → app.js → 이 파일 순서로 실행)
   ========================================================================== */

var pass = 0;
var failures = [];

function eq(name, actual, expected) {
  if (actual === expected) {
    pass += 1;
  } else {
    failures.push(name + ' → expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
  }
}

function ok(name, cond, detail) {
  if (cond) {
    pass += 1;
  } else {
    failures.push(name + (detail ? ' → ' + detail : ''));
  }
}

var store = globalThis.__dom.store;
var doc = globalThis.__dom.document;
var form = store['calc-form'];

/* 초기화가 예외 없이 끝나고 필수 요소를 잡았는지 */
ok('form 존재', !!form);
ok('입력 이벤트 등록', form.hasListener('input'));
ok('결과 요소 렌더', typeof store['out-monthly-num'].textContent === 'string');

/* 값을 채우고 input 이벤트를 발생시켜 렌더 결과 확인 */
function setValues(income, extra, debt, assets) {
  store['income'].value = income;
  store['extra'].value = extra;
  store['debt'].value = debt;
  store['assets'].value = assets;
  form.dispatch('input', { target: store['income'] });
}

setValues('2,500,000', '0', '50,000,000', '5,000,000');
eq('월 변제금 표시', store['out-monthly-num'].textContent, '858,375');
eq('총 변제액 표시', store['t-total-27'].textContent, '30,901,500');
eq('2026 월 변제금 표시', store['t-monthly-26'].textContent, '961,457');
eq('탕감액 표시', store['out-forgiven'].textContent, '19,098,500');
eq('탕감률 표시', store['out-rate'].textContent, '38.2');
eq('탕감률 막대', store['out-rate-bar'].style.width, '38.2%');
ok('절감 문구에 103,082 포함', store['out-saving-text'].innerHTML.indexOf('103,082') !== -1,
  store['out-saving-text'].innerHTML);
ok('절감 상태 클래스', store['out-saving'].className === 'saving', store['out-saving'].className);
ok('생계비 안내 문구', store['living-note'].textContent.indexOf('1,641,625') !== -1,
  store['living-note'].textContent);
ok('배지 없음(일반 케이스)', store['out-badges'].hidden === true);

/* 청산가치 보정 케이스 */
setValues('2,200,000', '0', '80,000,000', '30,000,000');
eq('보정: 월 변제금', store['out-monthly-num'].textContent, '833,334');
eq('보정: 총 변제액', store['t-total-27'].textContent, '30,000,000');
ok('보정 배지 표시', store['out-badges'].innerHTML.indexOf('청산가치') !== -1,
  store['out-badges'].innerHTML);
ok('보정 알림 표시', store['out-alerts'].innerHTML.indexOf('청산가치 보정') !== -1,
  store['out-alerts'].innerHTML);

/* 전액 변제 케이스 */
setValues('5,000,000', '0', '10,000,000', '1,000,000');
ok('전액 변제 배지', store['out-badges'].innerHTML.indexOf('전액 변제') !== -1,
  store['out-badges'].innerHTML);
eq('전액 변제 탕감률', store['out-rate'].textContent, '0.0');

/* 재산 > 채무 경고 */
setValues('2,500,000', '0', '10,000,000', '20,000,000');
ok('재산>채무 경고', store['out-alerts'].innerHTML.indexOf('재산이 총 채무보다 많습니다') !== -1,
  store['out-alerts'].innerHTML);

/* 가용소득 0원: 탕감률 100%로 오해하지 않도록 '산정 불가' 표시 */
setValues('1,500,000', '0', '50,000,000', '5,000,000');
eq('가용소득0: 월 변제금', store['out-monthly-num'].textContent, '0');
eq('가용소득0: 총 변제 안내', store['out-total-line'].innerHTML, '가용소득이 0원이라 변제계획 산정이 어렵습니다.');
eq('가용소득0: 탕감액', store['out-forgiven'].textContent, '산정 불가');
ok('가용소득0: 탕감액 단위 숨김', store['out-forgiven-unit'].hidden === true);
eq('가용소득0: 탕감률', store['out-rate'].textContent, '-');
ok('가용소득0: 탕감률 단위 숨김', store['out-rate-unit'].hidden === true);
eq('가용소득0: 탕감률 막대', store['out-rate-bar'].style.width, '0%');
ok('가용소득0: 절감 문구에 청산가치 언급 없음',
  store['out-saving-text'].innerHTML.indexOf('청산가치') === -1, store['out-saving-text'].innerHTML);
ok('가용소득0: 절감 문구 안내',
  store['out-saving-text'].innerHTML.indexOf('2026·2027년 모두 변제계획 산정이 어렵습니다') !== -1,
  store['out-saving-text'].innerHTML);
eq('가용소득0: 절감 상태 클래스', store['out-saving'].className, 'saving is-none');
ok('가용소득0: 알림 표시', store['out-alerts'].innerHTML.indexOf('가용소득이 0원') !== -1,
  store['out-alerts'].innerHTML);

/* 2026년에만 변제금이 있던 경우 (2027년 가용소득 0원) */
setValues('1,600,000', '0', '50,000,000', '5,000,000');
eq('경계: 탕감률', store['out-rate'].textContent, '-');
ok('경계: 2026년 조건 언급',
  store['out-saving-text'].innerHTML.indexOf('2026년 기준으로는') !== -1, store['out-saving-text'].innerHTML);
ok('경계: 절감액 표현 없음',
  store['out-saving-text'].innerHTML.indexOf('적게 냅니다') === -1, store['out-saving-text'].innerHTML);

/* 소득 미입력 */
setValues('', '0', '50,000,000', '5,000,000');
eq('미입력: 탕감률', store['out-rate'].textContent, '-');
eq('미입력: 총 변제 안내', store['out-total-line'].innerHTML, '월 소득을 입력하면 변제 가능 금액을 계산합니다.');
ok('미입력: 안내 문구', store['out-saving-text'].innerHTML.indexOf('월 소득을 입력하면') !== -1,
  store['out-saving-text'].innerHTML);

/* 일반 케이스로 돌아오면 탕감액·탕감률 단위가 다시 보인다 */
setValues('2,500,000', '0', '50,000,000', '5,000,000');
ok('단위 복원(탕감액)', store['out-forgiven-unit'].hidden === false);
ok('단위 복원(탕감률)', store['out-rate-unit'].hidden === false);
eq('복원: 탕감액', store['out-forgiven'].textContent, '19,098,500');
eq('복원: 탕감률', store['out-rate'].textContent, '38.2');

/* 빠른 선택 칩 동작 */
setValues('2,500,000', '0', '50,000,000', '5,000,000');
doc.dispatch('click', {
  target: {
    closest: function () {
      return {
        getAttribute: function (k) {
          if (k === 'data-target') return 'income';
          if (k === 'data-value') return '3000000';
          return null;
        }
      };
    }
  }
});
eq('칩 적용 후 소득 값', store['income'].value, '3,000,000');
eq('칩 적용 후 월 변제금', store['out-monthly-num'].textContent, '1,358,375');

/* 금액 자동 콤마 */
store['income'].value = '1234567';
store['income'].selectionStart = 7;
doc.activeElement = store['income'];
form.dispatch('input', { target: store['income'] });
eq('입력 콤마 포맷', store['income'].value, '1,234,567');

/* 초기화 버튼 */
store['btn-reset'].dispatch('click', {});
eq('초기화 소득', store['income'].value, '2,500,000');
eq('초기화 결과', store['out-monthly-num'].textContent, '858,375');

/* 인쇄 버튼이 window.print를 호출하는지 */
var printed = 0;
globalThis.print = function () { printed += 1; };
store['btn-print'].dispatch('click', {});
eq('인쇄 버튼', printed, 1);

/* 결과 */
if (failures.length) {
  throw new Error('UI TESTS FAILED (' + failures.length + ')\n' + failures.join('\n'));
}
if (typeof console !== 'undefined' && console.log) {
  console.log('UI TESTS: ' + pass + ' passed, 0 failed');
}
