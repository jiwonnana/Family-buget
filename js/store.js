/* =========================================================
   store.js — 상수 · 기본값 · 로컬 저장 · 계산 도우미
   ========================================================= */
'use strict';

var APP_NAME = '우리집 가계부';
var DOC_VERSION = 2;
/* 배포 버전 — version.json 의 v 와 반드시 같은 값으로 올립니다 */
var APP_BUILD = '20261224-2';

/* ---------------- 분류 체계 ----------------
   부부 공동 지출(scope='couple') 중분류 — 순서 고정
   개인 지출(scope='personal') 중분류는 '개인지출' 하나 */
var EXP_CATS = ['식비', '생활비', '교통비', '육아', '헌금', '기타', '고정비', '남편용돈', '체험단'];
/* 게이지바를 그리지 않는 분류 (지출 집계에는 정상 포함) */
var NO_GAUGE_CATS = { '남편용돈': true, '체험단': true };
/* 메인 지출탭 총지출(💸 지출 · 분류별 지출 합계 · 남은 예산 · 공동 지출 합계)에서 빼는 분류.
   체험단은 선결제 후 페이백·환불을 받는 돈이라 총지출에 넣지 않는다.
   카드 결제예정액 · 결제주기 · 총 이용한도 · 정산의 카드 사용액 · CSV 에는 그대로 포함한다.
   남편용돈은 여기 넣지 않는다(기존처럼 총지출에 포함). */
var EXCLUDE_TOTAL_CATS = { '체험단': true };
var PERSONAL_CAT = '개인지출';
var PERSONAL_SUBS = ['모임', '식사', '카페', '간식', '쇼핑', '취미·운동', '기타'];
var SUBCATS = {
  '식비':   ['장보기', '외식', '배달', '카페·간식'],
  '생활비': ['생활용품', '주방용품'],
  '교통비': ['코나 기름', '레이 기름', '차량·교통 기타'],
  '육아':   [],
  '헌금':   ['주일헌금', '십일조', '감사헌금', '절기헌금'],
  '기타':   ['경조사비', '병원비', '미용', '그외'],
  '고정비': ['대출금', '관리비', '통신', '구독료', '보험료'],
  '남편용돈': [],
  '체험단': [],
  '개인지출': PERSONAL_SUBS
};
var INC_CATS = ['정기월급', '수당', '상여금', '기타수입'];
var SAV_CATS = ['적금', '펀드', '연저펀', '군인공제회', '비상금'];

/* ---------------- 실제 보유 카드 ----------------
   제훈: 신용 2(농협·국민) + 체크 1(부부체크)
   지원: 신용 3(농협·현대·삼성) + 체크 1(부부체크)
   ('제훈 용돈체크'는 2026-12-01 요청으로 목록에서 뺐다) */
var CARDS = [
  { id: 'jehun_nh',      name: '제훈 농협신카',   owner: 'jehun', kind: 'credit' },
  { id: 'jehun_kb',      name: '제훈 국민신카',   owner: 'jehun', kind: 'credit' },
  { id: 'jiwon_nh',      name: '지원 농협신카',   owner: 'jiwon', kind: 'credit' },
  { id: 'jiwon_hyundai', name: '지원 현대신카',   owner: 'jiwon', kind: 'credit' },
  { id: 'jiwon_samsung', name: '지원 삼성신카',   owner: 'jiwon', kind: 'credit' },
  { id: 'couple_check',  name: '부부체크',        owner: '부부',  kind: 'check'  },
  { id: 'cash',          name: '현금·이체',       owner: '',      kind: 'cash'   }
];
var METHODS = [];
var CARD_BY_NAME = {};
var CARD_BY_ID = {};
for (var ci = 0; ci < CARDS.length; ci++) {
  METHODS.push(CARDS[ci].name);
  CARD_BY_NAME[CARDS[ci].name] = CARDS[ci];
  CARD_BY_ID[CARDS[ci].id] = CARDS[ci];
}
/* 예전 버전 결제수단 이름 → 실제 카드 */
var LEGACY_METHOD = {
  '부부 체크카드': '부부체크',
  '제훈 신용카드': '제훈 농협신카',
  '지원 신용카드': '지원 농협신카',
  /* 목록에서 뺀 카드로 저장된 옛 내역은 카드에 얹지 않고 현금·이체로 남긴다 */
  '제훈 용돈체크': '현금·이체'
};
var CASH_NAME = '현금·이체';

