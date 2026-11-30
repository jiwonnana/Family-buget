/* =========================================================
   store.js — 상수 · 기본값 · 로컬 저장 · 계산 도우미
   ========================================================= */
'use strict';

var APP_NAME = '우리집 가계부';
var DOC_VERSION = 1;

/* 지출 중분류 — 순서 고정 (요구사항) */
var EXP_CATS = ['식비', '생활비', '교통비', '육아', '기타', '고정비'];
var INC_CATS = ['정기월급', '상여금', '기타수입'];
var SAV_CATS = ['적금', '펀드', '비상금'];
var METHODS = ['부부 체크카드', '제훈 신용카드', '지원 신용카드', '현금·이체'];

var CAT_ICON = { '식비': '🍚', '생활비': '🧺', '교통비': '🚌', '육아': '🍼', '기타': '✨', '고정비': '🔁' };
var CAT_COLOR = {
  '식비':   ['#F7C9B8', '#E07A5F'],
  '생활비': ['#C3D9B9', '#5C8A55'],
  '교통비': ['#C5D9EE', '#4A6E9B'],
  '육아':   ['#F3C6D0', '#B65A72'],
  '기타':   ['#FBE3A8', '#B98B22'],
  '고정비': ['#E0D3C6', '#8A6A52']
};
var INC_ICON = { '정기월급': '💰', '상여금': '🎁', '기타수입': '🌱' };
var SAV_ICON = { '적금': '🏦', '펀드': '📈', '비상금': '🛟' };
var INC_COLOR = ['#E6D5C8', '#8A6A52'];
var SAV_COLOR = ['#C5D9EE', '#4A6E9B'];

var PEOPLE = { jehun: '제훈', jiwon: '지원' };
var PERSON_COLOR = { '제훈': '#4A6E9B', '지원': '#B65A72' };
var TYPE_TXT = { expense: '지출', income: '입금', saving: '저축' };

function defaultSettings() {
  return {
    budget: {
      total: 3000000,
      fallback: 0,
      cats: { '식비': 700000, '생활비': 500000, '교통비': 200000, '육아': 500000, '기타': 300000, '고정비': 800000 }
    },
    cards: {
      jehun: { totalLimit: 5000000, monthLimit: 1500000, statementDay: 14, startDay: 15, priorUsed: 0 },
      jiwon: { totalLimit: 3000000, monthLimit: 1000000, statementDay: 25, startDay: 26, priorUsed: 0 }
    }
  };
}
function defaultDoc() {
  return {
    app: APP_NAME,
    version: DOC_VERSION,
    settings: defaultSettings(),
    txns: [],
    fund: { principal: 0, weeks: [] },
    deleted: [],
    updatedAt: null
  };
}

