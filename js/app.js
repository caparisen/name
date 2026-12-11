(function () {
  'use strict';

  var ITEM_H = 74;

  var app = new Framework7({ el: '#app' });
  var sheet = app.sheet.create({
    el: '#sheet',
    backdrop: true,
    closeByBackdrop: true,
    swipeToClose: true,
  });

  var CHARS = window.POOL.map(function (r) {
    return { c: r[0], el: r[1], s: r[2], py: r[3], t: r[4], poly: !!r[5], fem: !!r[6], m: r[7] };
  });
  var BY_CHAR = {};
  CHARS.forEach(function (c) { BY_CHAR[c.c] = c; });

  /* ---------- favorites (localStorage) ---------- */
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
      t1: 0, t2: 0,
      smin: 0, smax: 0,
      tmin: 0, tmax: 0,
      noPoly: true,
      onlyFav: false,
      ban: new Set()
    };
  }

  /* ---------- url <-> state ---------- */
  function mask() {
    return (ST.p.fm ? 1 : 0) | (ST.p.mf ? 2 : 0) | (ST.p.mm ? 4 : 0) | (ST.p.sg ? 8 : 0);
  }
  function rangeStr(a, b) {
    if (!a && !b) return '';
    return (a || '') + '-' + (b || '');
  }
  function toQuery() {
    var q = [];
    if (mask() !== 15) q.push('p=' + mask());
    if (ST.t1 || ST.t2) q.push('t=' + ST.t1 + ',' + ST.t2);
    if (rangeStr(ST.smin, ST.smax)) q.push('s=' + rangeStr(ST.smin, ST.smax));
    if (rangeStr(ST.tmin, ST.tmax)) q.push('c=' + rangeStr(ST.tmin, ST.tmax));
    if (!ST.noPoly) q.push('poly=0');
    if (ST.ban.size) q.push('b=' + Array.from(ST.ban).join(''));
    return q.join('&');
  }
  function syncUrl() {
    var q = toQuery();
    var url = location.pathname + (q ? '?' + q : '');
    try {
      history.replaceState(null, '', url);
    } catch (e) {}
  }
  function intIn(v, lo, hi) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return 0;
    if (n < lo) return 0;
    if (n > hi) return hi;
    return n;
  }
  function fromQuery() {
    var sp;
    try { sp = new URLSearchParams(location.search); } catch (e) { return; }

    if (sp.has('p')) {
      var m = parseInt(sp.get('p'), 10);
      if (!isNaN(m) && m >= 0 && m <= 15) {
        ST.p.fm = !!(m & 1); ST.p.mf = !!(m & 2); ST.p.mm = !!(m & 4); ST.p.sg = !!(m & 8);
      }
    }
    if (sp.has('t')) {
      var ts = sp.get('t').split(',');
      var t1 = intIn(ts[0], 0, 4), t2 = intIn(ts[1], 0, 4);
      if (t1 >= 0 && t1 <= 4) ST.t1 = t1;
      if (t2 >= 0 && t2 <= 4) ST.t2 = t2;
    }
    if (sp.has('s')) {
      var s = sp.get('s').split('-');
      ST.smin = intIn(s[0], 1, 30);
      ST.smax = intIn(s[1], 1, 30);
    }
    if (sp.has('c')) {
      var c = sp.get('c').split('-');
      ST.tmin = intIn(c[0], 2, 40);
      ST.tmax = intIn(c[1], 2, 40);
    }
    if (sp.get('poly') === '0') ST.noPoly = false;
    if (sp.has('b')) {
      var chars = sp.get('b').split('');
      chars.forEach(function (ch) { if (BY_CHAR[ch]) ST.ban.add(ch); });
    }
  }

  /* ---------- filtering ---------- */
  function compute() {
    var ban = ST.ban, noPoly = ST.noPoly;
    var smin = ST.smin, smax = ST.smax, tmin = ST.tmin, tmax = ST.tmax;
    var wood = [], fire = [], i, c;

    for (i = 0; i < CHARS.length; i++) {
      c = CHARS[i];
      if (ban.has(c.c)) continue;
      if (noPoly && c.poly) continue;
      if (smin && c.s < smin) continue;
      if (smax && c.s > smax) continue;
      (c.el === 'm' ? wood : fire).push(c);
    }

    function byTone(list, t) {
      if (!t) return list;
      var out = [], k;
      for (k = 0; k < list.length; k++) if (list[k].t === t) out.push(list[k]);
      return out;
    }

    var w1 = byTone(wood, ST.t1), w2 = byTone(wood, ST.t2);
    var f1 = byTone(fire, ST.t1), f2 = byTone(fire, ST.t2);

    function keep(a, b) {
      var s = a.s + (b ? b.s : 0);
      if (tmin && s < tmin) return false;
      if (tmax && s > tmax) return false;
      if (ST.onlyFav && !FAV.has(a.c + (b ? b.c : ''))) return false;
      return true;
    }

    var out = [], j, a, b;
    if (ST.p.fm) {
      for (i = 0; i < f1.length; i++) {
        a = f1[i];
        for (j = 0; j < w2.length; j++) {
          b = w2[j];
          if (keep(a, b)) out.push([a, b, 0, a.s + b.s]);
        }
      }
    }
    if (ST.p.mf) {
      for (i = 0; i < w1.length; i++) {
        a = w1[i];
        for (j = 0; j < f2.length; j++) {
          b = f2[j];
          if (keep(a, b)) out.push([a, b, 1, a.s + b.s]);
        }
      }
    }
    if (ST.p.mm) {
      for (i = 0; i < w1.length; i++) {
        a = w1[i];
        for (j = 0; j < w2.length; j++) {
          b = w2[j];
          if (a !== b && keep(a, b)) out.push([a, b, 2, a.s + b.s]);
        }
      }
    }
    if (ST.p.sg) {
      for (i = 0; i < w1.length; i++) {
        a = w1[i];
        if (keep(a, null)) out.push([a, null, 3, a.s]);
      }
    }

    out.sort(function (x, y) {
      if (x[2] !== y[2]) return x[2] - y[2];
      return x[3] - y[3];
    });
    return out;
  }

  /* ---------- render ---------- */
  function tag(el) {
    return '<i class="it-tg ' + el + '">' + (el === 'm' ? '木' : '火') + '</i>';
  }
  function itemHtml(item, top) {
    var a = item[0], b = item[1];
    var name = a.c + (b ? b.c : '');
    var on = FAV.has(name);
    return '<li class="it" style="top:' + top + 'px"><div class="it-nm">' +
      '<span class="it-sn">黄</span><span class="it-gn">' + name + '</span>' +
      '<div class="it-py">' + a.py + (b ? ' ' + b.py : '') + '</div></div>' +
      '<div class="it-meta"><div class="it-tags">' + tag(a.el) + (b ? tag(b.el) : '') + '</div>' +
      '<div class="it-sk">' + item[3] + ' 画</div></div>' +
      '<button class="star' + (on ? ' on' : '') + '" data-n="' + name + '" aria-label="收藏">' + (on ? '★' : '☆') + '</button>' +
      '</li>';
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
    totalEl.textContent = items.length.toLocaleString('en-US');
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
    rowsBefore: 4,
    rowsAfter: 6,
    renderExternal: renderExternal,
  });
  totalEl.textContent = first.length.toLocaleString('en-US');
  emptyEl.hidden = first.length > 0;
  listEl.style.display = first.length ? '' : 'none';

  /* ---------- controls ---------- */
  var debounce = (function () {
    var t = null;
    return function (fn) {
      clearTimeout(t);
      t = setTimeout(fn, 160);
    };
  })();

  var gridEl = document.getElementById('grid');
  function renderGrid() {
    var h = '', i, c;
    for (i = 0; i < CHARS.length; i++) {
      c = CHARS[i];
      h += '<button class="gc ' + c.el + (ST.ban.has(c.c) ? ' off' : '') + '" data-c="' + c.c + '">' + c.c + '</button>';
    }
    gridEl.innerHTML = h;
  }

  function paintChips() {
    var nodes = document.querySelectorAll('#patterns .pchip');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].classList.toggle('on', !!ST.p[nodes[i].getAttribute('data-k')]);
    }
  }
  function paintSeg(seg, v) {
    var bs = seg.querySelectorAll('button');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', +bs[i].getAttribute('data-v') === v);
  }

  function syncUI() {
    paintChips();
    var segs = document.querySelectorAll('.tseg');
    for (var i = 0; i < segs.length; i++) paintSeg(segs[i], ST[segs[i].getAttribute('data-k')]);
    document.getElementById('smin').value = ST.smin || '';
    document.getElementById('smax').value = ST.smax || '';
    document.getElementById('tmin').value = ST.tmin || '';
    document.getElementById('tmax').value = ST.tmax || '';
    document.getElementById('nopoly').checked = ST.noPoly;
    document.getElementById('onlyfav').checked = ST.onlyFav;
    renderGrid();
  }

  document.getElementById('patterns').addEventListener('click', function (e) {
    var b = e.target.closest('.pchip');
    if (!b) return;
    var k = b.getAttribute('data-k');
    ST.p[k] = !ST.p[k];
    b.classList.toggle('on', ST.p[k]);
    apply(true);
  });

  var segs = document.querySelectorAll('.tseg');
  for (var s = 0; s < segs.length; s++) {
    (function (seg) {
      var k = seg.getAttribute('data-k');
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b) return;
        var v = +b.getAttribute('data-v');
        ST[k] = v;
        paintSeg(seg, v);
        apply(true);
      });
    })(segs[s]);
  }

  function bindNum(id, key) {
    var el = document.getElementById(id);
    el.addEventListener('input', function () {
      var v = parseInt(el.value, 10);
      ST[key] = isNaN(v) || v <= 0 ? 0 : v;
      debounce(function () { apply(true); });
    });
  }
  bindNum('smin', 'smin');
  bindNum('smax', 'smax');
  bindNum('tmin', 'tmin');
  bindNum('tmax', 'tmax');

  document.getElementById('nopoly').addEventListener('change', function (e) {
    ST.noPoly = e.target.checked;
    apply(true);
  });
  document.getElementById('onlyfav').addEventListener('change', function (e) {
    ST.onlyFav = e.target.checked;
    apply(true, true);
  });

  gridEl.addEventListener('click', function (e) {
    var b = e.target.closest('.gc');
    if (!b) return;
    var c = b.getAttribute('data-c');
    if (ST.ban.has(c)) { ST.ban.delete(c); b.classList.remove('off'); }
    else { ST.ban.add(c); b.classList.add('off'); }
    apply(true);
  });

  listEl.addEventListener('click', function (e) {
    var b = e.target.closest('.star');
    if (!b) return;
    var n = b.getAttribute('data-n');
    if (FAV.has(n)) { FAV.delete(n); b.classList.remove('on'); b.textContent = '☆'; }
    else { FAV.add(n); b.classList.add('on'); b.textContent = '★'; }
    saveFav();
    if (ST.onlyFav) apply(false, true);
  });

  document.getElementById('btn-fem').addEventListener('click', function () {
    for (var i = 0; i < CHARS.length; i++) if (CHARS[i].fem) ST.ban.add(CHARS[i].c);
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

  syncUI();
})();