var CAT_ICON = { '식비': '🍚', '생활비': '🧺', '교통비': '🚌', '육아': '🍼', '헌금': '🙏', '기타': '✨', '고정비': '🔁', '남편용돈': '💸', '체험단': '🎁', '개인지출': '🙋' };
var CAT_COLOR = {
  '식비':   ['#F7C9B8', '#E07A5F'],
  '생활비': ['#C3D9B9', '#5C8A55'],
  '교통비': ['#C5D9EE', '#4A6E9B'],
  '육아':   ['#F3C6D0', '#B65A72'],
  '헌금':   ['#F5D6B8', '#C47A3A'],
  '기타':   ['#FBE3A8', '#B98B22'],
  '고정비': ['#E0D3C6', '#8A6A52'],
  '남편용돈': ['#D6E4F0', '#4A6E9B'],
  '체험단': ['#CBE7E0', '#2F7F72'],
  '개인지출': ['#DCD3F0', '#6A5AA8']
};
var PERSONAL_COLOR = {
  '모임':     ['#DCD3F0', '#6A5AA8'],
  '식사':     ['#F7C9B8', '#E07A5F'],
  '카페':     ['#D6C0A8', '#6F5137'],
  '간식':     ['#F9DBA8', '#C08A22'],
  '쇼핑':     ['#F3C6D0', '#B65A72'],
  '취미·운동': ['#C3D9B9', '#5C8A55'],
  '기타':     ['#E0D3C6', '#8A6A52']
};
var INC_ICON = { '정기월급': '💰', '상여금': '🎁', '수당': '🧾', '기타수입': '🌱' };
var SAV_ICON = { '적금': '🏦', '펀드': '📈', '연저펀': '🪴', '군인공제회': '🎖️', '비상금': '🛟' };
var INC_COLOR = ['#E6D5C8', '#8A6A52'];
var SAV_COLOR = ['#C5D9EE', '#4A6E9B'];

var PEOPLE = { jehun: '제훈', jiwon: '지원' };
var PERSON_COLOR = { '제훈': '#4A6E9B', '지원': '#B65A72' };
var TYPE_TXT = { expense: '지출', income: '수입', saving: '저축' };