/* ---------------- 숫자 / 날짜 도우미 ---------------- */
function num(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  var n = Number(String(v).replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? n : 0;
}
function comma(n) {
  n = Math.round(num(n));
  var neg = n < 0;
  var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + s;
}
function won(n) { return comma(n) + '원'; }
function wonPlain(n) { return comma(n) + ' 원'; }
function pct(n) {
  if (!isFinite(n)) return '0%';
  return (Math.round(n * 10) / 10).toFixed(n % 1 === 0 ? 0 : 1) + '%';
}
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

function todayISO() {
  var d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function ymOf(d) { return (typeof d === 'string' ? d : todayISO()).slice(0, 7); }
function thisYM() { return todayISO().slice(0, 7); }
function ymLabel(ym) {
  var p = String(ym || '').split('-');
  return (p[0] || '') + '년 ' + String(Number(p[1] || 0)) + '월';
}
function ymShort(ym) {
  var p = String(ym || '').split('-');
  return (p[0] || '') + '.' + pad2(Number(p[1] || 0));
}
function shiftYM(ym, delta) {
  var y = Number(String(ym).slice(0, 4)), m = Number(String(ym).slice(5, 7));
  var d = new Date(y, m - 1 + delta, 1);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
}
function md(iso) {
  var p = String(iso || '').split('-');
  return String(Number(p[1] || 0)) + '/' + String(Number(p[2] || 0));
}
function daysInMonth(ym) {
  var y = Number(String(ym).slice(0, 4)), m = Number(String(ym).slice(5, 7));
  return new Date(y, m, 0).getDate();
}
function isoOnDay(ym, day) {
  return ym + '-' + pad2(clamp(day, 1, daysInMonth(ym)));
}

/* 카드 결제주기: 시작일 ~ 다음 달 결제일 */
function cycleRange(card, refISO) {
  var ref = refISO || todayISO();
  var d = new Date(ref + 'T12:00:00');
  var s = clamp(num(card && card.startDay) || 1, 1, 28);
  var e = clamp(num(card && card.statementDay) || 14, 1, 28);
  var y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  var start, end;
  if (day >= s) { start = new Date(y, m, s); end = new Date(y, m + 1, e); }
  else { start = new Date(y, m - 1, s); end = new Date(y, m, e); }
  return {
    start: start.getFullYear() + '-' + pad2(start.getMonth() + 1) + '-' + pad2(start.getDate()),
    end: end.getFullYear() + '-' + pad2(end.getMonth() + 1) + '-' + pad2(end.getDate())
  };
}
function inRange(iso, a, b) { return iso >= a && iso <= b; }

/* ---------------- 데이터 상태 ---------------- */
var DB = defaultDoc();
var ROOM = '';

function uid() {
  return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function ensureDoc(d) {
  var base = defaultDoc();
  if (!d || typeof d !== 'object') return base;
  var out = base;
  out.settings = out.settings || defaultSettings();
  if (d.settings && typeof d.settings === 'object') {
    var b = d.settings.budget || {};
    out.settings.budget.total = num(b.total) || 0;
    out.settings.budget.fallback = num(b.fallback) || 0;
    out.settings.budget.cats = {};
    EXP_CATS.forEach(function (c) {
      out.settings.budget.cats[c] = num(b.cats && b.cats[c]) || 0;
    });
    ['jehun', 'jiwon'].forEach(function (p) {
      var src = (d.settings.cards && d.settings.cards[p]) || {};
      var tgt = out.settings.cards[p];
      tgt.totalLimit = num(src.totalLimit);
      tgt.monthLimit = num(src.monthLimit);
      tgt.statementDay = clamp(num(src.statementDay) || 14, 1, 28);
      tgt.startDay = clamp(num(src.startDay) || 15, 1, 28);
      tgt.priorUsed = num(src.priorUsed);
    });
  }
  out.txns = Array.isArray(d.txns) ? d.txns.filter(validTxn).map(cleanTxn) : [];
  if (d.fund && typeof d.fund === 'object') {
    out.fund.principal = num(d.fund.principal);
    out.fund.weeks = Array.isArray(d.fund.weeks) ? d.fund.weeks.filter(function (w) {
      return w && /^\d{4}-\d{2}-\d{2}$/.test(String(w.d || ''));
    }).map(function (w) {
      return { d: String(w.d), r: num(w.r), mode: (w.mode === 'cum' ? 'cum' : 'weekly') };
    }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }) : [];
  }
  out.deleted = Array.isArray(d.deleted) ? d.deleted.filter(function (x) { return x && x.id; }).slice(-400) : [];
  out.updatedAt = d.updatedAt || null;
  return out;
}
function validTxn(t) {
  if (!t || typeof t !== 'object') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''))) return false;
  if (['expense', 'income', 'saving'].indexOf(t.type) < 0) return false;
  return num(t.amount) > 0;
}
var OWNER_ALIAS = { '제훈': 'jehun', '지원': 'jiwon', '부부': '부부', 'jehun': 'jehun', 'jiwon': 'jiwon' };
function cleanTxn(t) {
  var type = t.type;
  var cats = type === 'expense' ? EXP_CATS : (type === 'income' ? INC_CATS : SAV_CATS);
  var cat = cats.indexOf(t.cat) >= 0 ? t.cat : cats[0];
  var person = OWNER_ALIAS[t.owner] || '부부';
  var method = METHODS.indexOf(t.method) >= 0 ? t.method : (type === 'expense' ? '부부 체크카드' : '현금·이체');
  return {
    id: String(t.id || uid()),
    date: String(t.date),
    type: type,
    cat: cat,
    amount: Math.round(num(t.amount)),
    method: method,
    owner: person,
    shared: t.shared === true || person === '부부',
    memo: String(t.memo || '').slice(0, 80),
    created: t.created || null
  };
}

