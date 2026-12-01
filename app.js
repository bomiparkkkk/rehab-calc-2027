/* ==========================================================================
   2027 개인회생 월 변제금 계산기
   - 외부 라이브러리 없음
   - 계산 로직은 순수 함수로 분리해 Node에서도 검증 가능(window.RehabCalc)
   ========================================================================== */

(function (global) {
  'use strict';

  /* ------------------------------------------------ 기준 데이터 (2026/2027) */
  // 보건복지부 기준 중위소득(월, 원). 2027년은 2026. 7. 28. 중앙생활보장위원회 의결(6.70% 인상).
  var MEDIAN_INCOME = {
    2026: { 1: 2564238, 2: 4199292, 3: 5359036, 4: 6494738, 5: 7556719, 6: 8555952 },
    2027: { 1: 2736042, 2: 4480645, 3: 5718091, 4: 6929885, 5: 8063019, 6: 9129201 }
  };

  // 개인회생 실무상 인정되는 기준 생계비 = 기준 중위소득의 60% (원 단위 반올림)
  var LIVING_COST = {
    2026: { 1: 1538543, 2: 2519575, 3: 3215422, 4: 3896843, 5: 4534031, 6: 5133571 },
    2027: { 1: 1641625, 2: 2688387, 3: 3430855, 4: 4157931, 5: 4837811, 6: 5477521 }
  };

  // 신청 한도 (채무자회생법 제579조 제1호) — 무담보 10억, 담보부 15억
  var DEBT_LIMIT = { UNSECURED: 1000000000, SECURED: 1500000000 };

  var DEFAULT_INPUT = {
    household: 1,
    income: 2500000,
    extra: 0,
    debt: 50000000,
    assets: 5000000,
    months: 36
  };

  /* ------------------------------------------------------------- helpers -- */
  function num(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function clampHousehold(v) {
    var n = Math.round(Number(v));
    if (!isFinite(n) || n < 1) return 1;
    if (n > 6) return 6;
    return n;
  }

  function clampMonths(v) {
    return Number(v) === 24 ? 24 : 36;
  }

  var _fmt = null;
  function formatNumber(n) {
    var v = Math.round(Number(n) || 0);
    if (!_fmt) {
      try {
        _fmt = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
      } catch (e) {
        _fmt = null;
      }
    }
    return _fmt ? _fmt.format(v) : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  /** "1,234,567" 형태의 입력을 숫자로 */
  function parseMoney(str) {
    if (typeof str === 'number') return num(str);
    return num(String(str == null ? '' : str).replace(/[^\d]/g, ''));
  }

  /* --------------------------------------------------------- calculation -- */
  /**
   * 개인회생 월 변제금 계산.
   * @param {object} input household, income, extra, debt, assets, months, year
   * @returns {object} 계산 결과
   */
  function compute(input) {
    var year = Number(input.year) === 2026 ? 2026 : 2027;
    var household = clampHousehold(input.household);
    var months = clampMonths(input.months);
    var income = num(input.income);
    var extra = num(input.extra);
    var debt = num(input.debt);
    var assets = num(input.assets);

    var living = LIVING_COST[year][household];
    var need = living + extra;                    // 기준 생계비 + 추가 생계비
    var disposable = Math.max(0, income - need);  // 가용소득 (월 변제금 후보)
    var rawTotal = disposable * months;           // 보정 전 총 변제액

    var monthly = disposable;
    var total = rawTotal;
    var flags = {
      liquidation: false,   // 청산가치 보정 적용
      fullRepay: false,     // 총 채무 전액 변제
      zeroDisposable: disposable === 0 && income > 0,
      noIncome: income === 0,
      // 가용소득이 0원 → 변제계획 자체를 산정할 수 없음 (탕감률 100%가 아님)
      noPlan: disposable === 0 && debt > 0,
      assetsOverDebt: debt > 0 && assets >= debt,
      overUnsecuredLimit: debt > DEBT_LIMIT.UNSECURED
    };

    if (rawTotal >= debt && debt > 0) {
      // 채무보다 많이 갚을 수는 없음 → 전액 변제
      flags.fullRepay = true;
      total = debt;
      monthly = Math.ceil(debt / months);
    } else if (debt === 0) {
      total = 0;
      monthly = 0;
    } else if (rawTotal < assets && disposable > 0) {
      // 청산가치 보장의 원칙: 재산만큼은 갚아야 함 (가용소득이 0원이면 변제계획 자체가 성립하지 않음)
      flags.liquidation = true;
      total = assets;
      monthly = Math.ceil(assets / months);
    }

    var forgiven = Math.max(0, debt - total);
    var rate = debt > 0 ? (forgiven / debt) * 100 : 0;

    return {
      year: year,
      household: household,
      months: months,
      living: living,
      extra: extra,
      need: need,
      income: income,
      disposable: disposable,
      rawTotal: rawTotal,
      monthly: monthly,
      total: total,
      debt: debt,
      assets: assets,
      forgiven: forgiven,
      rate: rate,
      // 변제계획을 세울 수 있는지 (가용소득 > 0). 0원이면 탕감액·탕감률은 '산정 불가'.
      formable: disposable > 0,
      flags: flags
    };
  }

  /** 2026년·2027년을 같은 조건으로 계산해 비교 결과를 돌려준다. */
  function compare(input) {
    var y2027 = compute(Object.assign({}, input, { year: 2027 }));
    var y2026 = compute(Object.assign({}, input, { year: 2026 }));
    return {
      y2027: y2027,
      y2026: y2026,
      diffMonthly: y2026.monthly - y2027.monthly,
      diffTotal: y2026.total - y2027.total,
      diffLiving: y2027.living - y2026.living
    };
  }

  var api = {
    MEDIAN_INCOME: MEDIAN_INCOME,
    LIVING_COST: LIVING_COST,
    DEBT_LIMIT: DEBT_LIMIT,
    DEFAULT_INPUT: DEFAULT_INPUT,
    compute: compute,
    compare: compare,
    formatNumber: formatNumber,
    parseMoney: parseMoney
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.RehabCalc = api;

  /* ============================================================ UI layer == */
  function init() {
    var form = document.getElementById('calc-form');
    if (!form) return;

    var el = {
      income: document.getElementById('income'),
      extra: document.getElementById('extra'),
      debt: document.getElementById('debt'),
      assets: document.getElementById('assets'),
      livingNote: document.getElementById('living-note'),
      debtNote: document.getElementById('debt-note'),
      monthlyNum: document.getElementById('out-monthly-num'),
      totalLine: document.getElementById('out-total-line'),
      badges: document.getElementById('out-badges'),
      saving: document.getElementById('out-saving'),
      savingText: document.getElementById('out-saving-text'),
      forgiven: document.getElementById('out-forgiven'),
      forgivenUnit: document.getElementById('out-forgiven-unit'),
      rate: document.getElementById('out-rate'),
      rateUnit: document.getElementById('out-rate-unit'),
      rateBar: document.getElementById('out-rate-bar'),
      alerts: document.getElementById('out-alerts'),
      tLiving26: document.getElementById('t-living-26'),
      tLiving27: document.getElementById('t-living-27'),
      tLivingDiff: document.getElementById('t-living-diff'),
      tMonthly26: document.getElementById('t-monthly-26'),
      tMonthly27: document.getElementById('t-monthly-27'),
      tMonthlyDiff: document.getElementById('t-monthly-diff'),
      tTotal26: document.getElementById('t-total-26'),
      tTotal27: document.getElementById('t-total-27'),
      tTotalDiff: document.getElementById('t-total-diff')
    };

    function readHousehold() {
      var picked = form.querySelector('input[name="household"]:checked');
      return picked ? Number(picked.value) : DEFAULT_INPUT.household;
    }

    function readMonths() {
      var picked = form.querySelector('input[name="months"]:checked');
      return picked ? Number(picked.value) : DEFAULT_INPUT.months;
    }

    function readInput() {
      return {
        household: readHousehold(),
        months: readMonths(),
        income: parseMoney(el.income.value),
        extra: parseMoney(el.extra.value),
        debt: parseMoney(el.debt.value),
        assets: parseMoney(el.assets.value)
      };
    }

    function applyMoneyFormat(input) {
      if (!input) return;
      var raw = String(input.value);
      var caret = typeof input.selectionStart === 'number' ? input.selectionStart : raw.length;
      var digitsBefore = raw.slice(0, caret).replace(/[^\d]/g, '').length;
      var digits = raw.replace(/[^\d]/g, '').slice(0, 13);
      var formatted = digits ? formatNumber(Number(digits)) : '';
      if (raw === formatted) return;

      input.value = formatted;

      // 커서 위치를 숫자 개수 기준으로 복원
      if (document.activeElement === input) {
        var pos = 0;
        var seen = 0;
        while (pos < formatted.length && seen < digitsBefore) {
          if (/\d/.test(formatted.charAt(pos))) seen += 1;
          pos += 1;
        }
        try { input.setSelectionRange(pos, pos); } catch (err) { /* ignore */ }
      }
    }

    function renderAlerts(res, cmp) {
      var list = [];
      var f = res.flags;

      if (f.assetsOverDebt) {
        list.push({
          cls: 'is-danger',
          icon: '!',
          html: '<strong>보유 재산이 총 채무보다 많습니다.</strong> 재산을 처분해 갚을 수 있는 상태로 보아 개인회생 인가가 어려울 수 있습니다. 재산 평가액과 담보채무를 함께 확인하세요.'
        });
      }

      if (f.zeroDisposable) {
        list.push({
          cls: 'is-info',
          icon: 'i',
          html: '<strong>가용소득이 0원입니다.</strong> 소득이 생계비보다 적어 변제계획을 세우기 어렵습니다. 추가 생계비 인정 여부를 확인하거나 개인파산을 검토해 보세요.'
        });
      }

      if (f.noIncome) {
        list.push({
          cls: 'is-info',
          icon: 'i',
          html: '월 소득을 입력하면 계산 결과가 표시됩니다.'
        });
      }

      if (f.overUnsecuredLimit) {
        list.push({
          cls: 'is-warn',
          icon: '!',
          html: '<strong>무담보 채무 한도(10억 원)를 넘는 금액입니다.</strong> 담보부 채무는 15억 원까지 별도로 판단하므로, 무담보와 담보를 나눠서 확인하세요.'
        });
      }

      if (f.liquidation) {
        list.push({
          cls: 'is-info',
          icon: 'i',
          html: '<strong>청산가치 보정이 적용됐습니다.</strong> 총 변제액이 보유 재산보다 적어 재산만큼으로 올렸습니다. 실제 인가에서는 변제기간을 최장 5년까지 늘려 월 부담을 낮추는 방법을 검토하기도 합니다.'
        });
      }

      if (res.months === 24) {
        list.push({
          cls: 'is-info',
          icon: 'i',
          html: '<strong>24개월 단축을 가정한 결과입니다.</strong> 단축은 법원 실무준칙 대상자에 한해 검토되며, 24개월 총액이 청산가치보다 적으면 인정되기 어렵습니다.'
        });
      }

      if (res.extra > 0) {
        list.push({
          cls: 'is-warn',
          icon: '!',
          html: '추가 생계비 <strong>' + formatNumber(res.extra) + '원</strong>을 전액 인정받는다고 가정했습니다. 실제 인정 여부와 금액은 법원이 증빙자료를 보고 결정합니다.'
        });
      }

      list = list.slice(0, 3);
      if (!list.length) {
        el.alerts.innerHTML = '';
        el.alerts.hidden = true;
        return;
      }
      el.alerts.hidden = false;
      el.alerts.innerHTML = list.map(function (a) {
        return '<div class="alert ' + a.cls + '"><span class="alert-icon" aria-hidden="true">' + a.icon + '</span><span>' + a.html + '</span></div>';
      }).join('');
    }

    function renderBadges(res) {
      var items = [];
      if (res.flags.fullRepay) items.push({ cls: 'is-good', text: '채무 전액 변제' });
      if (res.flags.liquidation) items.push({ cls: 'is-warn', text: '청산가치 보정 적용' });
      if (res.months === 24) items.push({ cls: '', text: '24개월 단축 가정' });
      if (res.extra > 0) items.push({ cls: '', text: '추가 생계비 반영' });

      if (!items.length) {
        el.badges.hidden = true;
        el.badges.innerHTML = '';
        return;
      }
      el.badges.hidden = false;
      el.badges.innerHTML = items.map(function (b) {
        return '<span class="badge ' + b.cls + '">' + b.text + '</span>';
      }).join('');
    }

    function renderSaving(cmp, res) {
      var d = cmp.diffMonthly;
      var dt = cmp.diffTotal;

      // ① 가용소득이 0원이면 변제계획 자체가 서지 않는다 → '절감액'을 말할 수 없음
      if (!res.formable) {
        el.saving.className = 'saving is-none';
        if (res.flags.noIncome) {
          el.savingText.innerHTML = '월 소득을 입력하면 2026년·2027년 비교가 표시됩니다.';
          return;
        }
        var head = '월 소득이 인정 생계비 <strong>' + formatNumber(res.need) + '원</strong> 이하라 가용소득이 0원입니다.';
        if (d > 0) {
          // 2026년에는 변제금이 있었지만 2027년 기준으로는 0원이 된 경우
          el.savingText.innerHTML = head +
            ' 2026년 기준으로는 월 <strong>' + formatNumber(cmp.y2026.monthly) +
            '원</strong>을 갚는 조건이 되지만, 2027년 기준으로는 변제계획 산정이 어렵습니다.';
        } else {
          el.savingText.innerHTML = head + ' 2026·2027년 모두 변제계획 산정이 어렵습니다.';
        }
        return;
      }

      // ② 2027년 가용소득이 2026년보다 커서 월 변제금이 늘어난 경우(생계비 역전 등)
      if (d > 0) {
        el.saving.className = 'saving';
        el.savingText.innerHTML =
          '2026년 기준이면 월 <strong>' + formatNumber(cmp.y2026.monthly) + '원</strong> — 2027년에는 매달 <strong>' +
          formatNumber(d) + '원</strong>, ' + res.months + '개월 동안 <strong>총 ' +
          formatNumber(dt) + '원</strong> 적게 냅니다.';
        return;
      }

      // ③ 차이가 0인 이유를 구분해서 안내
      el.saving.className = 'saving is-none';
      if (res.flags.fullRepay) {
        el.savingText.innerHTML = '두 해 모두 채무 전액을 변제하는 조건이라 2026년과 2027년의 월 변제금 차이가 없습니다.';
      } else if (res.flags.liquidation) {
        el.savingText.innerHTML =
          '청산가치 보정으로 총 변제액이 이미 정해져 있어 2026년과 2027년의 월 변제금 차이가 없습니다.';
      } else if (res.debt === 0) {
        el.savingText.innerHTML = '채무를 입력하면 2026년·2027년 절감액을 함께 계산합니다.';
      } else {
        el.savingText.innerHTML = '2026년과 2027년의 월 변제금 차이가 없습니다.';
      }
    }

    function render() {
      var input = readInput();
      var cmp = compare(input);
      var res = cmp.y2027;

      // 숫자 출력
      el.monthlyNum.textContent = formatNumber(res.monthly);
      if (!res.formable) {
        el.totalLine.innerHTML = res.flags.noIncome
          ? '월 소득을 입력하면 변제 가능 금액을 계산합니다.'
          : '가용소득이 0원이라 변제계획 산정이 어렵습니다.';
      } else {
        el.totalLine.innerHTML = res.months + '개월 총 <strong>' + formatNumber(res.total) + '원</strong> 변제' +
          (res.flags.fullRepay ? ' · 전액 변제' : '');
      }

      // 가용소득 0원이면 탕감액·탕감률은 '산정 불가' (100% 탕감으로 오해하지 않도록)
      setUnit(el.forgivenUnit, res.formable);
      setUnit(el.rateUnit, res.formable);
      if (res.formable) {
        el.forgiven.textContent = formatNumber(res.forgiven);
        el.rate.textContent = res.rate.toFixed(1);
        el.rateBar.style.width = Math.min(100, Math.max(0, res.rate)).toFixed(1) + '%';
      } else {
        el.forgiven.textContent = '산정 불가';
        el.rate.textContent = '-';
        el.rateBar.style.width = '0%';
      }

      // 비교 표
      el.tLiving26.textContent = formatNumber(cmp.y2026.living);
      el.tLiving27.textContent = formatNumber(cmp.y2027.living);
      el.tLivingDiff.textContent = '+' + formatNumber(cmp.diffLiving);

      el.tMonthly26.textContent = formatNumber(cmp.y2026.monthly);
      el.tMonthly27.textContent = formatNumber(cmp.y2027.monthly);
      el.tMonthlyDiff.textContent = signDiff(cmp.diffMonthly);

      el.tTotal26.textContent = formatNumber(cmp.y2026.total);
      el.tTotal27.textContent = formatNumber(cmp.y2027.total);
      el.tTotalDiff.textContent = signDiff(cmp.diffTotal);

      // 안내 문구
      el.livingNote.textContent = '2027년 ' + res.household + '인 기준 생계비 ' + formatNumber(res.living) +
        '원이 적용됩니다. (2026년 ' + formatNumber(LIVING_COST[2026][res.household]) + '원)';

      if (res.debt > DEBT_LIMIT.UNSECURED) {
        el.debtNote.classList.add('is-warn');
      } else {
        el.debtNote.classList.remove('is-warn');
      }

      renderBadges(res);
      renderSaving(cmp, res);
      renderAlerts(res, cmp);
    }

    function setUnit(node, visible) {
      // 실제 DOM에서는 hidden 프로퍼티가 hidden 속성까지 반영한다.
      if (node) node.hidden = !visible;
    }

    function signDiff(v) {
      if (v > 0) return '−' + formatNumber(v);
      if (v < 0) return '+' + formatNumber(-v);
      return '0';
    }

    /* ------------------------------------------------------------ events -- */
    form.addEventListener('submit', function (e) { e.preventDefault(); });

    form.addEventListener('input', function (e) {
      if (e.target && e.target.matches && e.target.matches('input[type="text"]')) {
        applyMoneyFormat(e.target);
      }
      render();
    });

    form.addEventListener('change', render);

    // 빠른 선택 칩
    document.addEventListener('click', function (e) {
      var chip = e.target && e.target.closest ? e.target.closest('.chip') : null;
      if (!chip) return;
      var target = chip.getAttribute('data-target');
      var input = target ? document.getElementById(target) : null;
      if (!input) return;
      input.value = formatNumber(Number(chip.getAttribute('data-value')) || 0);
      render();
    });

    // 인쇄·저장
    var printBtn = document.getElementById('btn-print');
    if (printBtn) {
      printBtn.addEventListener('click', function () { global.print(); });
    }

    // 초기화
    var resetBtn = document.getElementById('btn-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        el.income.value = formatNumber(DEFAULT_INPUT.income);
        el.extra.value = formatNumber(DEFAULT_INPUT.extra);
        el.debt.value = formatNumber(DEFAULT_INPUT.debt);
        el.assets.value = formatNumber(DEFAULT_INPUT.assets);
        var hh = form.querySelector('input[name="household"][value="' + DEFAULT_INPUT.household + '"]');
        if (hh) hh.checked = true;
        var mm = form.querySelector('input[name="months"][value="' + DEFAULT_INPUT.months + '"]');
        if (mm) mm.checked = true;
        render();
        el.income.focus();
      });
    }

    render();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