function budgetDefaults() {
  return { '식비': 700000, '생활비': 500000, '교통비': 200000, '육아': 500000, '헌금': 0, '기타': 300000, '고정비': 800000 };
}
function defaultCardCfg(card) {
  var st = card.owner === 'jiwon' ? 25 : 14;
  return { totalLimit: 0, monthLimit: 0, statementDay: st, startDay: (st % 28) + 1, priorUsed: 0 };
}
function defaultSettings() {
  var cards = {};
  for (var i = 0; i < CARDS.length; i++) {
    if (CARDS[i].kind === 'credit') cards[CARDS[i].id] = defaultCardCfg(CARDS[i]);
  }
  return {
    budget: { total: 3000000, fallback: 0, cats: budgetDefaults() },
    cards: cards,
    actualPaid: {}
  };
}
function defaultDoc() {
  return {
    app: APP_NAME,
    version: DOC_VERSION,
    settings: defaultSettings(),
    txns: [],
    fund: { principal: 0, weeks: [] },
    savingInfo: null,
    assets: { savings: 0, pension: 0, pensionRate: 0, military: 0, emergency: 0 },
    savingAccounts: [],
    fundAccounts: [],
    pensionAccounts: [],
    militaryAccounts: [],
    emergencyLogs: [],
    fundHistory: [],
    pensionHistory: [],
    assetHistory: [],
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

/* 카드 결제주기: 시작일 ~ 이용마감일(다음 달 시작일-1, 1일 시작이면 해당 월 말일), 결제일은 다음 달 statementDay */
function cycleRange(card, refISO) {
  var ref = refISO || todayISO();
  var d = new Date(ref + 'T12:00:00');
  var s = clamp(num(card && card.startDay) || 1, 1, 28);
  var payDay = clamp(num(card && card.statementDay) || 14, 1, 28);
  var y = d.getFullYear(), m = d.getMonth(), day = d.getDate();
  var start, end, pay;
  if (s === 1) {
    start = new Date(y, m, 1);
    end = new Date(y, m + 1, 0);
    pay = new Date(y, m + 1, payDay);
  } else {
    var baseY = y, baseM = (day >= s) ? m : (m - 1);
    start = new Date(baseY, baseM, s);
    end = new Date(baseY, baseM + 1, s - 1);
    pay = new Date(baseY, baseM + 1, payDay);
  }
  function fmt(dt) { return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate()); }
  return { start: fmt(start), end: fmt(end), pay: fmt(pay) };
}
/* 특정 결제월(ym, 예: '2026-12')에 결제되는 이용기간 반환 */
function cycleForPayMonth(card, ym) {
  var s = clamp(num(card && card.startDay) || 1, 1, 28);
  var payDay = clamp(num(card && card.statementDay) || 14, 1, 28);
  var prevYm = shiftYM(ym, -1);
  var start, end;
  if (s === 1) {
    start = prevYm + '-01';
    end = prevYm + '-' + pad2(daysInMonth(prevYm));
  } else {
    start = prevYm + '-' + pad2(s);
    end = ym + '-' + pad2(s - 1);
  }
  return { start: start, end: end, pay: ym + '-' + pad2(payDay) };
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
    if (d.settings.actualPaid && typeof d.settings.actualPaid === 'object') {
      out.settings.actualPaid = JSON.parse(JSON.stringify(d.settings.actualPaid));
    }
    var b = d.settings.budget || {};
    out.settings.budget.total = num(b.total) || 0;
    out.settings.budget.fallback = num(b.fallback) || 0;
    out.settings.budget.cats = {};
    EXP_CATS.forEach(function (c) {
      out.settings.budget.cats[c] = num(b.cats && b.cats[c]) || 0;
    });

    var src = (d.settings.cards && typeof d.settings.cards === 'object') ? d.settings.cards : {};
    /* 카드 id로 저장된 새 구조인지 확인. 아니면 예전 {jehun:{}, jiwon:{}} 구조. */
    var legacy = true;
    for (var k in src) {
      if (Object.prototype.hasOwnProperty.call(src, k) && CARD_BY_ID[k]) { legacy = false; break; }
    }
    var inherited = {};
    for (var i = 0; i < CARDS.length; i++) {
      var card = CARDS[i];
      if (card.kind !== 'credit') continue;
      var tgt = out.settings.cards[card.id];
      var s = null;
      if (src[card.id] && typeof src[card.id] === 'object') s = src[card.id];
      else if (legacy && src[card.owner] && typeof src[card.owner] === 'object' && !inherited[card.owner]) {
        inherited[card.owner] = true;
        s = src[card.owner];
      }
      if (s) {
        tgt.totalLimit = num(s.totalLimit);
        tgt.monthLimit = num(s.monthLimit);
        tgt.statementDay = clamp(num(s.statementDay) || tgt.statementDay, 1, 28);
        tgt.startDay = clamp(num(s.startDay) || tgt.startDay, 1, 28);
        tgt.priorUsed = num(s.priorUsed);
      }
    }
  }
  out.txns = Array.isArray(d.txns) ? d.txns.filter(validTxn).map(cleanTxn) : [];
  if (d.fund && typeof d.fund === 'object') {
    out.fund.name = String(d.fund.name || '').slice(0, 80);
    out.fund.principal = num(d.fund.principal);
    out.fund.weeks = Array.isArray(d.fund.weeks) ? d.fund.weeks.filter(function (w) {
      return w && /^\d{4}-\d{2}-\d{2}$/.test(String(w.d || ''));
    }).map(function (w) {
      return { d: String(w.d), r: num(w.r), mode: (w.mode === 'cum' ? 'cum' : 'weekly') };
    }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }) : [];
  }
  if (d.savingInfo && typeof d.savingInfo === 'object') {
    out.savingInfo = {
      name: String(d.savingInfo.name || '').slice(0, 80),
      start: String(d.savingInfo.start || ''),
      end: String(d.savingInfo.end || ''),
      balance: num(d.savingInfo.balance),
      rate: num(d.savingInfo.rate)
    };
  }
  if (d.assets && typeof d.assets === 'object') {
    out.assets = {
      savings: num(d.assets.savings),
      pension: num(d.assets.pension),
      pensionRate: num(d.assets.pensionRate),
      military: num(d.assets.military),
      emergency: num(d.assets.emergency)
    };
  }
  function cleanStatus(st) { return (st === 'matured' || st === 'canceled') ? st : 'active'; }
  out.savingAccounts = Array.isArray(d.savingAccounts) ? d.savingAccounts.filter(function (x) { return x && x.id; }).map(function (x) {
    return { id: String(x.id), name: String(x.name || '적금'), start: String(x.start || ''), end: String(x.end || ''), rate: num(x.rate), balance: num(x.balance), status: cleanStatus(x.status), memo: String(x.memo || '') };
  }) : [];
  out.fundAccounts = Array.isArray(d.fundAccounts) ? d.fundAccounts.filter(function (x) { return x && x.id; }).map(function (x) {
    return { id: String(x.id), name: String(x.name || '펀드'), principal: num(x.principal), value: num(x.value), rate: num(x.rate), date: String(x.date || ''), status: cleanStatus(x.status), memo: String(x.memo || '') };
  }) : [];
  out.pensionAccounts = Array.isArray(d.pensionAccounts) ? d.pensionAccounts.filter(function (x) { return x && x.id; }).map(function (x) {
    return {
      id: String(x.id), name: String(x.name || '연금저축펀드'),
      qty: num(x.qty), buyAmt: num(x.buyAmt),
      balance: num(x.balance), rate: num(x.rate),
      date: String(x.date || ''), status: cleanStatus(x.status), memo: String(x.memo || '')
    };
  }) : [];
  out.militaryAccounts = Array.isArray(d.militaryAccounts) ? d.militaryAccounts.filter(function (x) { return x && x.id; }).map(function (x) {
    return { id: String(x.id), name: String(x.name || '군인공제회 퇴직급여'), balance: num(x.balance), rate: num(x.rate), status: cleanStatus(x.status), memo: String(x.memo || '') };
  }) : [];
  out.emergencyLogs = Array.isArray(d.emergencyLogs) ? d.emergencyLogs.filter(function (x) { return x && x.id; }).map(function (x) {
    return { id: String(x.id), date: String(x.date || todayISO()), bank: String(x.bank || '비상금 통장'), kind: (x.kind === 'out' ? 'out' : 'in'), amount: Math.max(0, num(x.amount)), memo: String(x.memo || ''), txnId: String(x.txnId || '') };
  }).sort(function (a, b) { return a.date > b.date ? -1 : (a.date < b.date ? 1 : 0); }) : [];
  function cleanHist(arr) {
    return Array.isArray(arr) ? arr.filter(function (x) { return x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.d || '')); }).map(function (x) {
      return { d: String(x.d), value: num(x.value), rate: num(x.rate) };
    }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).slice(-180) : [];
  }
  out.fundHistory = cleanHist(d.fundHistory);
  out.pensionHistory = cleanHist(d.pensionHistory);
  out.assetHistory = Array.isArray(d.assetHistory) ? d.assetHistory.filter(function (x) { return x && /^\d{4}-\d{2}-\d{2}$/.test(String(x.d || '')); }).map(function (x) {
    return { d: String(x.d), total: num(x.total) };
  }).sort(function (a, b) { return a.d < b.d ? -1 : 1; }).slice(-365) : [];
  out.deleted = Array.isArray(d.deleted) ? d.deleted.filter(function (x) { return x && x.id; }).slice(-400) : [];
  out.updatedAt = d.updatedAt || null;
  return out;
}
function validTxn(t) {
  if (!t || typeof t !== 'object') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t.date || ''))) return false;
  if (['expense', 'income', 'saving'].indexOf(t.type) < 0) return false;
  var a = num(t.amount);
  if (!a) return false;
  /* 음수는 지출의 '환불'만 허용 (수입·저축은 양수만) */
  if (a < 0 && t.type !== 'expense') return false;
  return true;
}
/* 지출의 음수 금액 = 환불 */
function isRefund(t) { return !!t && t.type === 'expense' && num(t.amount) < 0; }
var OWNER_ALIAS = { '제훈': 'jehun', '지원': 'jiwon', '부부': '부부', 'jehun': 'jehun', 'jiwon': 'jiwon' };