/* ---------------- 저장 ---------------- */
function storeKey() { return 'jwon-budget-v1:' + ROOM; }
function loadLocal() {
  var raw = null;
  try { raw = localStorage.getItem(storeKey()); } catch (e) { return null; }
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (e) { return null; }
}
function saveLocal(at) {
  if (at) DB.updatedAt = at;
  try {
    localStorage.setItem(storeKey(), JSON.stringify({
      app: APP_NAME, version: DOC_VERSION, settings: DB.settings, txns: DB.txns,
      fund: DB.fund, deleted: DB.deleted, updatedAt: DB.updatedAt
    }));
    return true;
  } catch (e) { return false; }
}
function touch() {
  DB.updatedAt = new Date().toISOString();
  saveLocal();
}

/* ---------------- 조회 도우미 ---------------- */
function isShared(t) { return t.shared === true || t.owner === '부부'; }
function monthTxns(ym, list) {
  list = list || DB.txns;
  var out = [];
  for (var i = 0; i < list.length; i++) if (list[i].date.slice(0, 7) === ym) out.push(list[i]);
  return out;
}
function sumOf(list, type) {
  var s = 0;
  for (var i = 0; i < list.length; i++) if (list[i].type === type) s += list[i].amount;
  return s;
}
function sumCat(list, cat) {
  var s = 0;
  for (var i = 0; i < list.length; i++) if (list[i].type === 'expense' && list[i].cat === cat) s += list[i].amount;
  return s;
}
function sumByTypeCat(list, type) {
  var o = {};
  var cats = type === 'expense' ? EXP_CATS : (type === 'income' ? INC_CATS : SAV_CATS);
  cats.forEach(function (c) { o[c] = 0; });
  for (var i = 0; i < list.length; i++) {
    if (list[i].type === type && o[list[i].cat] !== undefined) o[list[i].cat] += list[i].amount;
  }
  return o;
}
function methodTotals(list, cat) {
  var o = {};
  METHODS.forEach(function (m) { o[m] = 0; });
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (t.type !== 'expense') continue;
    if (cat && t.cat !== cat) continue;
    o[t.method] = (o[t.method] || 0) + t.amount;
  }
  return o;
}
function activeMethods(list, cat) {
  var o = methodTotals(list, cat);
  return METHODS.filter(function (m) { return o[m] > 0; }).map(function (m) { return { m: m, v: o[m] }; });
}
function sortTxns(list) {
  return list.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.created || '') < (a.created || '') ? -1 : 1;
  });
}
function matchesQuery(t, q) {
  if (!q) return true;
  var s = (t.memo + ' ' + t.cat + ' ' + t.method + ' ' + TYPE_TXT[t.type]).toLowerCase();
  return s.indexOf(q.toLowerCase()) >= 0;
}

