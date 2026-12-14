import Framework7 from 'framework7/lite';
import Sheet from 'framework7/components/sheet';
import VirtualList from 'framework7/components/virtual-list';
import Range from 'framework7/components/range';
import Toggle from 'framework7/components/toggle';
import Panel from 'framework7/components/panel';
import Dialog from 'framework7/components/dialog';
import Toast from 'framework7/components/toast';
import SmartSelect from 'framework7/components/smart-select';
import Searchbar from 'framework7/components/searchbar';
import Popup from 'framework7/components/popup';
import 'framework7/css';
import 'framework7/components/sheet/css';
import 'framework7/components/range/css';
import 'framework7/components/toggle/css';
import 'framework7/components/virtual-list/css';
import 'framework7/components/grid/css';
import 'framework7/components/typography/css';
import 'framework7/components/chip/css';
import 'framework7/components/panel/css';
import 'framework7/components/dialog/css';
import 'framework7/components/toast/css';
import 'framework7/components/smart-select/css';
import 'framework7/components/searchbar/css';
import 'framework7/components/popup/css';
import pool from './pool.js';
import PRESETS from './presets.json';

Framework7.use([Sheet, VirtualList, Range, Toggle, Panel, SmartSelect, Searchbar, Popup, Dialog, Toast]);