/* 지출 범위: 부부 공동(couple) / 개인(personal) */
function scopeOf(t) {
  if (t.scope === 'personal' || t.scope === 'couple') return t.scope;
  if (t.shared === true || t.owner === '부부') return 'couple';
  return 'personal';
}
function cleanTxn(t) {
  var type = t.type;
  var owner = OWNER_ALIAS[t.owner] || '부부';
  var scope = scopeOf({ scope: t.scope, shared: t.shared, owner: owner });
  if (type !== 'expense') scope = (owner === '부부') ? 'couple' : 'personal';

  var method = LEGACY_METHOD[t.method] || t.method;
  if (METHODS.indexOf(method) < 0) method = (type === 'expense') ? '부부체크' : CASH_NAME;

  var cat, sub = '';
  if (type === 'expense') {
    if (scope === 'personal') {
      cat = PERSONAL_CAT;
      sub = PERSONAL_SUBS.indexOf(t.sub) >= 0 ? t.sub : '기타';
    } else {
      cat = EXP_CATS.indexOf(t.cat) >= 0 ? t.cat : EXP_CATS[0];
      var subs = SUBCATS[cat] || [];
      sub = subs.indexOf(t.sub) >= 0 ? t.sub : (subs[0] || '');
    }
  } else {
    var cats = type === 'income' ? INC_CATS : SAV_CATS;
    cat = cats.indexOf(t.cat) >= 0 ? t.cat : cats[0];
  }

  var amount = Math.round(num(t.amount));
  var inst = clamp(Math.round(num(t.inst)) || 1, 1, 36);
  /* 환불(음수 지출)은 일시불로만 기록한다 — 할부 회차 계산이 꼬이지 않게 */
  if (amount < 0) inst = 1;

  return {
    id: String(t.id || uid()),
    date: String(t.date),
    type: type,
    scope: scope,
    cat: cat,
    sub: sub,
    amount: amount,
    inst: inst,
    skipCard: !!t.skipCard,
    method: method,
    owner: owner,
    shared: scope === 'couple',
    memo: String(t.memo || '').slice(0, 80),
    created: t.created || null
  };
}

function addMonthsISO(iso, addM) {
  var y = Number(String(iso).slice(0, 4)), m = Number(String(iso).slice(5, 7)) - 1, d = Number(String(iso).slice(8, 10));
  var totalM = y * 12 + m + addM;
  var ny = Math.floor(totalM / 12), nm = totalM % 12;
  var ym = ny + '-' + pad2(nm + 1);
  return ym + '-' + pad2(Math.min(d, daysInMonth(ym)));
}
function instParts(t) {
  var n = clamp(Math.round(num(t && t.inst)) || 1, 1, 36);
  var amt = Math.round(num(t && t.amount));
  if (n <= 1) return [{ date: t.date, amount: amt, idx: 1, total: 1 }];
  var base = Math.floor(amt / n);
  var rem = amt - base * n;
  var out = [];
  for (var k = 0; k < n; k++) {
    out.push({ date: addMonthsISO(t.date, k), amount: base + (k === 0 ? rem : 0), idx: k + 1, total: n });
  }
  return out;
}

/* ---------------- 저장 ---------------- */
function storeKey() { return 'jwon-budget-v2:' + ROOM; }
function loadLocal() {
  var raw = null;
  var keys = [storeKey(), 'jwon-budget-v1:' + ROOM];
  /* 예전 유추 가능한 방 코드(LEGACY_ROOMS)로 이 기기에 저장해 둔 내용도 이어 쓴다 */
  if (typeof LEGACY_ROOMS !== 'undefined') {
    for (var k in LEGACY_ROOMS) {
      if (LEGACY_ROOMS.hasOwnProperty(k)) keys.push('jwon-budget-v2:' + k, 'jwon-budget-v1:' + k);
    }
  }
  for (var i = 0; i < keys.length && !raw; i++) {
    try { raw = localStorage.getItem(keys[i]); } catch (e) { raw = null; }
  }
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
  /* 기기 시계가 조금 느려도 방금 고친 내용이 지난 상태보다는 새것으로 남게 */
  var now = Date.now();
  var prev = Date.parse(DB.updatedAt || '') || 0;
  DB.updatedAt = new Date(Math.max(now, prev + 1)).toISOString();
  saveLocal();
}

