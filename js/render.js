/* =========================================================
   render.js — 화면 그리기
   ========================================================= */
'use strict';

var UI = {
  tab: 'main',
  ym: thisYM(),
  q: '',
  open: {},
  filter: 'all',
  lastPerson: 'jiwon',
  gauge: 'prev',
  assetTab: 'savings',
  mainView: 'expense',
  cardOpen: {},
  mpy: Number(thisYM().slice(0, 4))
};

function esc(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function shortWon(n) {
  n = num(n);
  if (Math.abs(n) >= 100000000) return (n / 100000000).toFixed(1).replace(/\.0$/, '') + '억';
  if (Math.abs(n) >= 10000) return Math.round(n / 10000) + '만';
  return comma(n);
}

/* ---------------- 뱃지 ---------------- */
function catBadge(t) {
  var c = t.type === 'expense' ? CAT_COLOR[t.cat] : (t.type === 'income' ? INC_COLOR : SAV_COLOR);
  var ic = t.type === 'expense' ? (CAT_ICON[t.cat] || '•') : (t.type === 'income' ? (INC_ICON[t.cat] || '•') : (SAV_ICON[t.cat] || '•'));
  return '<span class="pay" style="background:' + c[0] + '33;color:' + c[1] + ';border-color:' + c[0] + '88">' + ic + ' ' + esc(t.cat) + '</span>';
}
function subBadge(t) {
  if (t.type !== 'expense' || !t.sub) return '';
  var c = t.scope === 'personal' ? (PERSONAL_COLOR[t.sub] || CAT_COLOR[PERSONAL_CAT]) : (CAT_COLOR[t.cat] || CAT_COLOR[PERSONAL_CAT]);
  return '<span class="pay sbb" style="background:' + c[0] + '22;color:' + c[1] + ';border-color:' + c[0] + '66">' + esc(t.sub) + '</span>';
}
function payBadge(method) {
  var i = METHODS.indexOf(method);
  if (i < 0) i = METHODS.length - 1;
  return '<span class="pay p' + i + '">' + esc(method) + '</span>';
}

function txRow(t, opts) {
  opts = opts || {};
  var refund = isRefund(t);
  var sign = t.type === 'income' ? '+' : (t.type === 'saving' ? '−' : (refund ? '+' : '−'));
  var cls = refund ? 'expense refund' : t.type;
  var meta = md(t.date) + (t.billing && t.payYm ? ' <span class="billm">' + Number(t.payYm.slice(5, 7)) + '월 청구</span>' : '');
  var sh = isShared(t) ? '<span class="shb">공동</span>' : '<span class="pb">개인</span>';
  var memo = t.memo ? esc(t.memo) : '메모 없음';
  var card = t.type === 'expense' ? payBadge(t.method) : '';
  return '<button class="txn' + (refund ? ' isrefund' : '') + '" data-act="edit" data-id="' + esc(t.id) + '">' +
    '<div class="tl">' +
      '<div class="tcat">' + (refund ? '<span class="pay rfb">↩️ 환불</span>' : '') + catBadge(t) + subBadge(t) +
        '<span class="memo' + (t.memo ? '' : ' none') + '">' + memo + '</span></div>' +
      '<div class="tmeta">' + meta + (card ? ' · ' + card : '') + ' · ' + sh +
        (opts.showOwner && t.owner !== '부부' ? ' · ' + esc(PEOPLE[t.owner] || '') : '') + '</div>' +
    '</div>' +
    '<div class="tamt ' + cls + '">' + sign + comma(Math.abs(t.amount)) + '원</div>' +
  '</button>';
}

function totalAssetTrendChart(rows, range, curTotal) {
  var list = (rows || []).slice();
  var today = todayISO();
  if (!list.length || list[list.length - 1].d !== today) {
    list.push({ d: today, total: num(curTotal) });
  }
  var ptsRaw = [];
  if (range === 'week') {
    var byW = {};
    list.forEach(function (x) {
      var dt = new Date(x.d + 'T00:00:00');
      var day = dt.getDay() || 7;
      var mon = new Date(dt); mon.setDate(dt.getDate() - (day - 1));
      var wk = mon.toISOString().slice(0, 10);
      byW[wk] = { lb: (mon.getMonth() + 1) + '.' + pad2(mon.getDate()), d: x.d, v: num(x.total) };
    });
    ptsRaw = Object.keys(byW).sort().slice(-16).map(function (k) { return byW[k]; });
  } else if (range === 'quarter') {
    var byQ = {};
    list.forEach(function (x) {
      var y = x.d.slice(0, 4), q = Math.floor((Number(x.d.slice(5, 7)) - 1) / 3) + 1;
      var qk = y + '-Q' + q;
      byQ[qk] = { lb: y.slice(2) + ' Q' + q, d: x.d, v: num(x.total) };
    });
    ptsRaw = Object.keys(byQ).sort().slice(-12).map(function (k) { return byQ[k]; });
  } else {
    ptsRaw = list.slice(-30).map(function (x) { return { lb: x.d.slice(5).replace('-', '.'), d: x.d, v: num(x.total) }; });
  }

  var vals = ptsRaw.map(function (x) { return x.v; });
  var minV = Math.min.apply(null, vals), maxV = Math.max.apply(null, vals);
  var span = Math.max(1, maxV - minV);
  var W = 300, H = 76, padX = 14, padY = 12;
  var pts = ptsRaw.map(function (x, idx) {
    var px = ptsRaw.length === 1 ? W / 2 : padX + (idx / (ptsRaw.length - 1)) * (W - padX * 2);
    var py = ptsRaw.length === 1 ? H / 2 : padY + (1 - (x.v - minV) / span) * (H - padY * 2);
    return { x: Number(px.toFixed(1)), y: Number(py.toFixed(1)), lb: x.lb, d: x.d, v: x.v };
  });
  var poly = pts.map(function (p) { return p.x + ',' + p.y; }).join(' ');
  var area = pts.length > 1 ? ('M' + pts[0].x + ',' + H + ' ' + pts.map(function (p) { return 'L' + p.x + ',' + p.y; }).join(' ') + ' L' + pts[pts.length - 1].x + ',' + H + ' Z') : '';
  var first = pts[0], last = pts[pts.length - 1];
  var rTabs = [{ k: 'day', lb: '일별' }, { k: 'week', lb: '주별' }, { k: 'quarter', lb: '분기별' }];

  return '<section class="cardbox" style="margin-bottom:12px">' +
    '<div class="cbhead" style="justify-content:space-between;gap:8px"><span class="nm">📈 모은 금액 추이</span>' +
      '<div style="margin-left:auto;display:inline-flex;gap:4px;background:#F5EFE9;padding:3px;border-radius:11px">' + rTabs.map(function (t) {
        var on = range === t.k;
        return '<button data-act="asset-range" data-v="' + t.k + '" style="margin-left:0;border:0;border-radius:8px;padding:5px 11px;font-size:11px;font-weight:800;cursor:pointer;background:' + (on ? '#fff' : 'transparent') + ';color:' + (on ? '#2D241E' : '#8A7E75') + ';box-shadow:' + (on ? '0 1px 3px rgba(0,0,0,.08)' : 'none') + '">' + t.lb + '</button>';
      }).join('') + '</div></div>' +
    chartSvg(pts, W, H, '#5C8A55', range, area, poly) +
    '<div class="mnote" style="display:flex;justify-content:space-between;margin-top:2px">' +
      '<span>' + esc(first.lb) + '</span>' +
      '<span>최저 ' + shortWon(minV) + ' · 최고 ' + shortWon(maxV) + '</span>' +
      '<span>최근 ' + comma(last.v) + '원</span>' +
    '</div>' +
  '</section>';
}

function assetLineChart(rows, title, stroke) {
  if (!rows || !rows.length) {
    return '<div class="cc" style="margin-bottom:10px;background:#FFFBF6"><div class="cch"><b>📉 ' + esc(title) + '</b><span class="cd">평일 16:00 자동 기록</span></div>' +
      '<div class="mnote">오늘부터 평일 장 마감마다 일일 변동 그래프가 그려져요.</div></div>';
  }
  var list = rows.slice(-30);
  var vals = list.map(function (x) { return num(x.value); });
  var minV = Math.min.apply(null, vals), maxV = Math.max.apply(null, vals);
  var span = Math.max(1, maxV - minV);
  var W = 300, H = 76, padX = 14, padY = 12;
  var pts = list.map(function (x, idx) {
    var px = list.length === 1 ? W / 2 : padX + (idx / (list.length - 1)) * (W - padX * 2);
    var py = list.length === 1 ? H / 2 : padY + (1 - (num(x.value) - minV) / span) * (H - padY * 2);
    return { x: Number(px.toFixed(1)), y: Number(py.toFixed(1)), d: x.d, v: num(x.value), r: num(x.rate) };
  });
  var poly = pts.map(function (p) { return p.x + ',' + p.y; }).join(' ');
  var area = pts.length > 1 ? ('M' + pts[0].x + ',' + H + ' ' + pts.map(function (p) { return 'L' + p.x + ',' + p.y; }).join(' ') + ' L' + pts[pts.length - 1].x + ',' + H + ' Z') : '';
  var last = pts[pts.length - 1];
  var first = pts[0];
  return '<div class="cc" style="margin-bottom:10px;background:#FFFBF6">' +
    '<div class="cch"><b>📉 ' + esc(title) + '</b><span class="cd">' + last.d.slice(5).replace('-', '.') + ' · ' + comma(last.v) + '원 (' + (last.r >= 0 ? '+' : '') + last.r.toFixed(2) + '%)</span></div>' +
    chartSvg(pts, W, H, stroke, 'day', area, poly) +
    '<div class="mnote" style="display:flex;justify-content:space-between;margin-top:2px">' +
      '<span>시작 ' + first.d.slice(5).replace('-', '.') + '</span>' +
      '<span>최저 ' + comma(minV) + ' · 최고 ' + comma(maxV) + '</span>' +
      '<span>최근 ' + last.d.slice(5).replace('-', '.') + '</span>' +
    '</div>' +
  '</div>';
}

/* ---------------- 그래프 추이 점 터치 · 클릭 툴팁 ----------------
   부부 탭 추이 그래프의 점(일별 기록)을 손가락으로 누르면
   그 날짜와 금액을 바로 볼 수 있게 한다. (아이폰 세로 스크롤은 그대로) */
var CHART_WD = ['일', '월', '화', '수', '목', '금', '토'];
var chartTipEl = null;
var chartTipDot = null;
var chartPtrId = null;

function chartSvg(pts, W, H, stroke, range, area, poly) {
  return '<svg class="trendsvg" viewBox="0 0 ' + W + ' ' + H + '" data-col="' + stroke + '" data-range="' + (range || 'day') + '"' +
    ' style="width:100%;height:86px;display:block;overflow:visible;touch-action:pan-y;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none">' +
    '<rect class="chit" x="0" y="0" width="' + W + '" height="' + H + '" fill="transparent" pointer-events="all"></rect>' +
    '<line class="cguide" x1="0" y1="0" x2="0" y2="' + H + '" stroke="' + stroke + '" stroke-width="1" stroke-dasharray="2 3" visibility="hidden"></line>' +
    '<line x1="0" y1="' + (H / 2) + '" x2="' + W + '" y2="' + (H / 2) + '" stroke="#EFE6DC" stroke-dasharray="3 3"></line>' +
    (area ? '<path d="' + area + '" fill="' + stroke + '18"></path>' : '') +
    (poly ? '<polyline fill="none" stroke="' + stroke + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" points="' + poly + '"></polyline>' : '') +
    chartDots(pts, stroke) +
    '</svg>';
}

function chartDots(pts, stroke) {
  return (pts || []).map(function (p, i) {
    var hasR = (p.r !== undefined && p.r !== null && p.r !== '' && isFinite(Number(p.r)));
    return '<circle class="cpt" data-i="' + i + '" data-x="' + p.x + '" data-y="' + p.y + '"' +
      ' data-d="' + esc(p.d || '') + '" data-v="' + num(p.v) + '"' + (hasR ? ' data-r="' + Number(p.r) + '"' : '') +
      ' cx="' + p.x + '" cy="' + p.y + '" r="3" fill="#fff" stroke="' + stroke + '" stroke-width="2"' +
      ' style="cursor:pointer"></circle>';
  }).join('');
}

function chartDateLabel(iso) {
  var s = String(iso || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7)), d = Number(s.slice(8, 10));
  var wd = CHART_WD[new Date(y, m - 1, d).getDay()] || '';
  return (y === new Date().getFullYear() ? '' : y + '년 ') + m + '월 ' + d + '일' + (wd ? ' (' + wd + ')' : '');
}

function chartTipNode() {
  if (chartTipEl && chartTipEl.parentNode) return chartTipEl;
  chartTipEl = document.createElement('div');
  chartTipEl.className = 'pttip';
  chartTipEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(chartTipEl);
  return chartTipEl;
}

function chartHideTip() {
  if (chartTipEl) {
    chartTipEl.hidden = true;
    chartTipEl.className = 'pttip';
    chartTipEl.style.visibility = 'hidden';
  }
  chartTipDot = null;
}

function chartReset(svg) {
  if (!svg) return;
  var col = svg.getAttribute('data-col') || '#5C8A55';
  var dots = svg.querySelectorAll('.cpt');
  for (var i = 0; i < dots.length; i++) {
    dots[i].setAttribute('r', '3');
    dots[i].setAttribute('fill', '#fff');
    dots[i].setAttribute('stroke', col);
    dots[i].setAttribute('stroke-width', '2');
  }
  var g = svg.querySelector('.cguide');
  if (g) g.setAttribute('visibility', 'hidden');
}

function chartResetAll() {
  var svgs = document.querySelectorAll('svg.trendsvg');
  for (var i = 0; i < svgs.length; i++) chartReset(svgs[i]);
  chartTipDot = null;
}

function chartDismiss() {
  chartHideTip();
  chartResetAll();
}

/* 화면 좌표 → 그래프 안쪽 좌표 (viewBox 기준) */
function chartViewX(svg, clientX, clientY) {
  try {
    if (svg.getScreenCTM && svg.createSVGPoint) {
      var ctm = svg.getScreenCTM();
      if (ctm) {
        var pt = svg.createSVGPoint();
        pt.x = clientX; pt.y = clientY;
        var out = pt.matrixTransform(ctm.inverse());
        if (isFinite(out.x)) return out.x;
      }
    }
  } catch (e) {}
  var vb = String(svg.getAttribute('viewBox') || '0 0 300 76').split(/[\s,]+/);
  var vw = num(vb[2]) || 300, vh = num(vb[3]) || 76;
  var r = svg.getBoundingClientRect();
  var scale = Math.min(r.width / vw, r.height / vh) || 1;
  var offX = (r.width - vw * scale) / 2;
  return (clientX - r.left - offX) / scale;
}

/* 손가락 위치에서 가장 가까운 점 (가로 거리 기준 — 세로로는 넉넉하게) */
function chartNearest(svg, clientX, clientY) {
  if (!svg) return null;
  var dots = svg.querySelectorAll('.cpt');
  if (!dots.length) return null;
  var vx = chartViewX(svg, clientX, clientY);
  var best = null, bd = Infinity;
  for (var i = 0; i < dots.length; i++) {
    var x = num(dots[i].getAttribute('data-x'));
    var dist = Math.abs(x - vx);
    if (dist < bd) { bd = dist; best = dots[i]; }
  }
  return best;
}

function chartSelect(dot) {
  if (!dot) return;
  if (chartTipDot === dot) return;
  var svg = dot.ownerSVGElement || (dot.parentNode && dot.parentNode.ownerSVGElement) || dot.parentNode;
  if (!svg) return;
  chartReset(svg);
  var col = svg.getAttribute('data-col') || '#5C8A55';
  dot.setAttribute('r', '5.6');
  dot.setAttribute('fill', col);
  dot.setAttribute('stroke', '#fff');
  dot.setAttribute('stroke-width', '2.4');
  var g = svg.querySelector('.cguide');
  if (g) {
    var vb = String(svg.getAttribute('viewBox') || '0 0 300 76').split(/[\s,]+/);
    var H = num(vb[3]) || 76;
    var px = num(dot.getAttribute('data-x')), py = num(dot.getAttribute('data-y'));
    g.setAttribute('x1', px); g.setAttribute('x2', px);
    g.setAttribute('y1', Math.max(0, py)); g.setAttribute('y2', H);
    g.setAttribute('stroke', col);
    g.setAttribute('visibility', 'visible');
  }
  chartTipDot = dot;
  chartShowTip(svg, dot);
}

function chartShowTip(svg, dot) {
  var el = chartTipNode();
  var range = svg.getAttribute('data-range') || 'day';
  var tag = range === 'week' ? '주별' : (range === 'quarter' ? '분기별' : '');
  var rRaw = dot.getAttribute('data-r');
  var html = '<i class="dt">' + esc(chartDateLabel(dot.getAttribute('data-d'))) + (tag ? ' · ' + tag : '') + '</i>' +
    '<b>' + comma(num(dot.getAttribute('data-v'))) + '원</b>';
  if (rRaw !== null && rRaw !== '' && isFinite(Number(rRaw))) {
    var r = Number(rRaw);
    html += '<span class="rt" style="color:' + (r >= 0 ? '#9AD79A' : '#FFB1A4') + '">' + (r >= 0 ? '+' : '') + r.toFixed(2) + '%</span>';
  }
  el.innerHTML = html;
  el.className = 'pttip';
  el.hidden = false;
  el.style.visibility = 'hidden';
  el.style.left = '0px';
  el.style.top = '0px';
  el.style.transform = 'translate(-50%,-100%)';

  var dr = dot.getBoundingClientRect();
  var cx = dr.left + dr.width / 2;
  var cy = dr.top + dr.height / 2;
  var vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 360;
  var vh = window.innerHeight || (document.documentElement && document.documentElement.clientHeight) || 640;
  var tw = el.offsetWidth || 120;
  var th = el.offsetHeight || 46;
  var below = (cy - th - 16) < 8;
  var left = cx;
  var top = below ? (cy + 14) : (cy - 12);
  var half = tw / 2 + 8;
  if (left - half < 0) left = half;
  if (left + half > vw) left = vw - half;
  if (below) top = Math.min(top, vh - th - 8);
  el.style.left = Math.round(left) + 'px';
  el.style.top = Math.round(top) + 'px';
  el.style.transform = 'translate(-50%,' + (below ? '0' : '-100%') + ')';
  el.className = 'pttip' + (below ? ' below' : '');
  el.style.visibility = 'visible';
}

function chartSvgOf(e) {
  var t = e && e.target;
  if (!t) return null;
  if (t.closest) return t.closest('svg.trendsvg');
  return null;
}

function chartPointerDown(e) {
  var svg = chartSvgOf(e);
  if (!svg) { chartDismiss(); return; }
  chartPtrId = (e.pointerId === undefined ? null : e.pointerId);
  chartSelect(chartNearest(svg, e.clientX, e.clientY));
}

function chartPointerMove(e) {
  var svg = chartSvgOf(e);
  if (!svg) return;
  if (chartPtrId !== null && e.pointerId !== undefined && e.pointerId !== chartPtrId) return;
  chartSelect(chartNearest(svg, e.clientX, e.clientY));
}

function chartPointerEnd() { chartPtrId = null; }

function chartTouchStart(e) {
  var t = e.touches && e.touches[0];
  var svg = chartSvgOf(e);
  if (!t || !svg) { chartDismiss(); return; }
  chartSelect(chartNearest(svg, t.clientX, t.clientY));
}
function chartTouchMove(e) {
  var t = e.touches && e.touches[0];
  var svg = chartSvgOf(e);
  if (!t || !svg) return;
  chartSelect(chartNearest(svg, t.clientX, t.clientY));
}

(function chartBind() {
  if (typeof document === 'undefined' || !document.addEventListener) return;
  if (typeof window !== 'undefined' && window.PointerEvent) {
    document.addEventListener('pointerdown', chartPointerDown, { passive: true });
    document.addEventListener('pointermove', chartPointerMove, { passive: true });
    document.addEventListener('pointerup', chartPointerEnd, { passive: true });
    document.addEventListener('pointercancel', chartPointerEnd, { passive: true });
  } else {
    document.addEventListener('touchstart', chartTouchStart, { passive: true });
    document.addEventListener('touchmove', chartTouchMove, { passive: true });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('scroll', chartDismiss, true);
    window.addEventListener('resize', chartDismiss);
  }
})();

function emptyBox(title, desc, acts) {
  return '<div class="empty"><span class="big">🐷</span><h3>' + esc(title) + '</h3><p>' + desc + '</p>' +
    '<div class="acts">' + (acts || '') + '</div></div>';
}

/* ---------------- 헤더/탭 금액 ---------------- */
function renderChrome() {
  var ym = UI.ym;
  var all = monthTxns(ym), sh = all.filter(isShared);
  document.getElementById('monthBtn').textContent = ymShort(ym);
  document.getElementById('subMonth').textContent = ymLabel(ym);
  document.getElementById('subRoom').textContent = '부부 공유';
  document.getElementById('subRoom').title = '방 코드: ' + roomId;
  ['main', 'couple', 'jehun', 'jiwon'].forEach(function (k) {
    var el = document.getElementById('tabAmt' + k.charAt(0).toUpperCase() + k.slice(1));
    if (!el) return;
    var v = 0;
    if (k === 'main' || k === 'couple') {
      el.textContent = '';
      return;
    }
    creditCardsOf(k).forEach(function (c) { v += cardUsageByPayMonth(c.name, ym).used; });
    el.textContent = v ? shortWon(v) : '';
  });
  var tabs = document.querySelectorAll('.tab');
  for (var i = 0; i < tabs.length; i++) {
    tabs[i].classList.toggle('on', tabs[i].getAttribute('data-tab') === UI.tab);
  }
  document.getElementById('searchBtn').classList.toggle('on', !!UI.q);
}

function searchBanner(n, scope) {
  return '<div class="srchline">🔍 <b>' + esc(UI.q) + '</b> 검색 결과 ' + n + '건 <span style="color:#B6A9A0">· ' + esc(scope) + '</span>' +
    '<button data-act="search-clear">지우기</button></div>';
}

/* ---------------- 공통 조각 ---------------- */
function miniGauge(label, used, limit) {
  var r = limit > 0 ? (used / limit) * 100 : 0;
  var cls = r >= 100 ? 'crit' : (r >= 80 ? 'warn' : '');
  var h = '<div class="mg"><div class="mgl"><span class="k">' + esc(label) + '</span>';
  if (limit > 0) {
    h += '<b>' + comma(used) + '</b><i>/ ' + comma(limit) + '</i><em class="' + cls + '">' + pct(r) + '</em>';
  } else {
    h += '<b>' + comma(used) + '</b><i>한도 미설정</i><em class="none">—</em>';
  }
  h += '</div><div class="mtrack"><div class="mfill ' + cls + '" style="width:' + clamp(r, 0, 100) + '%"></div></div></div>';
  return h;
}

function subRows(list, cat, colorFor) {
  var subs = SUBCATS[cat] || [];
  if (!subs.length) return '';
  var totals = subTotals(list, cat);
  var sum = 0;
  subs.forEach(function (s) { sum += totals[s] || 0; });
  return '<div class="sublist">' + subs.map(function (s) {
    var v = totals[s] || 0;
    var share = sum > 0 ? (v / sum) * 100 : 0;
    var col = colorFor ? colorFor(s) : (CAT_COLOR[cat] || CAT_COLOR[PERSONAL_CAT]);
    return '<div class="subrow' + (v ? '' : ' zero') + '">' +
      '<span class="sn">' + esc(s) + '</span>' +
      '<span class="sb"><i style="width:' + clamp(share, 0, 100) + '%;background:linear-gradient(90deg,' + col[0] + ',' + col[1] + ')"></i></span>' +
      '<b>' + comma(v) + '원</b></div>';
  }).join('') + '</div>';
}

/* ---------------- 메인 ---------------- */
function viewMain() {
  var ym = UI.ym;
  var all = monthTxns(ym);
  var sh = all.filter(isShared);
  /* 💸 지출 총액·비율·남은 예산·분류별 지출 합계: 체험단(EXCLUDE_TOTAL_CATS)은 빼고 계산 */
  var exp = sumExpenseTotal(sh), inc = sumOf(sh, 'income'), sav = sumOf(sh, 'saving');
  var free = inc - exp - sav;
  var b = DB.settings.budget;
  var prevYM = shiftYM(ym, -1);
  var prevInc = sumOf(sharedTxns(prevYM), 'income');
  var fallback = num(b.fallback);
  var base, baseName, zeroGuide = false;
  if (UI.gauge === 'budget') {
    base = num(b.total);
    baseName = '설정 월 예산';
  } else if (UI.gauge === 'income') {
    base = inc;
    baseName = '이번 달 수입';
  } else {
    base = prevInc;
    baseName = ymLabel(prevYM) + ' 전체 수입';
    if (prevInc <= 0) {
      if (fallback > 0) { base = fallback; baseName = '임시 기준 예산 · 전달 수입 없음'; }
      else zeroGuide = true;
    }
  }
  var ratio = base > 0 ? (exp / base) * 100 : 0;
  var cls = ratio >= 100 ? 'crit' : (ratio >= 80 ? 'warn' : '');
  var fillW = clamp(ratio, 0, 100);
  var rest = base - exp;

  var html = '';

  /* 맨 위: 지출 · 수입 · 저축 1:1:1 요약 카드 (누르면 아래 상세 전환) */
  var mv = UI.mainView || 'expense';
  var incMap = sumByTypeCat(sh, 'income');
  var savMap = sumByTypeCat(sh, 'saving');
  var expTop = ['식비', '교통비', '생활비', '육아', '고정비'].map(function (c) { return { c: c, v: sumCat(sh, c) }; });
  var selCss = 'border:1.5px solid #E07A5F;background:#FFF9F5;box-shadow:0 2px 8px rgba(224,122,95,.12);';
  html += '<section class="sec" style="margin-top:4px"><div class="sumgrid" style="grid-template-columns:1fr 1fr 1fr;gap:6px">';
  html += '<button class="sumcard" data-act="main-view" data-v="expense" style="padding:10px 8px;text-align:left;cursor:pointer;' + (mv === 'expense' ? selCss : '') + '"><h3 style="font-size:11px;display:flex;flex-direction:column;gap:2px"><span>💸 지출' + (base > 0 ? ' <em style="font-style:normal;font-weight:500;color:#8A7E75">(' + pct(ratio) + ')</em>' : '') + '</span><span class="tot" style="font-size:12px">' + comma(exp) + '원</span></h3>';
  expTop.forEach(function (x) {
    html += '<div class="srow' + (x.v ? '' : ' zero') + '" style="font-size:10px;padding:2px 0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.c) + '</span><b>' + comma(x.v) + '</b></div>';
  });
  html += '</button>';
  html += '<button class="sumcard" data-act="main-view" data-v="income" style="padding:10px 8px;text-align:left;cursor:pointer;' + (mv === 'income' ? selCss : '') + '"><h3 style="font-size:11px;display:flex;flex-direction:column;gap:2px"><span>💰 수입</span><span class="tot" style="font-size:12px">' + comma(inc) + '원</span></h3>';
  INC_CATS.forEach(function (c) {
    var lb = c === '상여금' ? '상여' : (c === '기타수입' ? '기타' : c);
    html += '<div class="srow' + (incMap[c] ? '' : ' zero') + '" style="font-size:10px;padding:2px 0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(lb) + '</span><b>' + comma(incMap[c]) + '</b></div>';
  });
  html += '</button>';
  html += '<button class="sumcard" data-act="main-view" data-v="saving" style="padding:10px 8px;text-align:left;cursor:pointer;' + (mv === 'saving' ? selCss : '') + '"><h3 style="font-size:11px;display:flex;flex-direction:column;gap:2px"><span>🏦 저축</span><span class="tot" style="font-size:12px">' + comma(sav) + '원</span></h3>';
  SAV_CATS.forEach(function (c) {
    html += '<div class="srow' + (savMap[c] ? '' : ' zero') + '" style="font-size:10px;padding:2px 0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(c) + '</span><b>' + comma(savMap[c]) + '</b></div>';
  });
  html += '</button></div></section>';

  /* 간편 입력 (지출 · 수입 · 저축 1:1:1 비율) */
  html += '<div class="quickrow" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">' +
    '<button class="quickadd" data-act="quick-add" style="flex:none;width:100%;justify-content:center;padding:12px 6px;font-size:13px"><span style="display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;border-radius:4px;background:#E04F44;color:#fff;font-weight:900;font-size:13px;line-height:1;margin-right:4px">−</span>지출</button>' +
    '<button class="quickghost" data-act="quick-income" style="flex:none;width:100%;justify-content:center;padding:12px 6px;font-size:13px">💰 수입</button>' +
    '<button class="quickghost" data-act="quick-saving" style="flex:none;width:100%;justify-content:center;padding:12px 6px;font-size:13px">🏦 저축</button>' +
  '</div>';

  /* 검색 결과 */
  if (UI.q) {
    var hits = sh.filter(function (t) { return matchesQuery(t, UI.q); });
    html += '<div class="sec">' + searchBanner(hits.length, '부부 공동') +
      (hits.length ? '<div class="catblock" style="padding:2px 12px">' + sortTxns(hits).map(function (t) { return txRow(t); }).join('') + '</div>'
        : '<div class="catblock" style="padding:14px 12px;text-align:center;color:#B6A9A0;font-size:12px">이번 달 공동 내역에 없어요</div>') +
      '</div>';
  }

  /* 빈 상태 */
  if (!all.length && !UI.q) {
    html += '<div class="sec">' + emptyBox('아직 기록이 없어요',
      '아래 <b>➕ 지출 입력</b>으로 첫 기록을 남겨 보세요.<br>부부가 같은 방을 쓰면 실시간으로 함께 보여요.',
      '<button class="p1" data-act="quick-add">➕ 첫 지출 기록</button><button class="p2" data-act="sample">예시로 둘러보기</button>') + '</div>';
  }

  if (mv === 'income' || mv === 'saving') {
    var mType = mv;
    var mRows = sortTxns(sh.filter(function (t) { return t.type === mType; }));
    var mTitle = mType === 'income' ? '💰 이번 달 수입 상세' : '🏦 이번 달 저축 상세';
    var mSum = mType === 'income' ? inc : sav;
    html += '<section class="sec"><div class="sechead"><span class="dot"></span><span class="t">' + mTitle + '</span>' +
      '<span class="c">합계 <b>' + comma(mSum) + '원</b></span></div>';
    html += '<div class="catblock" style="padding:6px 12px">';
    if (mRows.length) {
      html += '<div class="txns">' + mRows.map(function (t) { return txRow(t); }).join('') + '</div>';
    } else {
      html += '<div class="catempty" style="padding:16px 0">이번 달 ' + (mType === 'income' ? '수입' : '저축') + ' 내역이 없어요</div>';
    }
    html += '<button class="widebtn solid" style="margin:8px 0 6px;padding:9px" data-act="' + (mType === 'income' ? 'quick-income' : 'quick-saving') + '">＋ ' + (mType === 'income' ? '수입' : '저축') + ' 기록</button>';
    html += '</div></section>';
  } else {
  /* 중분류 게이지 (부부 공동 · 순서 고정) */
  html += '<section class="sec"><div class="sechead"><span class="dot"></span><span class="t">분류별 지출</span>' +
    '<span class="c">부부 공동 · 합계 <b>' + comma(exp) + '원</b></span></div>';
  EXP_CATS.forEach(function (cat) {
    var spent = sumCat(sh, cat);
    var bud = num(b.cats[cat]);
    var r = bud > 0 ? (spent / bud) * 100 : 0;
    var cc = r >= 100 ? 'crit' : (r >= 80 ? 'warn' : '');
    var col = CAT_COLOR[cat];
    var isOpen = !!UI.open[cat];
    var subs = SUBCATS[cat] || [];
    var noGauge = !!NO_GAUGE_CATS[cat];
    html += '<div class="catblock' + (isOpen ? ' open' : '') + (noGauge ? ' nogauge' : '') + '">';
    html += '<button class="catbtn" data-act="toggle-cat" data-cat="' + esc(cat) + '">' +
      '<span class="ic" style="background:' + col[0] + '40;color:' + col[1] + '">' + CAT_ICON[cat] + '</span>' +
      '<span class="nm">' + esc(cat) + '</span>' +
      (subs.length ? '<span class="nsub">' + subs.length + '개</span>' : '') +
      (EXCLUDE_TOTAL_CATS[cat] ? '<span class="excl">총지출 제외</span>' : '') +
      '<span class="num"><b>' + comma(spent) + '</b>원' + (!noGauge && bud > 0 ? ' / ' + comma(bud) : '') + '</span>' +
      '<span class="chev">' + (isOpen ? '▲' : '▼') + '</span></button>';
    if (!noGauge) {
      html += '<div class="catbar"><div class="track"><div class="fill" style="width:' + (bud > 0 ? clamp(r, 0, 100) : 0) + '%;background:linear-gradient(90deg,' + col[0] + ',' + col[1] + ')"></div></div>' +
        '<div class="catnote"><span>' + (bud > 0 ? pct(r) + (r >= 100 ? ' · 초과 ' + comma(spent - bud) + '원' : ' · 남은 ' + comma(bud - spent) + '원') : '예산 미설정') + '</span>' +
        '<span>' + (exp > 0 ? '지출의 ' + pct((spent / exp) * 100) : '') + '</span></div></div>';
    }

    if (isOpen) {
      var rows = sh.filter(function (t) { return t.type === 'expense' && t.cat === cat; });
      var msums = activeMethods(sh, cat);
      html += '<div class="catd">';
      if (subs.length) {
        html += '<div class="labline">소분류</div>' + subRows(sh, cat);
      }
      if (msums.length) {
        html += '<div class="labline">결제수단</div><div class="msums">' + msums.map(function (x) {
          var i = METHODS.indexOf(x.m); if (i < 0) i = METHODS.length - 1;
          return '<span class="pay p' + i + '" style="font-size:10px;padding:3px 8px">' + esc(x.m) + ' ' + comma(x.v) + '원</span>';
        }).join('') + '</div>';
      }
      if (rows.length) {
        html += '<div class="txns">' + sortTxns(rows).map(function (t) { return txRow(t); }).join('') + '</div>';
      } else {
        html += '<div class="catempty">이 분류에 아직 내역이 없어요</div>';
      }
      html += '<button class="widebtn solid" style="margin-top:8px;padding:9px" data-act="add-cat" data-cat="' + esc(cat) + '">＋ ' + esc(cat) + ' 지출 기록</button>';
      html += '</div>';
    }
    html += '</div>';
  });
  html += '</section>';
  }

  /* 수입 · 저축 요약은 상단 지출·수입·저축 1:1:1 카드로 이동됨 */

  /* 펀드·적금 카드는 부부 탭 자산 상세 관리로 일원화 */

  html += '<p class="hint">중분류를 누르면 <b>소분류 소계 · 결제수단별 합계 · 내역</b>이 펼쳐져요. 금액을 누르면 수정할 수 있어요. 개인지출은 이 게이지에 들어가지 않아요. 🎁 <b>체험단</b>은 따로 모아 보여 주고 <b>총지출·남은 예산에는 합산하지 않아요</b>(카드 청구액에는 포함).</p>';
  return html;
}

/* ---------------- 부부 ---------------- */
function viewCouple() {
  var ym = UI.ym;
  var sh = sharedTxns(ym);
  /* 총지출 기준(체험단 제외) — 정산 카드 사용액은 settlement() 안에서 따로 계산 */
  var exp = sumExpenseTotal(sh), inc = sumOf(sh, 'income'), sav = sumOf(sh, 'saving');
  var st = settlement(ym);
  var html = '';

  /* 현재 모은 금액 (적금 / 펀드 / 연금저축 / 군인공제회 / 비상금) */
  var as = calcAssetsSummary();
  var aSav = as.savings, aFund = as.fund, aPen = as.pension, aMil = as.military, aEmg = as.emergency;
  var aTotal = as.total;
  var aList = [
    { ic: '🏦', nm: '적금', val: aSav, col: ['#A9CAA0', '#5C8A55'] },
    { ic: '📈', nm: '펀드', val: aFund, col: ['#C5D9EE', '#4A6E9B'] },
    { ic: '🪴', nm: '연금저축', val: aPen, col: ['#F5D6B8', '#C47A3A'] },
    { ic: '🎖️', nm: '군인공제회', val: aMil, col: ['#DCD3F0', '#6A5AA8'] },
    { ic: '🛟', nm: '비상금', val: aEmg, col: ['#FBE3A8', '#B98B22'] }
  ];

  html += '<section class="cardbox" style="margin-bottom:12px">' +
    '<div class="cbhead"><span class="nm">💰 현재 모은 금액</span>' +
      '<b style="font-size:17px;color:var(--ink,#2d241e)">' + comma(aTotal) + '원</b></div>';
  aList.forEach(function (item) {
    var share = aTotal > 0 ? (item.val / aTotal) * 100 : 0;
    html += '<div class="subrow' + (item.val ? '' : ' zero') + '" style="padding:7px 0">' +
      '<span class="sn" style="min-width:86px">' + item.ic + ' ' + item.nm + '</span>' +
      '<span class="sb"><i style="width:' + clamp(share, 0, 100) + '%;background:linear-gradient(90deg,' + item.col[0] + ',' + item.col[1] + ')"></i></span>' +
      '<b>' + comma(item.val) + '원<em>' + (aTotal > 0 ? pct(share) : '') + '</em></b></div>';
  });
  html += '<div class="mnote" style="margin-top:6px">유지 중인 적금·펀드·연저펀·비상금과 메인 저축이 자동 연동돼요.</div></section>';

  /* 모은 금액 추이 그래프 (일별 / 주별 / 분기별) */
  html += totalAssetTrendChart(DB.assetHistory || [], UI.assetRange || 'day', aTotal);

  /* 자산 상세 관리 서브탭 (적금 / 펀드 / 연저펀 / 군인공제회 / 비상금) */
  var at = UI.assetTab || 'savings';
  var aTabs = [
    { k: 'savings', lb: '🏦 적금' },
    { k: 'fund', lb: '📈 펀드' },
    { k: 'pension', lb: '🪴 연저펀' },
    { k: 'military', lb: '🎖️ 군인공제회' },
    { k: 'emergency', lb: '🛟 비상금' }
  ];
  var statusLabel = { active: '유지중', matured: '만기해지', canceled: '중도해지' };
  var statusStyle = {
    active: 'background:#EBF4E7;color:#4F7B46',
    matured: 'background:#EFEAE4;color:#7A6D63',
    canceled: 'background:#FCECEB;color:#C44E44'
  };

  html += '<section class="cardbox" style="margin-bottom:12px">' +
    '<div class="cbhead"><span class="nm">🗂️ 자산 상세 관리</span>' +
      '<button class="copybtn" data-act="asset-add" data-kind="' + at + '">+ 추가</button></div>' +
    '<div class="filters" style="margin:4px 0 10px">' + aTabs.map(function (t) {
      return '<button class="fchip' + (at === t.k ? ' on' : '') + '" data-act="asset-tab" data-v="' + t.k + '">' + t.lb + '</button>';
    }).join('') + '</div>';

  if (at === 'savings') {
    var sArr = DB.savingAccounts || [];
    if (!sArr.length) {
      html += '<div class="mnote" style="padding:10px 0;text-align:center">등록된 적금이 없어요. <b>+ 추가</b>를 눌러 등록해 보세요.</div>';
    } else {
      sArr.forEach(function (x) {
        var st = x.status || 'active';
        var gaugeHtml = '';
        if (x.start && x.end) {
          var sS = new Date(x.start + 'T00:00:00'), sE = new Date(x.end + 'T00:00:00'), sN = new Date(todayISO() + 'T00:00:00');
          var td = Math.max(1, Math.round((sE - sS) / 86400000));
          var pd = clamp(Math.round((sN - sS) / 86400000), 0, td);
          var rd = Math.max(0, Math.round((sE - sN) / 86400000));
          var sp = (pd / td) * 100;
          gaugeHtml = '<div class="mg" style="margin-top:6px"><div class="mgl"><span class="k">' +
            esc(x.start.replace(/-/g, '.')) + ' ~ ' + esc(x.end.replace(/-/g, '.')) + '</span>' +
            '<i>D-' + rd + '</i><em style="color:#5C8A55">' + pct(sp) + '</em></div>' +
            '<div class="mtrack"><div class="mfill" style="width:' + clamp(sp, 0, 100) + '%;background:linear-gradient(90deg,#A9CAA0,#5C8A55)"></div></div></div>';
        }
        html += '<div class="cc" style="opacity:' + (st === 'active' ? '1' : '0.68') + '">' +
          '<div class="cch" data-act="asset-edit" data-kind="savings" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<b>' + esc(x.name) + ' <span class="pay" style="' + statusStyle[st] + ';border:0;font-size:10px">' + statusLabel[st] + '</span></b>' +
            '<span class="cd">' + (x.rate ? '연 ' + x.rate + '% · ' : '') + '수정 ▸</span></div>' +
          '<div class="mgl" data-act="asset-edit" data-kind="savings" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<span class="k">납입액</span><b>' + comma(x.balance) + '원</b></div>' +
          gaugeHtml +
          (st === 'active' ? '<div style="margin-top:8px;text-align:right"><button class="copybtn" data-act="asset-deposit" data-kind="savings" data-id="' + esc(x.id) + '">+ 납입(저축 연동)</button></div>' : '') +
        '</div>';
      });
    }
  } else if (at === 'fund') {
    html += assetLineChart(DB.fundHistory || [], '일반펀드 일일 추이', '#4A6E9B');
    var fArr = DB.fundAccounts || [];
    if (!fArr.length) {
      html += '<div class="mnote" style="padding:10px 0;text-align:center">등록된 펀드가 없어요. <b>+ 추가</b>를 눌러 등록해 보세요.</div>';
    } else {
      fArr.forEach(function (x) {
        var st = x.status || 'active';
        var r = num(x.principal) > 0 ? ((num(x.value) - num(x.principal)) / num(x.principal)) * 100 : num(x.rate);
        html += '<div class="cc" style="opacity:' + (st === 'active' ? '1' : '0.68') + '">' +
          '<div class="cch" data-act="asset-edit" data-kind="fund" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<b>' + esc(x.name) + ' <span class="pay" style="' + statusStyle[st] + ';border:0;font-size:10px">' + statusLabel[st] + '</span></b>' +
            '<span class="cd">수정 ▸</span></div>' +
          '<div class="mgl" data-act="asset-edit" data-kind="fund" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<span class="k">평가금액</span><b>' + comma(x.value) + '원</b><i>원금 ' + comma(x.principal) + '원</i>' +
            '<em style="color:' + (r >= 0 ? '#5C8A55' : '#D05348') + '">' + (r >= 0 ? '+' : '') + r.toFixed(2) + '%</em></div>' +
          (st === 'active' ? '<div style="margin-top:8px;text-align:right"><button class="copybtn" data-act="asset-deposit" data-kind="fund" data-id="' + esc(x.id) + '">+ 입금(저축 연동)</button></div>' : '') +
        '</div>';
      });
    }
  } else if (at === 'pension') {
    html += assetLineChart(DB.pensionHistory || [], '연저펀 일일 추이', '#C47A3A');
    var pArr = DB.pensionAccounts || [];
    if (!pArr.length) {
      html += '<div class="mnote" style="padding:10px 0;text-align:center">등록된 연금저축 종목이 없어요. <b>+ 추가</b>를 눌러 등록해 보세요.</div>';
    } else {
      pArr.forEach(function (x) {
        var st = x.status || 'active';
        var buy = num(x.buyAmt), val = num(x.balance), qty = num(x.qty);
        var avg = qty > 0 && buy > 0 ? Math.round(buy / qty) : 0;
        var diff = buy > 0 ? (val - buy) : 0;
        var r = buy > 0 ? ((val - buy) / buy) * 100 : num(x.rate);
        html += '<div class="cc" style="opacity:' + (st === 'active' ? '1' : '0.68') + '">' +
          '<div class="cch" data-act="asset-edit" data-kind="pension" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<b>' + esc(x.name) + ' <span class="pay" style="' + statusStyle[st] + ';border:0;font-size:10px">' + statusLabel[st] + '</span></b>' +
            '<span class="cd">수정 ▸</span></div>' +
          '<div class="mgl" data-act="asset-edit" data-kind="pension" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<span class="k">평가금액</span><b>' + comma(val) + '원</b>' +
            (buy > 0 ? '<i>매입 ' + comma(buy) + '원</i>' : '') +
            (buy > 0 || r ? '<em style="color:' + (r >= 0 ? '#5C8A55' : '#D05348') + '">' + (r >= 0 ? '+' : '') + r.toFixed(2) + '%</em>' : '') +
          '</div>' +
          (qty > 0 || buy > 0 ? '<div class="mnote">' +
            (qty > 0 ? comma(qty) + '주' + (avg ? ' · 평균 ' + comma(avg) + '원' : '') : '') +
            (buy > 0 ? (qty > 0 ? ' · ' : '') + '평가손익 ' + (diff >= 0 ? '+' : '') + comma(diff) + '원' : '') +
          '</div>' : '') +
          (st === 'active' ? '<div style="margin-top:8px;text-align:right"><button class="copybtn" data-act="asset-deposit" data-kind="pension" data-id="' + esc(x.id) + '">+ 매수/납입(저축 연동)</button></div>' : '') +
        '</div>';
      });
    }
  } else if (at === 'military') {
    var mArr = DB.militaryAccounts || [];
    if (!mArr.length) {
      html += '<div class="mnote" style="padding:10px 0;text-align:center">등록된 군인공제회 계좌가 없어요.</div>';
    } else {
      mArr.forEach(function (x) {
        var st = x.status || 'active';
        html += '<div class="cc" style="margin-bottom:8px">' +
          '<div class="cch" data-act="asset-edit" data-kind="military" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<b>' + esc(x.name || '군인공제회 퇴직급여') + '</b>' +
            '<span class="cd" style="' + (statusStyle[st] || '') + ';padding:2px 7px;border-radius:99px;font-weight:700">' + (statusLabel[st] || '유지중') + '</span>' +
          '</div>' +
          '<div class="cmeta" data-act="asset-edit" data-kind="military" data-id="' + esc(x.id) + '" style="cursor:pointer">' +
            '<span>잔액 <b>' + comma(num(x.balance)) + '원</b></span>' +
            (x.rate ? '<span>연 <b>' + x.rate + '%</b></span>' : '') +
            (x.memo ? '<span>' + esc(x.memo) + '</span>' : '') +
          '</div>' +
          (st === 'active' ? '<div style="margin-top:8px;text-align:right"><button class="copybtn" data-act="asset-deposit" data-kind="military" data-id="' + esc(x.id) + '">+ 납입 추가(저축 연동)</button></div>' : '') +
        '</div>';
      });
    }
  } else if (at === 'emergency') {
    var eArr = DB.emergencyLogs || [];
    var banks = Object.keys(as.emgBanks || {});
    if (banks.length) {
      html += '<div class="ckrow" style="margin-bottom:8px">' + banks.map(function (bk) {
        return '<span class="ckchip">' + esc(bk) + ' <b>' + comma(as.emgBanks[bk]) + '원</b></span>';
      }).join('') + '</div>';
    }
    if (!eArr.length) {
      html += '<div class="mnote" style="padding:10px 0;text-align:center">아직 비상금 입출금 기록이 없어요. <b>+ 추가</b>로 통장별 내역을 남겨 보세요.</div>';
    } else {
      eArr.forEach(function (x) {
        var isOut = x.kind === 'out';
        html += '<button class="txn" data-act="asset-edit" data-kind="emergency" data-id="' + esc(x.id) + '">' +
          '<div class="tl">' +
            '<div class="tcat"><span class="pay">' + esc(x.bank) + '</span><span class="memo' + (x.memo ? '' : ' none') + '">' + esc(x.memo || (isOut ? '출금' : '입금')) + '</span></div>' +
            '<div class="tmeta">' + esc(x.date) + ' · ' + (isOut ? '출금' : '입금(저축 연동)') + '</div>' +
          '</div>' +
          '<div class="tamt ' + (isOut ? 'expense' : 'income') + '">' + (isOut ? '−' : '+') + comma(x.amount) + '원</div>' +
        '</button>';
      });
    }
  }
  html += '</section>';

  html += '<button class="widebtn" data-act="load-fixed">🔁 고정비 한 번에 입력·수정</button>';
  return html;
}

/* ---------------- 개인 탭 ---------------- */
/* 카드 결제주기 이용 내역 펼침 패널 */
function cardCyclePanel(cyc, info, actualAmt, hasActual, key) {
  var r = (info && info.range) || (cyc && cyc.range) || null;
  if (!r || !r.start || !r.pay) {
    return '<div class="cycpanel" data-key="' + esc(key || '') + '"><div class="ciempty">결제일·이용기간을 먼저 설정해 주세요.</div></div>';
  }
  var rows = (info && info.rows) || [];
  var h = '<div class="cycpanel" data-key="' + esc(key || '') + '">' +
    '<div class="cihd"><b>' + md(r.start) + ' ~ ' + md(r.end) + ' 이용분</b><span>' + md(r.pay) + ' 결제</span></div>';
  if (!rows.length) {
    h += '<div class="ciempty">이 결제주기에 이 카드로 쓴 내역이 없어요.</div>';
  } else {
    h += rows.map(function (x) {
      var memoTxt = x.memo ? x.memo : (x.cat || '지출');
      var instTxt = (num(x.total) > 1) ? ' <span class="ciinst">' + x.idx + '/' + x.total + '할부</span>' : '';
      return '<button class="cirow" data-act="edit" data-id="' + esc(x.id) + '">' +
        '<span class="cid">' + md(x.date) + '</span>' +
        '<span class="cim"><b>' + esc(memoTxt) + '</b><i>' +
          esc(x.cat || '') + (x.sub ? ' · ' + esc(x.sub) : '') +
          (x.refund ? ' <span class="pay rfb">↩️ 환불</span>' : '') +
          (x.shared ? ' <span class="shb">공동</span>' : ' <span class="pb">개인</span>') +
          instTxt + '</i></span>' +
        '<span class="cia' + (x.refund ? ' rf' : '') + '">' + (x.refund ? '+' : '−') + comma(Math.abs(num(x.amount))) + '<em>원</em></span>' +
      '</button>';
    }).join('');
  }
  h += '<div class="citot"><span>합계 <b>' + rows.length + '건</b></span><b>' + comma((info && info.total) || 0) + '원</b></div>';
  if (hasActual && num(actualAmt) !== num(info && info.total)) {
    h += '<div class="cinote">실제 결제액은 ' + comma(actualAmt) + '원으로 기록되어 있어요 (합계와 ' + comma(Math.abs(num(actualAmt) - num(info && info.total))) + '원 차이)</div>';
  }
  h += '<div class="cinote">이용기간 내 사용분이 ' + md(r.pay) + '에 청구돼요 · 항목을 누르면 내역이 열려요</div>';
  h += '</div>';
  return h;
}

function viewPerson(p) {
  var ym = UI.ym;
  var name = PEOPLE[p];
  var person = personTxns(p, ym);
  var own = person.filter(function (t) { return t.owner === p; });
  var ccs = creditCardsOf(p);
  var checks = checkCardsOf(p);

  var expP = 0, incP = 0, savP = 0, sharedP = 0;
  own.forEach(function (t) {
    if (t.type === 'expense') { expP += t.amount; if (isShared(t)) sharedP += t.amount; }
    else if (t.type === 'income') incP += t.amount;
    else savP += t.amount;
  });

  var html = '';

  /* 해당 월(ym) 총 결제예정액 / 결제일 지난 달은 실 결제 총액 */
  var payMon = Number(ym.slice(5, 7));
  var todayStr = todayISO();
  var actualMap = (DB.settings && DB.settings.actualPaid && DB.settings.actualPaid[ym]) ? DB.settings.actualPaid[ym] : {};
  var billingTotal = 0;
  var billingDetails = [];
  var ccHtml = '';
  var allPaidDone = ccs.length > 0;
  ccs.forEach(function (c) {
    var cfg = cardCfg(c.id) || defaultCardCfg(c);
    var totalLimit = num(cfg.totalLimit), monthLimit = num(cfg.monthLimit);
    var usedAll = num(cfg.priorUsed) + cardUsageUnpaid(c.name);
    var cyc = cardUsageByPayMonth(c.name, ym);
    var payDt = cyc.range && cyc.range.pay ? cyc.range.pay : '';
    if (!payDt || payDt >= todayStr) allPaidDone = false;
    var hasActual = actualMap.hasOwnProperty(c.id);
    var cardPayAmt = hasActual ? num(actualMap[c.id]) : cyc.used;
    billingTotal += cardPayAmt;
    billingDetails.push({ id: c.id, short: c.name.replace(name + ' ', ''), amt: cardPayAmt, actual: hasActual });
    var cycRows = cardCycleRows(c.name, ym);
    var openKey = c.id + '|' + ym;
    var isOpen = !!(UI.cardOpen && UI.cardOpen[openKey]);
    ccHtml += '<div class="cc">' +
      '<div class="cch"><b>' + esc(c.name) + '</b><span class="cd">결제일 ' + (cfg.statementDay || '-') + '일</span></div>' +
      miniGauge('① 총 이용한도', usedAll, totalLimit) +
      '<div class="cycwrap' + (isOpen ? ' on' : '') + '" data-act="card-cycle" data-key="' + esc(openKey) + '" role="button" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
        miniGauge('② ' + payMon + '월 결제주기', cyc.used, monthLimit) +
        '<div class="mnote">' + (cyc.range ? md(cyc.range.start) + ' ~ ' + md(cyc.range.end) + ' 이용분 · 결제일 ' + md(cyc.range.pay || cyc.range.end) : '결제일·이용기간을 설정해 주세요') +
          (hasActual ? ' · 실결제 ' + comma(cardPayAmt) + '원' : '') +
          (num(cfg.priorUsed) ? ' · 기존 누적 ' + comma(cfg.priorUsed) + '원 포함' : '') + '</div>' +
        '<div class="cycmor">' + (isOpen ? '이용 내역 접기 ▴' : '이용 내역 ' + cycRows.rows.length + '건 보기 ▾') + '</div>' +
      '</div>' +
      (isOpen ? cardCyclePanel(cyc, cycRows, cardPayAmt, hasActual, openKey) : '') +
    '</div>';
  });

  var isPastPaidMonth = (ym < todayStr.slice(0, 7)) && (allPaidDone || Object.keys(actualMap).length > 0);
  var billingTitle = isPastPaidMonth ? ('✅ ' + payMon + '월 실 결제 총액') : ('🧾 ' + payMon + '월 총 결제예정액');

  html += '<section class="cardbox" style="margin-bottom:10px">' +
    '<div class="cbhead"><span class="nm">' + billingTitle + '</span>' +
      '<b style="font-size:18px;color:var(--ink,#2d241e);letter-spacing:-.02em">' + comma(billingTotal) + '원</b></div>' +
    '<div class="ckrow" style="margin-top:6px;padding-top:8px">' + billingDetails.map(function (b) {
      return '<span class="ckchip cycchip' + (b.amt ? '' : ' zero') + '" data-act="card-cycle" data-key="' + esc(b.id + '|' + ym) + '" data-jump="1" role="button">' +
        esc(b.short) + ' <b>' + comma(b.amt) + '원</b></span>';
    }).join('') + '</div>' +
  '</section>';

  /* 신용카드 게이지 (① 총 이용한도 ② 이번 결제주기) */
  html += '<section class="cardbox">' +
    '<div class="cbhead"><span class="nm">💳 ' + name + ' 신용카드</span><span class="tag">' + ccs.length + '장</span>' +
      '<button data-act="settings">한도 설정</button></div>' + ccHtml;
  if (checks.length) {
    html += '<div class="ckrow"><span class="cklab">체크카드 이번 달</span>' + checks.map(function (c) {
      var v = cardUsageMonth(c.name, ym);
      return '<span class="ckchip' + (v ? '' : ' zero') + '">' + esc(c.name) + ' <b>' + comma(v) + '원</b></span>';
    }).join('') + '</div>';
  }
  html += '</section>';

  html += '<div class="pillrow"><span class="pill">이번 달 지출 <b>' + comma(expP) + '</b></span>' +
    '<span class="pill">공동 포함 <b>' + comma(sharedP) + '</b></span>' +
    '<span class="pill">수입 <b>' + comma(incP) + '</b></span>' +
    '<span class="pill">저축 <b>' + comma(savP) + '</b></span></div>';

  /* 개인지출 소분류 게이지 */
  var pOnly = personalOnly(p, ym);
  var pTot = sumOf(pOnly, 'expense');
  var pSubs = subTotals(pOnly, PERSONAL_CAT);
  html += '<section class="sec"><div class="sechead"><span class="dot" style="background:' + PERSON_COLOR[name] + '"></span>' +
    '<span class="t">개인지출 소분류</span><span class="c">합계 <b>' + comma(pTot) + '원</b></span></div>';
  html += '<div class="catblock pblock"><div class="pbsub">' + name + '만의 지출 · 메인 게이지에는 들어가지 않아요</div>';
  html += '<div class="sublist big">' + PERSONAL_SUBS.map(function (s) {
    var v = pSubs[s] || 0;
    var share = pTot > 0 ? (v / pTot) * 100 : 0;
    var col = PERSONAL_COLOR[s];
    return '<div class="subrow' + (v ? '' : ' zero') + '">' +
      '<span class="sn">' + esc(s) + '</span>' +
      '<span class="sb"><i style="width:' + clamp(share, 0, 100) + '%;background:linear-gradient(90deg,' + col[0] + ',' + col[1] + ')"></i></span>' +
      '<b>' + comma(v) + '원<em>' + (pTot > 0 ? pct(share) : '') + '</em></b></div>';
  }).join('') + '</div>';
  html += '</div></section>';

  html += '<div class="quickrow">' +
    '<button class="quickadd" data-act="add" data-split="personal">➕ ' + name + ' 개인지출</button>' +
    '<button class="quickghost" data-act="add" data-split="shared" style="color:#4F7B46;border-color:#D9E7D2;background:#F7FBF4">🤝 공동 지출</button>' +
  '</div>';
  html += '<div class="hint">개인·공동 모두 <b>' + name + ' 카드 한도</b>에 합산돼요. 공동으로 기록하면 <b>메인·부부 탭</b>에도 자동 반영됩니다.</div>';

  html += '<section class="sec"><div class="sechead"><span class="dot" style="background:' + PERSON_COLOR[name] + '"></span><span class="t">' + name + ' 내역</span>' +
    '<span class="c"><b>' + person.length + '</b>건</span></div>';
  html += '<div class="mnote" style="margin:4px 2px 8px">신용카드 지출은 <b>카드 대금일(청구월)</b> 기준으로 모아요. 12/1 결제 · 1/14 청구 → 1월 내역. 체크카드·헌금·수입·저축은 실제 날짜 기준이에요.</div>';
  html += filterChips(['all', 'expense', 'income', 'saving', 'shared', 'personal']);
  if (UI.q) html += searchBanner(person.filter(function (t) { return matchesQuery(t, UI.q); }).length, name);
  var rows = sortTxns(person.filter(function (t) {
    if (UI.filter === 'shared') return isShared(t) && matchesQuery(t, UI.q);
    if (UI.filter === 'personal') return !isShared(t) && matchesQuery(t, UI.q);
    return (UI.filter === 'all' || t.type === UI.filter) && matchesQuery(t, UI.q);
  }));
  if (rows.length) {
    html += '<div class="catblock" style="padding:2px 12px;margin-top:8px">' + rows.map(function (t) { return txRow(t); }).join('') + '</div>';
  } else {
    html += '<div class="catblock" style="padding:20px 12px;text-align:center;color:#B6A9A0;font-size:12px">' +
      '<div style="font-size:22px;margin-bottom:6px">🧾</div>' + (UI.q ? '검색 결과가 없어요' : '이 달 내역이 없어요') + '</div>';
  }
  html += '</section>';

  /* 진행 중인 할부 내역 (전체 결제액 대비 납부 게이지 + 이번 달 예정액 + 마지막 결제일) */
  var today = todayISO();
  var instItems = [];
  var instRemTotal = 0;
  var instMonthTotal = 0;
  for (var ii = 0; ii < DB.txns.length; ii++) {
    var it = DB.txns[ii];
    if (it.type !== 'expense' || !(num(it.inst) > 1)) continue;
    if (cardOwnerName(it.method) !== p && it.owner !== p) continue;
    var icard = CARD_BY_NAME[it.method];
    var icfg = icard ? cardCfg(icard.id) : null;
    var iparts = instParts(it);
    var payRange = icfg ? cycleForPayMonth(icfg, ym) : null;
    var remAmt = 0, remCnt = 0;
    for (var kk = 0; kk < iparts.length; kk++) {
      var pDate = icfg ? cycleRange(icfg, iparts[kk].date).pay : iparts[kk].date;
      if (!pDate || pDate >= today) { remAmt += iparts[kk].amount; remCnt++; }
      if (payRange && inRange(iparts[kk].date, payRange.start, payRange.end)) instMonthTotal += iparts[kk].amount;
    }
    if (remAmt <= 0) continue;
    var lastPart = iparts[iparts.length - 1];
    var lastPay = icfg ? cycleRange(icfg, lastPart.date).pay : lastPart.date;
    instRemTotal += remAmt;
    instItems.push({ t: it, remAmt: remAmt, remCnt: remCnt, lastPay: lastPay, monthly: lastPart.amount });
  }
  instItems.sort(function (a, b) { return a.lastPay < b.lastPay ? -1 : (a.lastPay > b.lastPay ? 1 : 0); });

  html += '<section class="cardbox" style="margin-top:12px">' +
    '<div class="cbhead"><span class="nm">📆 진행 중인 할부</span>' +
      '<span class="tag">' + (instItems.length ? instItems.length + '건 · ' + payMon + '월 ' + comma(instMonthTotal) + '원 · 잔액 ' + comma(instRemTotal) + '원' : '없음') + '</span></div>';
  if (instItems.length) {
    instItems.forEach(function (x) {
      var title = x.t.memo || (x.t.sub || x.t.cat);
      var lastDot = String(x.lastPay || '').replace(/-/g, '.');
      var paidAmt = Math.max(0, x.t.amount - x.remAmt);
      var paidRatio = x.t.amount > 0 ? (paidAmt / x.t.amount) * 100 : 0;
      html += '<div class="cc" data-act="edit" data-id="' + esc(x.t.id) + '" style="cursor:pointer">' +
        '<div class="cch"><b>' + esc(title) + '</b><span class="cd">' + esc(x.t.method) + ' · ' + x.t.inst + '개월</span></div>' +
        '<div class="mg">' +
          '<div class="mgl"><span class="k">남은 잔액</span>' +
            '<b>' + comma(x.remAmt) + '</b><i>/ ' + comma(x.t.amount) + '</i>' +
            '<em style="color:#5C8A55">' + pct(paidRatio) + ' 납부</em></div>' +
          '<div class="mtrack"><div class="mfill" style="width:' + clamp(paidRatio, 0, 100) + '%;background:linear-gradient(90deg,#A9CAA0,#5C8A55)"></div></div>' +
        '</div>' +
        '<div class="mnote">마지막 할부 결제일 <b>' + esc(lastDot) + '</b> · 남은 ' + x.remCnt + '회 (월 ' + comma(x.monthly) + '원)</div>' +
      '</div>';
    });
  } else {
    html += '<div class="mnote" style="padding:6px 0">진행 중인 카드 할부가 없어요</div>';
  }
  html += '</section>';

  return html;
}

function filterChips(list) {
  var label = { all: '전체', expense: '지출', income: '수입', saving: '저축', shared: '공동', personal: '개인' };
  return '<div class="filters">' + list.map(function (k) {
    return '<button class="fchip' + (UI.filter === k ? ' on' : '') + '" data-act="filter" data-v="' + k + '">' + label[k] + '</button>';
  }).join('') + '</div>';
}

/* ---------------- render ---------------- */
function render() {
  if (typeof chartHideTip === 'function') chartHideTip();
  var v = document.getElementById('view');
  var html = '';
  if (UI.tab === 'main') html = viewMain();
  else if (UI.tab === 'couple') html = viewCouple();
  else html = viewPerson(UI.tab);
  v.innerHTML = html;
  renderChrome();
}
