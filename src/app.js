import Framework7 from 'framework7/lite';
import Sheet from 'framework7/components/sheet';
import VirtualList from 'framework7/components/virtual-list';
import Range from 'framework7/components/range';
import Toggle from 'framework7/components/toggle';
import Panel from 'framework7/components/panel';
import 'framework7/css';
import 'framework7/components/sheet/css';
import 'framework7/components/range/css';
import 'framework7/components/toggle/css';
import 'framework7/components/virtual-list/css';
import 'framework7/components/grid/css';
import 'framework7/components/typography/css';
import 'framework7/components/panel/css';
import pool from './pool.js';

Framework7.use([Sheet, VirtualList, Range, Toggle, Panel]);

(function () {
  'use strict';

  var ITEM_H = 72;

  var app = new Framework7({
    el: '#app',
    theme: 'ios',
    iosTranslucentBars: false,
    iosTranslucentModals: false,
    colors: { primary: '#17191c' }
  });
  var sheet = app.sheet.create({
    el: '#sheet',
    backdrop: true,
    closeByBackdrop: true,
    swipeToClose: false,
  });

  var CHARS = pool.map(function (r) {
    return { c: r[0], el: r[1], s: r[2], py: r[3], t: r[4], poly: !!r[5], fem: !!r[6], m: r[7] };
  });
  var BY_CHAR = {};
  CHARS.forEach(function (c) { BY_CHAR[c.c] = c; });

  /* ---------- slider domains ---------- */
  var DOMS = { smin: 0, smax: 0, tmin: 0, tmax: 0 };
  (function () {
    var wood = [], fire = [], i, c, mn, mx, s;
    for (i = 0; i < CHARS.length; i++) (CHARS[i].el === 'm' ? wood : fire).push(CHARS[i]);
    mn = 99; mx = 0;
    for (i = 0; i < CHARS.length; i++) {
      c = CHARS[i];
      if (c.s < mn) mn = c.s;
      if (c.s > mx) mx = c.s;
    }
    DOMS.smin = mn;
    DOMS.smax = mx;
    mn = 999; mx = 0;
    function pair(a, b) { s = a.s + b.s; if (s < mn) mn = s; if (s > mx) mx = s; }
    for (i = 0; i < fire.length; i++) for (var j = 0; j < wood.length; j++) pair(fire[i], wood[j]);
    for (i = 0; i < wood.length; i++) for (var k = 0; k < wood.length; k++) if (i !== k) pair(wood[i], wood[k]);
    DOMS.tmin = mn;
    DOMS.tmax = mx;
  })();

  /* ---------- favorites ---------- */
  var FAV_KEY = 'huangname.fav.v1';
  var FAV = new Set();
  try {
    var saved = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    if (Object.prototype.toString.call(saved) === '[object Array]') {
      saved.forEach(function (n) { if (typeof n === 'string') FAV.add(n); });
    }
  } catch (e) {}

  function saveFav() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(FAV))); } catch (e) {}
  }

  /* ---------- state ---------- */
  var ST;
  function resetState() {
    ST = {
      p: { fm: true, mf: true, mm: true, sg: true },
      t1: [], t2: [],
      smin: DOMS.smin, smax: DOMS.smax,
      tmin: DOMS.tmin, tmax: DOMS.tmax,
      onlyFav: false,
      ban: new Set()
    };
  }

  /* ---------- url ---------- */
  function mask() {
    return (ST.p.fm ? 1 : 0) | (ST.p.mf ? 2 : 0) | (ST.p.mm ? 4 : 0) | (ST.p.sg ? 8 : 0);
  }
  function toQuery() {
    var q = [];
    if (mask() !== 15) q.push('p=' + mask());
    if (ST.t1.length || ST.t2.length) q.push('t=' + ST.t1.join('') + ',' + ST.t2.join(''));
    if (ST.smin !== DOMS.smin || ST.smax !== DOMS.smax) q.push('s=' + ST.smin + '-' + ST.smax);
    if (ST.tmin !== DOMS.tmin || ST.tmax !== DOMS.tmax) q.push('c=' + ST.tmin + '-' + ST.tmax);
    if (ST.ban.size) q.push('b=' + Array.from(ST.ban).join(''));
    return q.join('&');
  }
  var QKEY = 'huangname.query.v1';
  function syncUrl() {
    var q = toQuery();
    try {
      history.replaceState(null, '', location.pathname + (q ? '?' + q : ''));
      localStorage.setItem(QKEY, q);
    } catch (e) {}
  }
  function parseTones(str) {
    var out = [], i, n;
    for (i = 0; i < str.length; i++) {
      n = parseInt(str[i], 10);
      if (n >= 1 && n <= 4 && out.indexOf(n) < 0) out.push(n);
    }
    return out.sort();
  }
  function readPair(str, lo, hi) {
    var p = String(str || '').split('-');
    var a = parseInt(p[0], 10), b = parseInt(p[1], 10);
    if (isNaN(a)) a = lo;
    if (isNaN(b)) b = hi;
    a = Math.max(lo, Math.min(hi, a));
    b = Math.max(lo, Math.min(hi, b));
    if (a > b) { var t = a; a = b; b = t; }
    return [a, b];
  }
  function fromQuery() {
    var qs = location.search.slice(1);
    if (qs) {
      try { localStorage.setItem(QKEY, qs); } catch (e) {}
    } else {
      try { qs = localStorage.getItem(QKEY) || ''; } catch (e) {}
    }
    var sp;
    try { sp = new URLSearchParams(qs); } catch (e) { return; }
    if (sp.has('p')) {
      var m = parseInt(sp.get('p'), 10);
      if (!isNaN(m) && m >= 0 && m <= 15) {
        ST.p.fm = !!(m & 1); ST.p.mf = !!(m & 2); ST.p.mm = !!(m & 4); ST.p.sg = !!(m & 8);
      }
    }
    if (sp.has('t')) {
      var parts = sp.get('t').split(',');
      ST.t1 = parseTones(parts[0] || '');
      ST.t2 = parseTones(parts[1] || '');
    }
    if (sp.has('s')) {
      var s = readPair(sp.get('s'), DOMS.smin, DOMS.smax);
      ST.smin = s[0]; ST.smax = s[1];
    }
    if (sp.has('c')) {
      var c = readPair(sp.get('c'), DOMS.tmin, DOMS.tmax);
      ST.tmin = c[0]; ST.tmax = c[1];
    }
    if (sp.has('b')) {
      sp.get('b').split('').forEach(function (ch) { if (BY_CHAR[ch]) ST.ban.add(ch); });
    }
  }

  /* ---------- filter ---------- */
  function compute() {
    var ban = ST.ban;
    var wood = [], fire = [], i, c;
    for (i = 0; i < CHARS.length; i++) {
      c = CHARS[i];
      if (ban.has(c.c)) continue;
      if (c.s < ST.smin || c.s > ST.smax) continue;
      (c.el === 'm' ? wood : fire).push(c);
    }
    function byTone(list, arr) {
      if (!arr.length) return list;
      var out = [], k;
      for (k = 0; k < list.length; k++) if (arr.indexOf(list[k].t) >= 0) out.push(list[k]);
      return out;
    }
    var w1 = byTone(wood, ST.t1), w2 = byTone(wood, ST.t2);
    var f1 = byTone(fire, ST.t1), f2 = byTone(fire, ST.t2);
    function keep(a, b) {
      var s = a.s + (b ? b.s : 0);
      if (b && (s < ST.tmin || s > ST.tmax)) return false;
      if (ST.onlyFav && !FAV.has(a.c + (b ? b.c : ''))) return false;
      return true;
    }
    var out = [], j, a, b;
    if (ST.p.fm) {
      for (i = 0; i < f1.length; i++) {
        a = f1[i];
        for (j = 0; j < w2.length; j++) { b = w2[j]; if (keep(a, b)) out.push([a, b, 0, a.s + b.s]); }
      }
    }
    if (ST.p.mf) {
      for (i = 0; i < w1.length; i++) {
        a = w1[i];
        for (j = 0; j < f2.length; j++) { b = f2[j]; if (keep(a, b)) out.push([a, b, 1, a.s + b.s]); }
      }
    }
    if (ST.p.mm) {
      for (i = 0; i < w1.length; i++) {
        a = w1[i];
        for (j = 0; j < w2.length; j++) { b = w2[j]; if (a !== b && keep(a, b)) out.push([a, b, 2, a.s + b.s]); }
      }
    }
    if (ST.p.sg) {
      for (i = 0; i < w1.length; i++) { a = w1[i]; if (keep(a, null)) out.push([a, null, 3, a.s]); }
    }
    out.sort(function (x, y) {
      if (x[2] !== y[2]) return x[2] - y[2];
      return x[3] - y[3];
    });
    return out;
  }

  /* ---------- result render ---------- */
  function itemHtml(item, top) {
    var a = item[0], b = item[1];
    var name = a.c + (b ? b.c : '');
    var on = FAV.has(name);
    var el = (a.el === 'm' ? '木' : '火') + (b ? (b.el === 'm' ? '木' : '火') : '');
    return '<li style="top:' + top + 'px"><div class="item-content"><div class="item-inner">' +
      '<div class="item-title-row"><div class="item-title">黄' + name + '</div>' +
      '<div class="item-after">' + item[3] + ' 画' +
      '<a class="link starbtn" data-n="' + name + '" style="margin-left:14px;color:' + (on ? '#e0a13c' : '#c9ced6') + '">' + (on ? '★' : '☆') + '</a>' +
      '</div></div>' +
      '<div class="item-subtitle">' + a.py + (b ? ' ' + b.py : '') + ' · ' + el + '</div>' +
      '</div></div></li>';
  }

  var listEl = document.getElementById('vl');
  var totalEl = document.getElementById('total');
  var emptyEl = document.getElementById('empty');
  var contentEl = document.getElementById('content');
  var vl = null;

  function renderExternal(a, b) {
    var d = b || a;
    if (!d) return;
    var wrap = listEl.querySelector('ul');
    if (!wrap) return;
    var items = d.items || [];
    var h = '', i;
    for (i = 0; i < items.length; i++) h += itemHtml(items[i], d.topPosition + i * ITEM_H);
    wrap.style.height = d.listHeight + 'px';
    wrap.innerHTML = h;
  }

  function apply(resetScroll, skipUrl) {
    var items = compute();
    if (vl) vl.replaceAllItems(items);
    totalEl.textContent = '（' + items.length.toLocaleString('en-US') + '）';
    emptyEl.hidden = items.length > 0;
    listEl.style.display = items.length ? '' : 'none';
    if (resetScroll) {
      contentEl.scrollTop = 0;
      if (contentEl.scrollTo) contentEl.scrollTo(0, 0);
    }
    if (!skipUrl) syncUrl();
  }

  /* ---------- boot ---------- */
  resetState();
  fromQuery();
  var first = compute();
  vl = app.virtualList.create({
    el: '#vl',
    items: first,
    height: ITEM_H,
    rowsBefore: 8,
    rowsAfter: 10,
    renderExternal: renderExternal,
  });
  totalEl.textContent = '（' + first.length.toLocaleString('en-US') + '）';

  function relayout() {
    if (!vl) return;
    vl.setListSize();
    vl.update();
  }
  [0, 300, 1000].forEach(function (t) { setTimeout(relayout, t); });
  window.addEventListener('load', relayout);
  window.addEventListener('resize', relayout);
  window.addEventListener('orientationchange', function () { setTimeout(relayout, 200); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  emptyEl.hidden = first.length > 0;
  listEl.style.display = first.length ? '' : 'none';

  /* ---------- F7 range ---------- */
  var sRange = null, tRange = null;
  var rvS = document.getElementById('sv');
  var rvT = document.getElementById('tv');

  function showRange() {
    rvS.textContent = ST.smin + '–' + ST.smax;
    rvT.textContent = ST.tmin + '–' + ST.tmax;
  }

  function initRanges() {
    if (sRange) return;
    sRange = app.range.create({
      el: '#s-range',
      min: DOMS.smin, max: DOMS.smax, step: 1, dual: true,
      value: [ST.smin, ST.smax],
      on: {
        change: function (r) {
          ST.smin = r.value[0];
          ST.smax = r.value[1];
          showRange();
          apply(true);
        }
      }
    });
    tRange = app.range.create({
      el: '#t-range',
      min: DOMS.tmin, max: DOMS.tmax, step: 1, dual: true,
      value: [ST.tmin, ST.tmax],
      on: {
        change: function (r) {
          ST.tmin = r.value[0];
          ST.tmax = r.value[1];
          showRange();
          apply(true);
        }
      }
    });
  }

  /* ---------- segmented controls ---------- */
  function paintSegs() {
    var segs = document.querySelectorAll('.segmented');
    for (var s = 0; s < segs.length; s++) {
      var box = segs[s];
      var k = box.getAttribute('data-k');
      var btns = box.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var bk = b.getAttribute('data-k');
        var v = b.getAttribute('data-v');
        var on;
        if (bk) on = !!ST.p[bk];
        else if (+v === 0) on = ST[k].length === 0;
        else on = ST[k].indexOf(+v) >= 0;
        b.classList.toggle('button-active', on);
      }
    }
  }

  /* ---------- ban grid ---------- */
  var gridEl = document.getElementById('grid');
  function renderGrid() {
    var h = '', i, c, cls;
    for (i = 0; i < CHARS.length; i++) {
      c = CHARS[i];
      cls = ST.ban.has(c.c)
        ? 'button button-small button-fill'
        : 'button button-small button-outline';
      h += '<button class="' + cls + '" data-c="' + c.c + '">' + c.c + '</button>';
    }
    gridEl.innerHTML = h;
  }

  function syncUI() {
    paintSegs();
    document.getElementById('onlyfav').checked = ST.onlyFav;
    showRange();
    if (sRange) {
      sRange.setValue([ST.smin, ST.smax]);
      tRange.setValue([ST.tmin, ST.tmax]);
    }
    renderGrid();
  }

  /* ---------- events ---------- */
  document.getElementById('sheet').addEventListener('click', function (e) {
    var btn = e.target.closest('.segmented .button');
    if (btn) {
      var bk = btn.getAttribute('data-k');
      if (bk) {
        ST.p[bk] = !ST.p[bk];
      } else {
        var k = btn.closest('.segmented').getAttribute('data-k');
        var v = +btn.getAttribute('data-v');
        if (v === 0) ST[k] = [];
        else {
          var i = ST[k].indexOf(v);
          if (i >= 0) ST[k].splice(i, 1); else ST[k].push(v);
          ST[k].sort();
        }
      }
      paintSegs();
      apply(true);
      return;
    }
    var gc = e.target.closest('#grid .button');
    if (gc) {
      var c = gc.getAttribute('data-c');
      if (ST.ban.has(c)) ST.ban.delete(c); else ST.ban.add(c);
      renderGrid();
      apply(true);
    }
  });

  document.getElementById('onlyfav').addEventListener('change', function (e) {
    ST.onlyFav = e.target.checked;
    apply(true, true);
  });

  listEl.addEventListener('click', function (e) {
    var b = e.target.closest('.starbtn');
    if (!b) return;
    var n = b.getAttribute('data-n');
    if (FAV.has(n)) { FAV.delete(n); b.textContent = '☆'; b.style.color = '#c9ced6'; }
    else { FAV.add(n); b.textContent = '★'; b.style.color = '#e0a13c'; }
    saveFav();
    if (ST.onlyFav) apply(false, true);
  });

  document.getElementById('btn-fem').addEventListener('click', function () {
    for (var i = 0; i < CHARS.length; i++) if (CHARS[i].fem) ST.ban.add(CHARS[i].c);
    renderGrid();
    apply(true);
  });
  document.getElementById('btn-poly').addEventListener('click', function () {
    for (var i = 0; i < CHARS.length; i++) if (CHARS[i].poly) ST.ban.add(CHARS[i].c);
    renderGrid();
    apply(true);
  });
  document.getElementById('btn-clearban').addEventListener('click', function () {
    ST.ban.clear();
    renderGrid();
    apply(true);
  });
  document.getElementById('btn-reset').addEventListener('click', function () {
    resetState();
    syncUI();
    apply(true);
  });
  document.getElementById('open-filter').addEventListener('click', function () {
    sheet.open();
  });
  document.getElementById('btn-done').addEventListener('click', function () {
    sheet.close();
  });
  sheet.on('opened', initRanges);

  /* ---------- navbar: scroll to top ---------- */
  document.getElementById('navbar').addEventListener('click', function (e) {
    if (e.target.closest('.link')) return;
    contentEl.scrollTop = 0;
    if (contentEl.scrollTo) contentEl.scrollTo(0, 0);
  });

  /* ---------- favorites panel ---------- */
  var favListEl = document.querySelector('#fav-list ul');
  var favEmptyEl = document.getElementById('fav-empty');

  function renderFavList() {
    var names = Array.from(FAV);
    favListEl.innerHTML = names.map(function (n) {
      return '<li><div class="item-content"><div class="item-inner">' +
        '<div class="item-title">黄' + n + '</div>' +
        '<div class="item-after"><a class="link fav-del" data-n="' + n + '">移除</a></div>' +
        '</div></div></li>';
    }).join('');
    favEmptyEl.hidden = names.length > 0;
  }

  document.getElementById('open-fav').addEventListener('click', function () {
    renderFavList();
    app.panel.open('#fav-panel');
  });
  favListEl.addEventListener('click', function (e) {
    var b = e.target.closest('.fav-del');
    if (!b) return;
    FAV.delete(b.getAttribute('data-n'));
    saveFav();
    renderFavList();
    apply(false, true);
  });

  syncUI();
})();