/* ---------------- 조회 도우미 ---------------- */
function isShared(t) { return scopeOf(t) === 'couple'; }
function monthTxns(ym, list) {
  list = list || DB.txns;
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (!(num(t.inst) > 1)) {
      if (t.date.slice(0, 7) === ym) out.push(t);
    } else {
      var parts = instParts(t);
      for (var k = 0; k < parts.length; k++) {
        var p = parts[k];
        if (p.date.slice(0, 7) === ym) {
          out.push({
            id: t.id, date: p.date, type: t.type, scope: t.scope, cat: t.cat, sub: t.sub,
            amount: p.amount, inst: t.inst, method: t.method, owner: t.owner, shared: t.shared,
            memo: (t.memo ? t.memo + ' ' : '') + '(' + p.idx + '/' + p.total + '할부)',
            created: t.created
          });
        }
      }
    }
  }
  return out;
}
/* ---------------- 카드 대금일(청구월) 기준 조회 ----------------
   신용카드 지출은 '실제 결제일'이 아니라 그 결제일에 청구되는 이용기간으로 묶는다.
   (예: 12/1 결제 · 1/14 청구 → 2027-01 내역)
   체크카드·현금·이체·수입·저축은 대금일이 없으므로 거래일 기준 그대로. */
function isCreditExpense(t) {
  if (!t || t.type !== 'expense') return false;
  var c = CARD_BY_NAME[t.method];
  return !!(c && c.kind === 'credit');
}
/* 해당 결제월(ym)에 청구되는 이용기간 */
function payCycleOf(t, ym) {
  if (!isCreditExpense(t)) return null;
  var c = CARD_BY_NAME[t.method];
  var cfg = cardCfg(c.id) || defaultCardCfg(c);
  return cycleForPayMonth(cfg, ym);
}
/* 한 거래가 그 결제월(ym)에 보여야 하는 행들 (할부는 그 달 회차만) */
function payMonthRows(t, ym) {
  var parts = instParts(t);
  var r = payCycleOf(t, ym);
  var out = [];
  for (var k = 0; k < parts.length; k++) {
    var p = parts[k];
    var hit = r ? inRange(p.date, r.start, r.end) : (p.date.slice(0, 7) === ym);
    if (!hit) continue;
    if (!r && parts.length === 1) { out.push(t); continue; }
    out.push({
      id: t.id, date: p.date, type: t.type, scope: t.scope, cat: t.cat, sub: t.sub,
      amount: p.amount, inst: t.inst, method: t.method, owner: t.owner, shared: t.shared,
      memo: (t.memo ? t.memo + ' ' : '') + (parts.length > 1 ? '(' + p.idx + '/' + p.total + '할부)' : ''),
      created: t.created,
      /* 신용카드 행이면 어느 달 카드값인지 */
      billing: !!r, payYm: r ? ym : '', payDate: r ? r.pay : ''
    });
  }
  return out;
}
function sumOf(list, type) {
  var s = 0;
  for (var i = 0; i < list.length; i++) if (list[i].type === type) s += list[i].amount;
  return s;
}
/* 메인 총지출: 지출 중 EXCLUDE_TOTAL_CATS(체험단)를 뺀 합계 */
function sumExpenseTotal(list) {
  var s = 0;
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (t.type !== 'expense' || EXCLUDE_TOTAL_CATS[t.cat]) continue;
    s += t.amount;
  }
  return s;
}
function sumCat(list, cat) {
  var s = 0;
  for (var i = 0; i < list.length; i++) if (list[i].type === 'expense' && list[i].cat === cat) s += list[i].amount;
  return s;
}
function sumSub(list, cat, sub) {
  var s = 0;
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (t.type === 'expense' && t.cat === cat && t.sub === sub) s += t.amount;
  }
  return s;
}
function subTotals(list, cat) {
  var o = {};
  (SUBCATS[cat] || []).forEach(function (s) { o[s] = 0; });
  for (var i = 0; i < list.length; i++) {
    var t = list[i];
    if (t.type === 'expense' && t.cat === cat && o[t.sub] !== undefined) o[t.sub] += t.amount;
  }
  return o;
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
  /* 환불만 있는 결제수단도 음수 합계로 보여 준다 */
  return METHODS.filter(function (m) { return o[m] !== 0; }).map(function (m) { return { m: m, v: o[m] }; });
}
function sortTxns(list) {
  return list.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (b.created || '') < (a.created || '') ? -1 : 1;
  });
}
function matchesQuery(t, q) {
  if (!q) return true;
  var s = (t.memo + ' ' + t.cat + ' ' + t.sub + ' ' + t.method + ' ' + TYPE_TXT[t.type] +
    (isRefund(t) ? ' 환불' : '')).toLowerCase();
  return s.indexOf(q.toLowerCase()) >= 0;
}

/* ---------------- 카드 도우미 ---------------- */
function cardOf(method) { return CARD_BY_NAME[method] || null; }
function cardCfg(cardId) { return DB.settings.cards[cardId] || null; }
function creditCardsOf(person) {
  return CARDS.filter(function (c) { return c.kind === 'credit' && c.owner === person; });
}
function checkCardsOf(person) {
  return CARDS.filter(function (c) { return c.kind === 'check' && (c.owner === person || c.owner === '부부'); });
}
function firstCreditName(person) {
  var a = creditCardsOf(person);
  return a.length ? a[0].name : '부부체크';
}
function cardOwnerName(method) {
  var c = CARD_BY_NAME[method];
  return c ? c.owner : '';
}