/* 카드 사용액: 결제수단이 그 사람 신용카드인 지출 전부 (공동/개인 합산) */
function cardUsage(person, list) {
  var name = PEOPLE[person] + ' 신용카드';
  var arr = list || DB.txns;
  var s = 0;
  for (var i = 0; i < arr.length; i++) {
    var t = arr[i];
    if (t.type === 'expense' && t.method === name) s += t.amount;
  }
  return s;
}
function cardUsageAll(person) { return cardUsage(person, DB.txns); }
function cardUsageCycle(person, refISO) {
  var c = DB.settings.cards[person];
  var r = cycleRange(c, refISO);
  var name = PEOPLE[person] + ' 신용카드';
  var s = 0;
  for (var i = 0; i < DB.txns.length; i++) {
    var t = DB.txns[i];
    if (t.type === 'expense' && t.method === name && inRange(t.date, r.start, r.end)) s += t.amount;
  }
  return { used: s, range: r };
}

/* 메인/부부가 보는 공동 내역 */
function sharedTxns(ym) {
  return monthTxns(ym).filter(isShared);
}
/* 개인 탭 내역: 그 사람이 기록했거나, 그 사람 카드로 결제한 것 */
function personTxns(person, ym) {
  var name = PEOPLE[person] + ' 신용카드';
  return monthTxns(ym).filter(function (t) {
    return t.owner === person || t.method === name;
  });
}

/* 월말 정산 */
function settlement(ym) {
  var list = sharedTxns(ym);
  var out = { totalShared: sumOf(list, 'expense'), people: {}, transferTotal: 0 };
  ['jehun', 'jiwon'].forEach(function (p) {
    var name = PEOPLE[p] + ' 신용카드';
    var paidByCard = 0;      // 이 사람 카드로 결제한 공동 지출 → 공동통장에서 갚아줄 돈
    var commonForPersonal = 0; // 공동 체크카드로 결제한 이 사람 개인 지출 → 이 사람이 공동통장에 넣을 돈
    monthTxns(ym).forEach(function (t) {
      if (t.type !== 'expense') return;
      if (isShared(t) && t.method === name) paidByCard += t.amount;
      if (!isShared(t) && t.owner === p && t.method === '부부 체크카드') commonForPersonal += t.amount;
    });
    var net = paidByCard - commonForPersonal;
    out.people[p] = { paidByCard: paidByCard, commonForPersonal: commonForPersonal, net: net };
    out.transferTotal += Math.max(0, net);
  });
  return out;
}

/* 펀드: 주간 등락률(복리) 또는 누적 수익률 입력 모두 지원 */
function fundCalc(fund) {
  var f = fund || DB.fund;
  var factor = 1, rows = [];
  var weeks = (f.weeks || []).slice().sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  weeks.forEach(function (w) {
    var r = num(w.r);
    if (w.mode === 'cum') factor = 1 + r / 100;
    else factor = factor * (1 + r / 100);
    rows.push({ d: w.d, r: r, mode: w.mode || 'weekly', value: num(f.principal) * factor, cum: (factor - 1) * 100 });
  });
  var principal = num(f.principal);
  return {
    principal: principal,
    factor: factor,
    value: principal * factor,
    profit: principal * (factor - 1),
    cum: (factor - 1) * 100,
    rows: rows,
    last: rows.length ? rows[rows.length - 1] : null
  };
}