(function () {
  'use strict';


  var app = new Framework7({
    el: '#app',
    theme: 'ios',
    iosTranslucentBars: false,
    iosTranslucentModals: false,
    colors: { primary: '#17191c' }
  });
  app.enableAutoDarkMode();

  var sheet = app.sheet.create({
    el: '#sheet',
    backdrop: true,
    closeByBackdrop: true,
    swipeToClose: true,
    backdrop: true
  });

  app.searchbar.create({
    el: '#search',
    customSearch: true,
    disableButton: false,
    on: {
      search: function (sb, q) { SEARCH = (q || '').trim(); apply(true); },
      clear: function () { SEARCH = ''; apply(true); }
    }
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

  function syncFavCount() {
    var badge = document.getElementById('fav-count');
    if (!badge) return;
    badge.textContent = FAV.size;
    badge.hidden = FAV.size === 0;

    sizeNavbar();
  }

  function saveFav() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(Array.from(FAV))); } catch (e) {}
    syncFavCount();
  }

  /* ---------- favorites transfer ---------- */
  function encodeFav() {
    var s = Array.from(FAV).join(',');
    return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeFav(str) {
    var s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var txt = decodeURIComponent(escape(atob(s)));
    return txt.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function addFavs(names) {
    var n = 0;
    names.forEach(function (name) {
      if (/^[\u4e00-\u9fa5]{1,2}$/.test(name) && !FAV.has(name)) { FAV.add(name); n++; }
    });
    if (n) saveFav();
    return n;
  }

  function toast(text) {
    app.toast.create({ text: text, closeTimeout: 1500, position: 'center' }).open();
  }

  (function () {
    var m = /^#f=(.+)$/.exec(location.hash || '');
    if (!m) return;
    var names = [];
    try { names = decodeFav(m[1]); } catch (e) {}
    history.replaceState(null, '', location.pathname + location.search);
    if (!names.length) return;
    var n = addFavs(names);
    setTimeout(function () {
      renderFavList();
      app.panel.open('#fav-panel');
      toast(n ? '已导入 ' + n + ' 个收藏' : '收藏已在列表中');
    }, 400);
  })();

  function shareUrl() {
    return location.origin + location.pathname + '#f=' + encodeFav();
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, function () {
        app.dialog.alert(text, '复制失败，请手动复制');
      });
    } else {
      app.dialog.alert(text, '复制失败，请手动复制');
    }
  }  var BOOK_ORDER = ['诗经','楚辞','周易','尚書','禮記','春秋左傳','周禮','儀禮','孝經','春秋穀梁傳','論語','孟子','大學','中庸','道德經','莊子','荀子','韓非子','淮南子','列子','墨子','管子','吕氏春秋','商君書','晏子春秋','昭明文選','樂府詩集','玉臺新詠','世說新語','文心雕龍','史記','漢書','顏氏家訓','金剛經','六祖壇經','花間集','南唐二主詞','古文觀止','唐詩三百首','紅樓夢','三國演義','水滸傳','西遊記','千家詩','聲律啟蒙','宋詞三百首','全唐詩','全宋詞','元曲','納蘭詞','曹操詩','幽夢影','千字文','百家姓','三字經','弟子規','朱子家訓','增廣賢文','幼學瓊林','文字蒙求'];
  (function () {
    var seen = {};
    Object.keys(PRESETS).forEach(function (n) {
      var arr = PRESETS[n];
      for (var i = 0; i < arr.length; i++) seen[arr[i][0]] = true;
    });
    var list = BOOK_ORDER.filter(function (b) { return seen[b]; });
    Object.keys(seen).forEach(function (b) { if (BOOK_ORDER.indexOf(b) < 0) list.push(b); });
    var el = document.getElementById('src-note');
    if (el) el.textContent = list.join('、');
  })();
  /* ---------- state ---------- */
  var ST;
  function resetState() {
    ST = {
      p: { fm: true, mf: true, mm: true, sg: true },
      t1: [], t2: [],
      smin: DOMS.smin, smax: DOMS.smax,
      tmin: DOMS.tmin, tmax: DOMS.tmax,
      onlyFav: false,
      pt: -1,
      so: 0,
      ban: new Set(),
      allow: new Set(),
      g: { wood: false, fire: false, fem: false, poly: false },
      fix1: '',
      fix2: ''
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
    if (ST.pt >= 0) q.push('pt=' + ST.pt);
    if (ST.so) q.push('so=1');
    var gm = (ST.g.wood ? 1 : 0) | (ST.g.fire ? 2 : 0) | (ST.g.fem ? 4 : 0) | (ST.g.poly ? 8 : 0);
    if (gm) q.push('g=' + gm);
    if (ST.allow.size) q.push('a=' + Array.from(ST.allow).join(''));
    if (ST.fix1) q.push('f1=' + encodeURIComponent(ST.fix1));
    if (ST.fix2) q.push('f2=' + encodeURIComponent(ST.fix2));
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
    if (sp.has('g')) {
      var gm = parseInt(sp.get('g'), 10);
      if (!isNaN(gm)) {
        ST.g.wood = !!(gm & 1);
        ST.g.fire = !!(gm & 2);
        ST.g.fem = !!(gm & 4);
        ST.g.poly = !!(gm & 8);
      }
    }
    if (sp.has('a')) {
      sp.get('a').split('').forEach(function (ch) { if (BY_CHAR[ch]) ST.allow.add(ch); });
    }
    if (sp.has('pt')) { var pv = parseInt(sp.get('pt'), 10); if (pv >= 0 && pv <= 2) ST.pt = pv; }
    if (sp.get('so') === '1') ST.so = 1;
    if (sp.get('f1') && BY_CHAR[sp.get('f1')]) ST.fix1 = sp.get('f1');
    if (sp.get('f2') && BY_CHAR[sp.get('f2')]) ST.fix2 = sp.get('f2');
  }

  /* ---------- search ---------- */
  var SEARCH = '';
  var TIER = { 连用: 0, 同句: 1, 邻句: 2 };

  function matches(c, b) {
    if (!SEARCH) return true;
    var q = SEARCH.toLowerCase();
    var name = '黄' + c.c + (b ? b.c : '');
    if (name.indexOf(SEARCH) >= 0) return true;
    var py = (c.py + (b ? ' ' + b.py : '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return py.toLowerCase().indexOf(q) >= 0;
  }

  /* ---------- filter ---------- */
  function isBlocked(c) {
    if (ST.allow.has(c.c)) return false;
    if (ST.ban.has(c.c)) return true;
    if (ST.g.wood && c.el === 'm') return true;
    if (ST.g.fire && c.el === 'f') return true;
    if (ST.g.fem && c.fem) return true;
    if (ST.g.poly && c.poly) return true;
    return false;
  }

  function compute() {
    var wood = [], fire = [], i, c;
    for (i = 0; i < CHARS.length; i++) {
      c = CHARS[i];
      if (isBlocked(c)) continue;
      if (c.s < ST.smin || c.s > ST.smax) continue;
      (c.el === 'm' ? wood : fire).push(c);
    }
    function byTone(list, arr) {
      if (!arr.length) return list;
      var out = [], k;
      for (k = 0; k < list.length; k++) if (arr.indexOf(list[k].t) >= 0) out.push(list[k]);
      return out;
    }
    function pin(list, ch, el) {
      if (!ch) return list;
      var p = BY_CHAR[ch];
      return p && p.el === el ? [p] : [];
    }
    var w1 = pin(byTone(wood, ST.t1), ST.fix1, 'm');
    var w2 = pin(byTone(wood, ST.t2), ST.fix2, 'm');
    var f1 = pin(byTone(fire, ST.t1), ST.fix1, 'f');
    var f2 = pin(byTone(fire, ST.t2), ST.fix2, 'f');
    function keep(a, b) {
      if (!matches(a, b)) return false;
      var s = a.s + (b ? b.s : 0);
      if (b && (s < ST.tmin || s > ST.tmax)) return false;
      if (ST.onlyFav && !FAV.has(a.c + (b ? b.c : ''))) return false;
      if (ST.pt >= 0) {
        var pr = PRESETS[a.c + (b ? b.c : '')];
        if (!pr || TIER[pr[0][4]] > ST.pt) return false;
      }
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
    if (ST.so) {
      function pt(it) { var pr = PRESETS[it[0].c + (it[1] ? it[1].c : '')]; return pr ? TIER[pr[0][4]] : 9; }
      out.sort(function (x, y) {
        var px = pt(x), py = pt(y);
        if (px !== py) return px - py;
        if (x[2] !== y[2]) return x[2] - y[2];
        return x[3] - y[3];
      });
    } else {
      out.sort(function (x, y) {
        if (x[2] !== y[2]) return x[2] - y[2];
        return x[3] - y[3];
      });
    }
    return out;
  }

  /* ---------- result render ---------- */
  function elChips(e1, b) {
    var s = (e1 === 'm' ? '木' : '火');
    if (b) s += (b.el === 'm' ? '木' : '火');
    return '<span class="chip elchip">' + s + '</span>';
  }

  function hlQuote(text, c1, c2) {
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      out += (ch === c1 || ch === c2) ? '<b>' + ch + '</b>' : ch;
    }
    return out;
  }

  function citeTail(pr) {
    var tail = '《' + pr[0] + '》' + (pr[1] || '');
    if (pr[2]) tail += ' ' + pr[2];
    return tail;
  }

  function citeText(pr) {
    return pr[3] + ' -- ' + citeTail(pr);
  }

  function availWidth(el) {
    var w = el ? el.clientWidth : 0;
    if (!w) w = Math.min(window.innerWidth, 393);
    return w - 34;
  }

  function entryLines(pr, avail) {
    var s = citeText(pr), w = 0;
    for (var i = 0; i < s.length; i++) w += s.charCodeAt(i) > 255 ? 13 : 7;
    return w > avail ? 2 : 1;
  }

  function rowHeight(item, avail) {
    var arr = PRESETS[item[0].c + (item[1] ? item[1].c : '')];
    if (!arr) return 72;
    var h = 72;
    for (var i = 0; i < arr.length; i++) h += 4 + 18 * entryLines(arr[i], avail);
    return h;
  }

  function itemHtml(item, top, avail, alt) {
    var a = item[0], b = item[1];
    var name = a.c + (b ? b.c : '');
    var on = FAV.has(name);
    var pr = PRESETS[name];
    var cite = '';
    if (pr) {
      for (var ci = 0; ci < pr.length; ci++) {
        cite += '<div class="item-text">' + hlQuote(pr[ci][3], a.c, b ? b.c : '') + ' -- ' + citeTail(pr[ci]) + '</div>';
      }
    }
    var hh = rowHeight(item, avail);
    var sty = (top === null) ? '' : ' style="top:' + top + 'px;height:' + hh + 'px"';
    return '<li' + (alt ? ' class="row-alt"' : '') + sty + '><div class="item-content"><div class="item-inner">' +
      '<div class="item-title-row"><div class="item-title">黄' + name + '</div>' +
      '<a class="link starbtn" data-n="' + name + '" style="margin-left:auto;color:' + (on ? '#e0a13c' : '#c9ced6') + '">' + (on ? '★' : '☆') + '</a>' +
      '</div>' +
      '<div class="item-subtitle">' + a.py + (b ? ' ' + b.py : '') + elChips(a.el, b) + '<span class="chip elchip chip-stroke">' + item[3] + ' 画</span></div>' +
      cite +
      '</div></div></li>';
  }

  syncFavCount();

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
    var y = d.topPosition;
    var avail = availWidth(listEl);
    for (i = 0; i < items.length; i++) {
      h += itemHtml(items[i], y, avail, ((d.fromIndex || 0) + i) % 2 === 1);
      y += rowHeight(items[i], avail);
    }
    wrap.style.height = d.listHeight + 'px';
    wrap.innerHTML = h;
  }

  function sizeNavbar() {
    try { app.navbar.size(document.getElementById('navbar')); } catch (e) {}
  }

  function apply(resetScroll, skipUrl) {
    var items = compute();
    if (vl) vl.replaceAllItems(items);
    totalEl.textContent = '（' + items.length.toLocaleString('en-US') + '）';
    sizeNavbar();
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
    height: rowHeight,
    rowsBefore: 8,
    rowsAfter: 10,
    renderExternal: renderExternal,
  });
  totalEl.textContent = '（' + first.length.toLocaleString('en-US') + '）';
  sizeNavbar();

  function relayout() {
    sizeNavbar();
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
        else if (k === 'pt') on = +v === ST.pt;
        else if (k === 'so') on = +v === ST.so;
        else if (+v === 0) on = ST[k].length === 0;
        else on = ST[k].indexOf(+v) >= 0;
        b.classList.toggle('button-active', on);
      }
    }
  }

  /* ---------- candidate groups ---------- */
  var GROUPS = [
    { key: 'wood', test: function (c) { return c.el === 'm'; } },
    { key: 'fire', test: function (c) { return c.el === 'f'; } },
    { key: 'fem', test: function (c) { return c.fem; } },
    { key: 'poly', test: function (c) { return c.poly; } }
  ];

  function renderGroups() {
    for (var g = 0; g < GROUPS.length; g++) {
      var grp = GROUPS[g];
      var box = document.querySelector('[data-grid="' + grp.key + '"]');
      if (!box) continue;
      var h = '';
      for (var i = 0; i < CHARS.length; i++) {
        var c = CHARS[i];
        if (!grp.test(c)) continue;
        h += '<button class="button button-small ' + (isBlocked(c) ? 'button-fill' : 'button-outline') +
          '" data-c="' + c.c + '">' + c.c + '</button>';
      }
      box.innerHTML = h;
    }
    var toggles = document.querySelectorAll('[data-g]');
    for (var t = 0; t < toggles.length; t++) {
      toggles[t].checked = !!ST.g[toggles[t].getAttribute('data-g')];
    }
  }

  function updateFixLabels() {
    ['fix1', 'fix2'].forEach(function (id) {
      var sel = document.getElementById(id);
      var lab = document.getElementById(id + '-text');
      if (!sel || !lab) return;
      var opt = sel.options[sel.selectedIndex];
      lab.textContent = opt ? opt.textContent.replace(/\s+/g, ' ').trim() : '不限';
    });
  }

  function syncUI() {
    paintSegs();
    document.getElementById('onlyfav').checked = ST.onlyFav;
    document.getElementById('fix1').value = ST.fix1;
    document.getElementById('fix2').value = ST.fix2;
    updateFixLabels();
    showRange();
    if (sRange) {
      sRange.setValue([ST.smin, ST.smax]);
      tRange.setValue([ST.tmin, ST.tmax]);
    }
    renderGroups();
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
        if (k === 'pt') ST.pt = v;
        else if (k === 'so') ST.so = v;
        else if (v === 0) ST[k] = [];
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
    var gc = e.target.closest('[data-grid] .button');
    if (gc) {
      var ch = gc.getAttribute('data-c');
      var cc = BY_CHAR[ch];
      if (isBlocked(cc)) { ST.allow.add(ch); ST.ban.delete(ch); }
      else { ST.ban.add(ch); ST.allow.delete(ch); }
      renderGroups();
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
    syncFavCount();
    if (ST.onlyFav) apply(false, true);
  });

  var groupToggles = document.querySelectorAll('[data-g]');
  for (var gt = 0; gt < groupToggles.length; gt++) {
    (function (el) {
      el.addEventListener('change', function () {
        ST.g[el.getAttribute('data-g')] = el.checked;
        renderGroups();
        apply(true);
      });
    })(groupToggles[gt]);
  }

  document.getElementById('btn-clearban').addEventListener('click', function () {
    ST.ban.clear();
    ST.allow.clear();
    ST.g.wood = ST.g.fire = ST.g.fem = ST.g.poly = false;
    renderGroups();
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

  function favItem(name) {
    var a = BY_CHAR[name.charAt(0)];
    var b = name.length > 1 ? BY_CHAR[name.charAt(1)] : null;
    if (!a) return null;
    return [a, b, 0, a.s + (b ? b.s : 0)];
  }

  function renderFavList() {
    var names = Array.from(FAV);
    var html = '';
    var avail = availWidth(favListEl);
    names.forEach(function (n, idx) {
      var item = favItem(n);
      if (item) html += itemHtml(item, null, avail, idx % 2 === 1);
    });
    favListEl.innerHTML = html;
    favEmptyEl.hidden = names.length > 0;
    syncFavCount();
  }


  document.getElementById('open-fav').addEventListener('click', function () {
    app.panel.open('#fav-panel');
    requestAnimationFrame(renderFavList);
  });
  document.getElementById('fav-share').addEventListener('click', function () {
    if (!FAV.size) { toast('还没有收藏'); return; }
    copyText(shareUrl(), '链接已复制');
  });

  document.getElementById('fav-export').addEventListener('click', function () {
    if (!FAV.size) { toast('还没有收藏'); return; }
    copyText(Array.from(FAV).join('\n'), '清单已复制');
  });

  document.getElementById('fav-import').addEventListener('click', function () {
    var dlg = app.dialog.create({
      title: '导入收藏',
      content: '<div class="dialog-input-field input"><textarea class="dialog-textarea" rows="5" placeholder="粘贴分享链接，或每行一个名字"></textarea></div>',
      buttons: [
        { text: '取消' },
        {
          text: '导入',
          strong: true,
          onClick: function (dialog) {
            var txt = String(dialog.$el.find('.dialog-textarea').val() || '').trim();
            if (!txt) return;
            var names = [];
            var m = /#f=(.+)$/.exec(txt);
            if (m) {
              try { names = decodeFav(m[1]); } catch (e) { names = []; }
            } else {
              names = txt.split(/[\s,，、]+/).filter(Boolean);
            }
            var n = addFavs(names);
            renderFavList();
            apply(true);
            toast(n ? '已导入 ' + n + ' 个' : '没有新的收藏');
          }
        }
      ]
    });
    dlg.open();
  });  favListEl.addEventListener('click', function (e) {
    var b = e.target.closest('.starbtn');
    if (!b) return;
    FAV.delete(b.getAttribute('data-n'));
    saveFav();
    renderFavList();
    apply(false, true);
  });

  /* ---------- fixed character selects ---------- */
  function fillFixSelects() {
    ['fix1', 'fix2'].forEach(function (id) {
      var sel = document.getElementById(id);
      if (!sel) return;
      var h = '<option value="">不限</option>';
      ['m', 'f'].forEach(function (el) {
        h += '<optgroup label="' + (el === 'm' ? '属木' : '属火') + '">';
        for (var i = 0; i < CHARS.length; i++) {
          var c = CHARS[i];
          if (c.el !== el) continue;
          h += '<option value="' + c.c + '">' + c.c + ' ' + c.py + '</option>';
        }
        h += '</optgroup>';
      });
      sel.innerHTML = h;
    });
  }
  fillFixSelects();

  document.getElementById('fix1').addEventListener('change', function () {
    ST.fix1 = this.value;
    updateFixLabels();
    apply(true);
  });
  document.getElementById('fix2').addEventListener('change', function () {
    ST.fix2 = this.value;
    updateFixLabels();
    apply(true);
  });

  syncUI();
})();