/* 카드 사용액: 그 카드로 결제한 지출 전부 (공동/개인 합산) */
function cardUsage(cardName, list) {
  var arr = list || DB.txns;
  var s = 0;
  for (var i = 0; i < arr.length; i++) {
    var t = arr[i];
    if (t.type === 'expense' && t.method === cardName) s += t.amount;
  }
  return s;
}
function cardUsageAll(cardName) { return cardUsage(cardName, DB.txns); }
/* 아직 결제일이 지나지 않은 미결제 카드 사용액 (결제일 다음 날부터 자동 차감, 할부는 남은 회차만) */
function cardUsageUnpaid(cardName) {
  var c = CARD_BY_NAME[cardName];
  var cfg = c ? cardCfg(c.id) : null;
  if (!cfg) return cardUsageAll(cardName);
  var today = todayISO();
  var s = 0;
  for (var i = 0; i < DB.txns.length; i++) {
    var t = DB.txns[i];
    if (t.type !== 'expense' || t.method !== cardName || t.skipCard) continue;
    var parts = instParts(t);
    for (var k = 0; k < parts.length; k++) {
      var cyc = cycleRange(cfg, parts[k].date);
      if (!cyc.pay || cyc.pay >= today) s += parts[k].amount;
    }
  }
  return s;
}
function cardUsageMonth(cardName, ym) {
  var s = 0;
  var arr = monthTxns(ym);
  for (var i = 0; i < arr.length; i++) {
    var t = arr[i];
    if (t.type === 'expense' && t.method === cardName && !t.skipCard) s += t.amount;
  }
  return s;
}
function cardUsageCycle(cardName, refISO) {
  var c = CARD_BY_NAME[cardName];
  var cfg = c ? cardCfg(c.id) : null;
  if (!cfg) return { used: 0, range: null };
  var r = cycleRange(cfg, refISO);
  var s = 0;
  for (var i = 0; i < DB.txns.length; i++) {
    var t = DB.txns[i];
    if (t.type !== 'expense' || t.method !== cardName || t.skipCard) continue;
    var parts = instParts(t);
    for (var k = 0; k < parts.length; k++) {
      if (inRange(parts[k].date, r.start, r.end)) s += parts[k].amount;
    }
  }
  return { used: s, range: r };
}
function cardUsageByPayMonth(cardName, ym) {
  var c = CARD_BY_NAME[cardName];
  var cfg = c ? cardCfg(c.id) : null;
  if (!cfg) return { used: 0, range: null };
  var r = cycleForPayMonth(cfg, ym);
  var s = 0;
  for (var i = 0; i < DB.txns.length; i++) {
    var t = DB.txns[i];
    if (t.type !== 'expense' || t.method !== cardName || t.skipCard) continue;
    var parts = instParts(t);
    for (var k = 0; k < parts.length; k++) {
      if (inRange(parts[k].date, r.start, r.end)) s += parts[k].amount;
    }
  }
  return { used: s, range: r };
}
/* 카드 결제주기(청구월)에 청구되는 이용 내역 — 카드값 자세히 보기
   cardUsageByPayMonth 와 같은 기준(할부 회차·환불·skipCard)으로 항목을 만든다. */
function cardCycleRows(cardName, ym) {
  var c = CARD_BY_NAME[cardName];
  var cfg = c ? cardCfg(c.id) : null;
  if (!cfg) return { rows: [], range: null, total: 0 };
  var r = cycleForPayMonth(cfg, ym);
  var rows = [];
  for (var i = 0; i < DB.txns.length; i++) {
    var t = DB.txns[i];
    if (t.type !== 'expense' || t.method !== cardName || t.skipCard) continue;
    var parts = instParts(t);
    for (var k = 0; k < parts.length; k++) {
      var p = parts[k];
      if (!inRange(p.date, r.start, r.end)) continue;
      rows.push({
        id: t.id, date: p.date, amount: p.amount, memo: t.memo,
        cat: t.cat, sub: t.sub, scope: t.scope, owner: t.owner,
        shared: (t.scope === 'couple'), refund: (num(t.amount) < 0),
        inst: num(t.inst), idx: p.idx, total: p.total
      });
    }
  }
  /* 최근 결제일이 위로 */
  rows.sort(function (a, b) { return a.date === b.date ? 0 : (a.date < b.date ? 1 : -1); });
  var total = 0;
  for (var j = 0; j < rows.length; j++) total += num(rows[j].amount);
  return { rows: rows, range: r, total: total };
}

/* 카드의 공동 사용액 (월) */
function cardSharedUsage(cardName, ym) {
  var s = 0;
  var arr = monthTxns(ym).filter(isShared);
  for (var i = 0; i < arr.length; i++) {
    var t = arr[i];
    if (t.type === 'expense' && t.method === cardName) s += t.amount;
  }
  return s;
}

/* 메인/부부가 보는 공동 내역 */
function sharedTxns(ym) {
  return monthTxns(ym).filter(isShared);
}
/* 개인 탭 내역: 그 사람이 기록했거나, 그 사람 카드로 결제한 것
   → 신용카드 지출은 카드 대금일(청구월) 기준, 나머지는 거래일 기준 */
