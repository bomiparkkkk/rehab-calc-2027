/* ==========================================================================
   테스트용 최소 DOM 스텁 (QuickJS 등 브라우저 없는 환경에서 app.js UI 코드 검증)
   app.js를 실행하기 전에 이 파일을 먼저 실행해야 한다.
   ========================================================================== */

(function () {
  'use strict';

  var store = {};

  function makeEl(id) {
    var listeners = {};
    var el = {
      id: id,
      value: '',
      textContent: '',
      innerHTML: '',
      hidden: false,
      className: '',
      style: { width: '' },
      selectionStart: 0,
      classList: {
        add: function () {},
        remove: function () {},
        contains: function () { return false; },
        toggle: function () {}
      },
      addEventListener: function (type, fn) {
        (listeners[type] = listeners[type] || []).push(fn);
      },
      dispatch: function (type, evt) {
        (listeners[type] || []).forEach(function (fn) { fn(evt || {}); });
      },
      hasListener: function (type) { return !!(listeners[type] && listeners[type].length); },
      focus: function () {},
      matches: function () { return true; },
      closest: function () { return null; },
      getAttribute: function () { return null; },
      setAttribute: function () {},
      querySelector: function () { return null; },
      querySelectorAll: function () { return []; },
      setSelectionRange: function (a, b) { el.selectionStart = a; el.selectionEnd = b; }
    };
    return el;
  }

  var docListeners = {};

  var documentStub = {
    readyState: 'complete',
    activeElement: null,
    getElementById: function (id) {
      if (!store[id]) store[id] = makeEl(id);
      return store[id];
    },
    querySelector: function () { return null; },
    addEventListener: function (type, fn) {
      (docListeners[type] = docListeners[type] || []).push(fn);
    },
    dispatch: function (type, evt) {
      (docListeners[type] || []).forEach(function (fn) { fn(evt || {}); });
    }
  };

  globalThis.__dom = { store: store, document: documentStub };
  globalThis.document = documentStub;
})();