/* CSV */
function csvEscape(v) {
  var s = String(v === null || v === undefined ? '' : v);
  if (/[",\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function buildCSV(list) {
  var head = ['날짜', '구분', '분류', '결제수단', '공동/개인', '금액', '메모'];
  var lines = [head.map(csvEscape).join(',')];
  sortTxns(list).forEach(function (t) {
    lines.push([
      t.date, TYPE_TXT[t.type], t.cat,
      t.type === 'expense' ? t.method : '',
      isShared(t) ? '공동' : '개인',
      t.amount, t.memo
    ].map(csvEscape).join(','));
  });
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

/* 예시 데이터 (빈 화면에서 사용자가 직접 누를 때만) */
function sampleDoc(ym) {
  var y = ym;
  var prev = shiftYM(ym, -1);
  var rows = [
    /* 지난달: 게이지 기준이 되는 전체 수입 + 고정비 */
    ['03', 'income', '정기월급', 3200000, '현금·이체', '부부', '', '제훈 월급', prev],
    ['03', 'income', '정기월급', 2400000, '현금·이체', '부부', '', '지원 월급', prev],
    ['05', 'expense', '고정비', 780000, '부부 체크카드', '부부', '', '월세', prev],
    ['05', 'expense', '고정비', 129000, '부부 체크카드', '부부', '', '통신비', prev],
    ['08', 'expense', '고정비', 96000, '지원 신용카드', 'jiwon', 'shared', '넷플릭스·유튜브', prev],
    ['12', 'expense', '고정비', 45000, '부부 체크카드', '부부', '', '전기·가스', prev],
    /* 이번 달 */
    ['03', 'income', '정기월급', 3200000, '현금·이체', '부부', '', '제훈 월급', y],
    ['03', 'income', '정기월급', 2400000, '현금·이체', '부부', '', '지원 월급', y],
    ['05', 'expense', '고정비', 780000, '부부 체크카드', '부부', '', '월세', y],
    ['05', 'expense', '고정비', 129000, '부부 체크카드', '부부', '', '통신비', y],
    ['08', 'expense', '고정비', 96000, '지원 신용카드', 'jiwon', 'shared', '넷플릭스·유튜브', y],
    ['06', 'expense', '식비', 84500, '부부 체크카드', '부부', '', '이마트 장보기', y],
    ['09', 'expense', '식비', 32000, '제훈 신용카드', 'jehun', 'shared', '배달 치킨', y],
    ['12', 'expense', '식비', 18000, '현금·이체', '부부', '', '동탄역 김밥', y],
    ['14', 'expense', '생활비', 54000, '지원 신용카드', 'jiwon', 'shared', '다이소·주방용품', y],
    ['16', 'expense', '생활비', 21900, '부부 체크카드', '부부', '', '세탁세제', y],
    ['18', 'expense', '교통비', 55000, '제훈 신용카드', 'jehun', 'shared', '주유', y],
    ['19', 'expense', '교통비', 1250, '부부 체크카드', '부부', '', '버스', y],
    ['20', 'expense', '육아', 129000, '지원 신용카드', 'jiwon', 'shared', '아기 기저귀', y],
    ['21', 'expense', '육아', 39000, '부부 체크카드', '부부', '', '젖병 세정제', y],
    ['22', 'expense', '기타', 21000, '제훈 신용카드', 'jehun', '', '제훈 취미', y],
    ['23', 'expense', '기타', 12000, '부부 체크카드', '부부', '', '생필품', y],
    ['05', 'saving', '적금', 500000, '현금·이체', '부부', '', '주택청약', y],
    ['05', 'saving', '펀드', 300000, '현금·이체', '부부', '', '펀드 자동이체', y],
    ['25', 'saving', '비상금', 200000, '현금·이체', '부부', '', '비상금 통장', y]
  ];
  var txns = rows.map(function (r, i) {
    return cleanTxn({
      id: 'sample' + i,
      date: (r[8] || y) + '-' + r[0],
      type: r[1], cat: r[2], amount: r[3], method: r[4], owner: r[5],
      shared: r[6] === 'shared' || r[5] === '부부', memo: r[7],
      created: new Date(Date.now() - (rows.length - i) * 1000).toISOString()
    });
  });
  var doc = defaultDoc();
  doc.txns = txns;
  doc.fund = {
    principal: 3000000,
    weeks: [
      { d: prev + '-07', r: 0.8, mode: 'weekly' },
      { d: prev + '-14', r: -0.4, mode: 'weekly' },
      { d: prev + '-21', r: 1.2, mode: 'weekly' },
      { d: y + '-05', r: 1.5, mode: 'weekly' }
    ]
  };
  return doc;
}