function personTxns(person, ym) {
  var out = [];
  for (var i = 0; i < DB.txns.length; i++) {
    var t = DB.txns[i];
    if (!(t.owner === person || cardOwnerName(t.method) === person)) continue;
    var rows = payMonthRows(t, ym);
    for (var k = 0; k < rows.length; k++) out.push(rows[k]);
  }
  return out;
}
/* 그 사람의 개인지출(공동 제외) */
function personalOnly(person, ym) {
  return personTxns(person, ym).filter(function (t) {
    return t.type === 'expense' && !isShared(t) && t.owner === person;
  });
}

/* 월말 정산 */
function settlement(ym) {
  var list = monthTxns(ym);
  var couple = list.filter(isShared);
  /* 공동 지출 합계는 총지출 기준(체험단 제외). 카드별 공동 사용액·정산액은 실제 카드 결제 기준이라 체험단 포함 */
  var out = { totalShared: sumExpenseTotal(couple), people: {}, transferTotal: 0 };
  ['jehun', 'jiwon'].forEach(function (p) {
    var cards = [];
    var paidByCard = 0;
    creditCardsOf(p).forEach(function (c) {
      var s = cardSharedUsage(c.name, ym);
      cards.push({ id: c.id, name: c.name, shared: s });
      paidByCard += s;
    });
    var commonForPersonal = 0; // 공동 체크카드로 결제한 이 사람 개인지출 → 이 사람이 공동통장에 넣을 돈
    list.forEach(function (t) {
      if (t.type === 'expense' && !isShared(t) && t.owner === p && t.method === '부부체크') commonForPersonal += t.amount;
    });
    var net = paidByCard - commonForPersonal;
    out.people[p] = { cards: cards, paidByCard: paidByCard, commonForPersonal: commonForPersonal, net: net };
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
  var head = ['날짜', '구분', '중분류', '소분류', '결제수단', '공동/개인', '금액', '메모'];
  var lines = [head.map(csvEscape).join(',')];
  sortTxns(list).forEach(function (t) {
    lines.push([
      t.date, isRefund(t) ? '환불' : TYPE_TXT[t.type], t.cat, t.sub,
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
  function row(day, type, scope, cat, sub, amount, method, owner, memo, month) {
    return cleanTxn({
      id: 'sample-' + (month || y) + '-' + day + '-' + cat + '-' + sub + '-' + amount,
      date: (month || y) + '-' + day,
      type: type, scope: scope, cat: cat, sub: sub,
      amount: amount, method: method, owner: owner, memo: memo,
      created: new Date().toISOString()
    });
  }
  var txns = [
    /* 지난달: 게이지 기준이 되는 전체 수입 + 고정비 */
    row('03', 'income', 'couple', '정기월급', '', 3200000, CASH_NAME, '부부', '제훈 월급', prev),
    row('03', 'income', 'couple', '정기월급', '', 2400000, CASH_NAME, '부부', '지원 월급', prev),
    row('05', 'expense', 'couple', '고정비', '대출금', 780000, '부부체크', '부부', '주택담보대출', prev),
    row('05', 'expense', 'couple', '고정비', '통신', 129000, '지원 삼성신카', 'jiwon', '통신비', prev),
    row('08', 'expense', 'couple', '고정비', '구독료', 21000, '지원 현대신카', 'jiwon', '넷플릭스', prev),

    /* 이번 달 수입 */
    row('03', 'income', 'couple', '정기월급', '', 3200000, CASH_NAME, '부부', '제훈 월급'),
    row('03', 'income', 'couple', '정기월급', '', 2400000, CASH_NAME, '부부', '지원 월급'),

    /* 고정비 */
    row('05', 'expense', 'couple', '고정비', '대출금', 780000, '부부체크', '부부', '주택담보대출'),
    row('05', 'expense', 'couple', '고정비', '관리비', 185000, '부부체크', '부부', '아파트 관리비'),
    row('05', 'expense', 'couple', '고정비', '통신', 129000, '지원 삼성신카', 'jiwon', '통신비'),
    row('08', 'expense', 'couple', '고정비', '구독료', 21000, '지원 현대신카', 'jiwon', '넷플릭스·유튜브'),
    row('10', 'expense', 'couple', '고정비', '보험료', 96000, '제훈 국민신카', 'jehun', '실손보험'),

    /* 식비 */
    row('06', 'expense', 'couple', '식비', '장보기', 84500, '부부체크', '부부', '이마트 장보기'),
    row('09', 'expense', 'couple', '식비', '배달', 32000, '지원 삼성신카', 'jiwon', '배달 치킨'),
    row('12', 'expense', 'couple', '식비', '외식', 46000, '제훈 농협신카', 'jehun', '동탄 고기집'),
    row('16', 'expense', 'couple', '식비', '카페·간식', 12800, CASH_NAME, '부부', '카페'),

    /* 생활비 */
    row('14', 'expense', 'couple', '생활비', '주방용품', 54000, '지원 현대신카', 'jiwon', '프라이팬'),
    row('16', 'expense', 'couple', '생활비', '생활용품', 21900, '부부체크', '부부', '세탁세제'),

    /* 교통비 */
    row('18', 'expense', 'couple', '교통비', '코나 기름', 60000, '제훈 농협신카', 'jehun', '코나 주유'),
    row('19', 'expense', 'couple', '교통비', '레이 기름', 55000, '지원 삼성신카', 'jiwon', '레이 주유'),
    row('19', 'expense', 'couple', '교통비', '차량·교통 기타', 1250, '부부체크', '부부', '버스'),

    /* 육아 */
    row('20', 'expense', 'couple', '육아', '', 129000, '지원 현대신카', 'jiwon', '아기 기저귀'),
    row('21', 'expense', 'couple', '육아', '', 39000, '부부체크', '부부', '젖병 세정제'),

    /* 기타 */
    row('11', 'expense', 'couple', '기타', '경조사비', 100000, '부부체크', '부부', '친구 결혼식'),
    row('17', 'expense', 'couple', '기타', '병원비', 12000, CASH_NAME, '부부', '산부인과 수납'),
    row('22', 'expense', 'couple', '기타', '미용', 35000, '지원 삼성신카', 'jiwon', '헤어'),
    row('23', 'expense', 'couple', '기타', '그외', 12000, '부부체크', 'jehun', '생필품'),

    /* 개인지출 */
    row('15', 'expense', 'personal', PERSONAL_CAT, '모임', 45000, '제훈 국민신카', 'jehun', '제훈 회식'),
    row('21', 'expense', 'personal', PERSONAL_CAT, '취미·운동', 60000, '제훈 농협신카', 'jehun', '테니스 레슨'),
    row('13', 'expense', 'personal', PERSONAL_CAT, '쇼핑', 78000, '지원 현대신카', 'jiwon', '임부복'),
    row('20', 'expense', 'personal', PERSONAL_CAT, '모임', 32000, '지원 삼성신카', 'jiwon', '친구 모임'),
    row('24', 'expense', 'personal', PERSONAL_CAT, '기타', 15000, '부부체크', 'jiwon', '개인 생필품'),
    row('27', 'expense', 'couple', '식비', '장보기', 45000, '지원 농협신카', 'jiwon', '이번 주 장보기'),
    row('28', 'expense', 'couple', '식비', '카페·간식', 8500, '지원 현대신카', 'jiwon', '카페'),
    row('28', 'expense', 'couple', '생활비', '생활용품', 32000, '지원 삼성신카', 'jiwon', '생필품'),

    /* 저축 */
    row('05', 'saving', 'couple', '적금', '', 500000, CASH_NAME, '부부', '주택청약'),
    row('05', 'saving', 'couple', '펀드', '', 300000, CASH_NAME, '부부', '펀드 자동이체'),
    row('25', 'saving', 'couple', '비상금', '', 200000, CASH_NAME, '부부', '비상금 통장')
  ];
  var doc = defaultDoc();
  doc.txns = txns;
  /* 카드 한도 예시 */
  var cfg = doc.settings.cards;
  cfg.jehun_nh.totalLimit = 5000000; cfg.jehun_nh.monthLimit = 1500000;
  cfg.jehun_kb.totalLimit = 3000000; cfg.jehun_kb.monthLimit = 800000;
  cfg.jiwon_nh.totalLimit = 3000000; cfg.jiwon_nh.monthLimit = 1000000;
  cfg.jiwon_hyundai.totalLimit = 2000000; cfg.jiwon_hyundai.monthLimit = 700000;
  cfg.jiwon_samsung.totalLimit = 4000000; cfg.jiwon_samsung.monthLimit = 1200000;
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

/* ---------------- 자산 통합 계산 ---------------- */
function calcAssetsSummary() {
  var ast = DB.assets || {};
  var savArr = Array.isArray(DB.savingAccounts) ? DB.savingAccounts : [];
  var fundArr = Array.isArray(DB.fundAccounts) ? DB.fundAccounts : [];
  var penArr = Array.isArray(DB.pensionAccounts) ? DB.pensionAccounts : [];
  var emgArr = Array.isArray(DB.emergencyLogs) ? DB.emergencyLogs : [];

  var sav = 0;
  if (savArr.length) {
    savArr.forEach(function (x) { if (x.status === 'active') sav += num(x.balance); });
  } else {
    sav = num(ast.savings) || (DB.savingInfo ? num(DB.savingInfo.balance) : 0);
  }

  var fund = 0, fundPrincipal = 0;
  if (fundArr.length) {
    fundArr.forEach(function (x) {
      if (x.status === 'active') {
        fund += num(x.value);
        fundPrincipal += num(x.principal);
      }
    });
  } else {
    var fc = fundCalc();
    fund = Math.round(fc.value);
    fundPrincipal = fc.principal;
  }

  var pen = 0;
  if (penArr.length) {
    penArr.forEach(function (x) { if (x.status === 'active') pen += num(x.balance); });
  } else {
    pen = num(ast.pension);
  }

  var emg = 0;
  var emgBanks = {};
  if (emgArr.length) {
    emgArr.forEach(function (x) {
      var delta = x.kind === 'out' ? -num(x.amount) : num(x.amount);
      emg += delta;
      var bk = x.bank || '비상금 통장';
      emgBanks[bk] = (emgBanks[bk] || 0) + delta;
    });
  } else {
    emg = num(ast.emergency);
  }

  var milArr = DB.militaryAccounts || [];
  var mil = 0;
  if (milArr.length) {
    milArr.forEach(function (x) { if (x.status === 'active') mil += num(x.balance); });
  } else {
    mil = num(ast.military);
  }
  return {
    savings: sav,
    fund: fund,
    fundPrincipal: fundPrincipal,
    pension: pen,
    military: mil,
    emergency: Math.max(0, emg),
    emgBanks: emgBanks,
    total: sav + fund + pen + mil + Math.max(0, emg)
  };
}

