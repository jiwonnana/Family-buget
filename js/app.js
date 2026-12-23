/* =========================================================
   app.js — 화면 이벤트 · 입력/설정 모달 · 저장 · 시작
   ========================================================= */
'use strict';

var sheetOpenFlag = false;
var cfCb = null;
var ed = null;
var fundMode = 'cum';
var toastTimer = null;

function sheetOpen() { return sheetOpenFlag; }
function flashSaved() {}

/* ---------------- toast / confirm ---------------- */
function toast(msg) {
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('on'); }, 2000);
}
function confirmDlg(title, text, okLabel, cb, danger) {
  document.getElementById('cfTitle').textContent = title;
  document.getElementById('cfText').innerHTML = String(text).replace(/\n/g, '<br>');
  var yes = document.getElementById('cfYes');
  yes.textContent = okLabel || '확인';
  yes.className = 'yes' + (danger ? ' danger' : '');
  cfCb = cb;
  document.getElementById('cfWrap').hidden = false;
}
function closeConfirm(ok) {
  document.getElementById('cfWrap').hidden = true;
  var cb = cfCb; cfCb = null;
  if (ok && cb) cb();
}

/* ---------------- sheet ---------------- */
function openSheet(html) {
  var w = document.getElementById('sheetWrap');
  document.getElementById('sheetInner').innerHTML = html;
  w.hidden = false;
  sheetOpenFlag = true;
  document.body.classList.add('lock');
  document.body.classList.add('sheet-open');
}
function closeSheet() {
  var w = document.getElementById('sheetWrap');
  w.hidden = true;
  document.getElementById('sheetInner').innerHTML = '';
  sheetOpenFlag = false;
  document.body.classList.remove('lock');
  document.body.classList.remove('sheet-open');
  if (typeof mergedLive === 'function') mergedLive();
  if (typeof updateFlushPending === 'function') updateFlushPending();
}

/* ---------------- 로컬/원격 문서 ---------------- */
function getLocalDoc() {
  return {
    app: APP_NAME, version: DOC_VERSION, settings: DB.settings, txns: DB.txns,
    fund: DB.fund, deleted: DB.deleted, updatedAt: DB.updatedAt,
    /* 자산·계좌도 함께 실어야 부부 탭 납입·메인 저축 연동·자산 수정이 공유 저장소에 남는다 */
    savingInfo: DB.savingInfo, assets: DB.assets,
    savingAccounts: DB.savingAccounts, fundAccounts: DB.fundAccounts, pensionAccounts: DB.pensionAccounts,
    militaryAccounts: DB.militaryAccounts, emergencyLogs: DB.emergencyLogs,
    fundHistory: DB.fundHistory, pensionHistory: DB.pensionHistory, assetHistory: DB.assetHistory
  };
}
function applyRemoteDoc(data, at, opts) {
  if (!data || typeof data !== 'object') return false;
  var inc = JSON.parse(JSON.stringify(data));
  inc.updatedAt = new Date(at || Date.now()).toISOString();
  var merged = mergeDocs(getLocalDoc(), inc);
  if (!merged.txns.length && !merged.updatedAt) return false;
  merged.updatedAt = inc.updatedAt;
  DB = merged;
  saveLocal(DB.updatedAt);
  render();
  if (!opts || !opts.silent) toast('다른 기기에서 바뀐 내용을 불러왔어요');
  return true;
}
function recordAssetSnapshot() {
  var as = calcAssetsSummary();
  var today = todayISO();
  DB.assetHistory = DB.assetHistory || [];
  var idx = DB.assetHistory.findIndex(function (x) { return x.d === today; });
  if (idx >= 0) DB.assetHistory[idx].total = as.total;
  else DB.assetHistory.push({ d: today, total: as.total });
  if (DB.assetHistory.length > 365) DB.assetHistory = DB.assetHistory.slice(-365);
}
function commit(msg) {
  recordAssetSnapshot();
  touch();
  render();
  if (typeof queuePush === 'function') queuePush();
  if (msg) toast(msg);
}

/* ---------------- 입력 모달 ---------------- */
function catsFor(type) {
  return type === 'expense' ? EXP_CATS : (type === 'income' ? INC_CATS : SAV_CATS);
}
function openEditor(opts) {
  opts = opts || {};
  if (opts.id) {
    var t = null;
    for (var i = 0; i < DB.txns.length; i++) if (DB.txns[i].id === opts.id) { t = DB.txns[i]; break; }
    if (!t) { toast('내역을 찾지 못했어요'); return; }
    ed = {
      id: t.id, type: t.type, scope: scopeOf(t), cat: t.cat, sub: t.sub,
      method: t.method, owner: t.owner,
      amount: t.type === 'expense' ? Math.abs(num(t.amount)) : t.amount,
      refund: t.type === 'expense' && num(t.amount) < 0,
      inst: clamp(num(t.inst) || 1, 1, 36),
      date: t.date, memo: t.memo
    };
  } else {
    var tab = opts.tab || UI.tab;
    var personTab = (tab === 'jehun' || tab === 'jiwon');
    var type = opts.type || 'expense';
    var owner = personTab ? tab : '부부';
    var scope;
    if (type !== 'expense') scope = (owner === '부부') ? 'couple' : 'personal';
    else scope = (opts.split === 'personal') ? 'personal' : 'couple';
    if (scope === 'personal' && owner === '부부') owner = UI.lastPerson || 'jiwon';

    var method;
    if (type !== 'expense') method = CASH_NAME;
    else if (scope === 'personal' || personTab) method = firstCreditName(owner);
    else method = '부부체크';

    var cat = catsFor(type)[0], sub = '';
    if (type === 'expense') {
      if (scope === 'personal') {
        cat = PERSONAL_CAT;
        sub = (opts.sub && PERSONAL_SUBS.indexOf(opts.sub) >= 0) ? opts.sub : PERSONAL_SUBS[0];
      } else {
        cat = (opts.cat && EXP_CATS.indexOf(opts.cat) >= 0) ? opts.cat : EXP_CATS[0];
        var subs = SUBCATS[cat] || [];
        sub = (opts.sub && subs.indexOf(opts.sub) >= 0) ? opts.sub : (subs[0] || '');
      }
    }
    ed = {
      id: null, type: type, scope: scope, cat: cat, sub: sub, method: method, owner: owner,
      amount: 0, refund: false, inst: 1,
      date: opts.date || (UI.ym === thisYM() ? todayISO() : isoOnDay(UI.ym, Math.min(Number(todayISO().slice(8, 10)), daysInMonth(UI.ym)))),
      memo: '',
      keepView: !!opts.keepView
    };
  }
  renderEditor();
}

function creditNote(method) {
  var c = CARD_BY_NAME[method];
  if (!c) return '';
  var cfg = cardCfg(c.id);
  if (!cfg) return '';
  var cyc = cardUsageCycle(method);
  var s = '이번 주기 ' + comma(cyc.used) + '원' + (num(cfg.monthLimit) > 0 ? ' / ' + comma(cfg.monthLimit) + '원' : ' · 한도 미설정');
  return '<div class="subnote">' + esc(method) + ' · ' + s + (cyc.range ? ' (' + md(cyc.range.start) + '~' + md(cyc.range.end) + ')' : '') + '</div>';
}
function subChipRow(label, subs) {
  return '<div class="fld"><div class="lab">' + label + '</div><div class="chips">' +
    subs.map(function (s) {
      return '<button class="chip schip' + (ed.sub === s ? ' on' : '') + '" data-act="ed-sub" data-v="' + esc(s) + '">' + esc(s) + '</button>';
    }).join('') + '</div></div>';
}
function switchScope(v) {
  if (v === 'personal') {
    if (ed.owner === '부부' || !ed.owner) ed.owner = UI.lastPerson || 'jiwon';
    ed.cat = PERSONAL_CAT;
    ed.sub = PERSONAL_SUBS[0];
    var co = cardOwnerName(ed.method);
    if (co !== ed.owner) ed.method = firstCreditName(ed.owner);
  } else {
    ed.cat = EXP_CATS[0];
    ed.sub = (SUBCATS[EXP_CATS[0]] || [])[0] || '';
    ed.method = (ed.owner === '부부') ? '부부체크' : firstCreditName(ed.owner);
  }
  ed.scope = v;
}

function renderEditor() {
  var type = ed.type;
  var isExp = type === 'expense';
  var personal = isExp && ed.scope === 'personal';
  var refund = isExp && !!ed.refund;
  var title = ed.id ? (refund ? '↩️ 환불 수정' : '내역 수정') : (isExp ? (refund ? '↩️ 환불 입력' : '지출 입력') : (type === 'income' ? '수입 입력' : '저축 입력'));
  var h = '';
  h += '<div class="sheethead"><h2>' + title + '</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>';
  h += '<div class="sheetbody">';
  h += '<div class="seg big">' +
    '<button data-act="ed-type" data-v="expense" class="' + (isExp ? 'on' : '') + '">지출</button>' +
    '<button data-act="ed-type" data-v="income" class="' + (type === 'income' ? 'on' : '') + '">수입</button>' +
    '<button data-act="ed-type" data-v="saving" class="' + (type === 'saving' ? 'on' : '') + '">저축</button>' +
  '</div>';

  h += '<label class="amountbox"><span class="cur">₩</span>' +
    '<input id="edAmount" type="text" inputmode="numeric" autocomplete="off" placeholder="0" value="' + (ed.amount ? comma(ed.amount) : '') + '"></label>';
  h += '<div class="quickamts">' +
    '<button data-act="amt-add" data-v="1000">+1천</button>' +
    '<button data-act="amt-add" data-v="10000">+1만</button>' +
    '<button data-act="amt-add" data-v="50000">+5만</button>' +
    '<button data-act="amt-add" data-v="100000">+10만</button>' +
    '<button class="clr" data-act="amt-clear">지우기</button></div>';

  if (isExp) {
    /* 0) 지출 / 환불 */
    h += '<div class="fld"><div class="lab">기록 종류</div><div class="seg2 scope2">' +
      '<button data-act="ed-kind" data-v="expense" class="' + (!refund ? 'on' : '') + '">💸 지출</button>' +
      '<button data-act="ed-kind" data-v="refund" class="' + (refund ? 'on rfon' : '') + '">↩️ 환불</button>' +
    '</div>' +
    (refund ? '<div class="subnote" style="color:#22646F">돌려받은 금액을 넣으면 <b>이 분류·결제수단 지출에서 차감</b>돼요. 환불은 일시불로 기록됩니다.</div>' : '') +
    '</div>';

    /* 1) 부부 공동 / 개인지출 */
    h += '<div class="fld"><div class="lab">지출 구분</div><div class="seg2 scope2">' +
      '<button data-act="ed-scope" data-v="couple" class="' + (!personal ? 'on' : '') + '">🤝 부부 공동</button>' +
      '<button data-act="ed-scope" data-v="personal" class="' + (personal ? 'on' : '') + '">🙋 개인지출</button>' +
    '</div></div>';

    if (personal) {
      h += '<div class="fld"><div class="lab">누구 개인지출인가요?</div><div class="chips">' +
        ['jehun', 'jiwon'].map(function (p) {
          return '<button class="chip pk-' + p + (ed.owner === p ? ' on' : '') + '" data-act="ed-owner" data-v="' + p + '">' + PEOPLE[p] + '</button>';
        }).join('') + '</div></div>';
      h += '<div class="fld"><div class="lab">중분류</div><div class="chips"><span class="chip on fixed">🙋 개인지출</span></div></div>';
      h += subChipRow('소분류', PERSONAL_SUBS);
    } else {
      h += '<div class="fld"><div class="lab">중분류</div><div class="chips">' +
        EXP_CATS.map(function (c) {
          return '<button class="chip' + (ed.cat === c ? ' on' : '') + '" data-act="ed-cat" data-v="' + esc(c) + '">' + CAT_ICON[c] + ' ' + esc(c) + '</button>';
        }).join('') + '</div></div>';
      var subs = SUBCATS[ed.cat] || [];
      if (subs.length) h += subChipRow('소분류', subs);
      else h += '<div class="subnote">‘' + esc(ed.cat) + '’는 소분류 없이 바로 저장돼요</div>';
    }

    /* 2) 결제수단 — 실제 카드 */
    var selCard = ed.method ? CARD_BY_NAME[ed.method] : null;
    var isCredit = !!(selCard && selCard.kind === 'credit');
    h += '<div class="fld"><div class="lab">결제수단</div><div class="chips pchips">' +
      METHODS.map(function (m) {
        var c = CARD_BY_NAME[m];
        var ok = (c.owner === 'jehun' || c.owner === 'jiwon') ? c.owner : (c.owner === '부부' ? 'couple' : 'none');
        return '<button class="chip mchip own-' + ok + (ed.method === m ? ' on' : '') + '" data-act="ed-method" data-v="' + esc(m) + '">' + esc(m) + '</button>';
      }).join('') + '</div>' +
      (isCredit ? creditNote(ed.method) : '') + '</div>';

    if (isCredit && !refund) {
      var instVal = clamp(num(ed.inst) || 1, 1, 36);
      var instPresets = [1, 2, 3, 6, 12];
      var isCustomInst = instPresets.indexOf(instVal) < 0;
      h += '<div class="fld"><div class="lab">결제 방식 (일시불 / 할부)</div><div class="chips">' +
        instPresets.map(function (n) {
          return '<button class="chip' + (instVal === n ? ' on' : '') + '" data-act="ed-inst" data-v="' + n + '">' + (n === 1 ? '일시불' : n + '개월') + '</button>';
        }).join('') +
        '<input id="edInstCustom" type="number" min="2" max="36" inputmode="numeric" placeholder="직접(개월)" value="' + (isCustomInst ? instVal : '') + '" style="width:82px;padding:6px 8px;border-radius:16px;border:1px solid ' + (isCustomInst ? '#E07A5F' : '#dfd6cd') + ';font-size:12px;text-align:center;background:#fff">' +
        '</div>' +
        (instVal > 1 && ed.amount > 0
          ? '<div class="subnote">매달 약 <b>' + comma(Math.floor(ed.amount / instVal)) + '원</b> × ' + instVal + '회 (결제일 지날 때마다 1회차씩 한도 복구)</div>'
          : (instVal > 1 ? '<div class="subnote">' + instVal + '개월 할부로 매달 결제주기에 나눠 반영돼요</div>' : '')) +
        '<label style="display:flex;align-items:center;gap:6px;margin-top:8px;font-size:12px;color:#5C5248;cursor:pointer"><input id="edSkipCard" type="checkbox"' + (ed.skipCard ? ' checked' : '') + '> 카드 청구액에 이미 포함됨 (카드값 이중 합산 제외)</label>' +
      '</div>';
    }

    var exclTotal = !personal && !!EXCLUDE_TOTAL_CATS[ed.cat];
    h += '<div class="note">' + (refund
      ? (exclTotal
        ? '환불은 <b>음수 지출</b>로 저장돼서 🎁 체험단 소계·카드 결제예정액에서 그만큼 빠져요. 체험단은 총지출에 넣지 않아요. 메인·부부 탭에 반영돼요.'
        : '환불은 <b>음수 지출</b>로 저장돼서 이번 달 총지출·분류별 지출·카드 결제예정액에서 그만큼 빠져요. ' +
          (personal ? '개인 탭에만 보여요.' : '메인·부부 탭에 반영돼요.'))
      : (personal
        ? '개인지출은 <b>메인 게이지에 들어가지 않고</b> ' + PEOPLE[ed.owner] + ' 탭에만 쌓여요.'
        : (exclTotal
          ? '🎁 체험단은 메인에 따로 보여 주고 <b>총지출·남은 예산에는 합산하지 않아요</b>. 본인 신용카드로 결제하면 그 카드 한도·청구액에는 그대로 잡혀요.'
          : '공동 지출은 <b>메인·부부 탭</b>에 반영되고, 본인 신용카드로 결제하면 그 카드 한도에도 함께 잡혀요.'))) + '</div>';
  } else {
    var cats = catsFor(type);
    h += '<div class="fld"><div class="lab">분류</div><div class="chips">' +
      cats.map(function (c) {
        var ic = type === 'income' ? INC_ICON[c] : SAV_ICON[c];
        return '<button class="chip' + (ed.cat === c ? ' on' : '') + '" data-act="ed-cat" data-v="' + esc(c) + '">' + ic + ' ' + esc(c) + '</button>';
      }).join('') + '</div></div>';
    if (ed.owner !== '부부') {
      h += '<div class="note">' + PEOPLE[ed.owner] + ' 개인 내역으로 저장돼요.</div>';
    }
    if (type === 'saving') {
      h += '<div class="note">저장하면 부부 탭 자산의 해당 계좌 잔액에도 함께 반영돼요. 수정·삭제하면 바뀐 차이만큼 되돌려요. 계좌가 여러 개면 메모에 계좌명을 적어 주세요.</div>';
    }
  }

  h += '<div class="io2" style="margin-top:12px">' +
    '<label class="field" style="flex:0 0 42%"><span>날짜</span><input id="edDate" type="date" value="' + esc(ed.date) + '"></label>' +
    '<label class="field" style="flex:1"><span>메모</span><input id="edMemo" type="text" maxlength="40" placeholder="예: 이마트 장보기" value="' + esc(ed.memo) + '"></label>' +
  '</div>';
  h += '<div class="edmsg" id="edMsg"></div>';
  h += '</div>';

  h += '<div class="sheetfoot">' +
    (ed.id ? '<button class="btn ghost" data-act="ed-delete">삭제</button>' : '') +
    '<button class="btn primary" data-act="ed-save">저장</button></div>';

  openSheet(h);
  setTimeout(function () {
    var a = document.getElementById('edAmount');
    if (a && !ed.id) { try { a.focus(); } catch (e) {} }
  }, 240);
}
function readEditorFields() {
  var a = document.getElementById('edAmount');
  var d = document.getElementById('edDate');
  var m = document.getElementById('edMemo');
  var ic = document.getElementById('edInstCustom');
  var sc = document.getElementById('edSkipCard');
  if (a) ed.amount = num(a.value);
  if (d && d.value) ed.date = d.value;
  if (m) ed.memo = m.value.slice(0, 40);
  if (sc) ed.skipCard = !!sc.checked;
  if (ic && String(ic.value).trim() !== '') {
    var iv = Math.round(num(ic.value));
    if (iv >= 2 && iv <= 36) ed.inst = iv;
  }
}
function saveEditor() {
  readEditorFields();
  if (!(ed.amount > 0)) {
    document.getElementById('edMsg').textContent = '금액을 입력해 주세요';
    var a = document.getElementById('edAmount');
    if (a) a.focus();
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ed.date)) { document.getElementById('edMsg').textContent = '날짜를 확인해 주세요'; return; }
  var owner = ed.owner;
  if (ed.type === 'expense' && ed.scope === 'couple') {
    var co = cardOwnerName(ed.method);
    owner = (co === 'jehun' || co === 'jiwon') ? co : '부부';
  }
  var isCred = ed.type === 'expense' && CARD_BY_NAME[ed.method] && CARD_BY_NAME[ed.method].kind === 'credit';
  /* 환불은 금액을 양수로 입력받아 음수 지출로 저장한다 (할부·카드중복 제외 없음) */
  var refund = ed.type === 'expense' && !!ed.refund;
  var signedAmount = refund ? -Math.abs(ed.amount) : ed.amount;
  var rec = cleanTxn({
    id: ed.id || uid(), date: ed.date, type: ed.type, scope: ed.scope, cat: ed.cat, sub: ed.sub,
    amount: signedAmount, inst: (isCred && !refund) ? clamp(num(ed.inst) || 1, 1, 36) : 1,
    skipCard: (isCred && !refund) ? !!ed.skipCard : false,
    method: ed.type === 'expense' ? ed.method : CASH_NAME,
    owner: owner, memo: ed.memo, created: new Date().toISOString()
  });
  var prevRec = null;
  if (ed.id) {
    for (var i = 0; i < DB.txns.length; i++) if (DB.txns[i].id === ed.id) { prevRec = DB.txns[i]; DB.txns[i] = rec; break; }
  } else {
    DB.txns.push(rec);
  }
  /* 저축이면 계좌 잔액에 차이만큼 반영(수정은 이전 효과 되돌리기 + 새 효과) */
  syncSavingToAsset(rec, prevRec);
  if (!ed.keepView && ed.date.slice(0, 7) !== UI.ym) UI.ym = ed.date.slice(0, 7);
  var wasEdit = !!ed.id;
  var savedMsg = wasEdit ? '수정했어요' : (refund ? '환불을 저장했어요 · ' + comma(rec.amount) + '원' : '저장했어요 · ' + comma(rec.amount) + '원');
  if (rec.type === 'saving' && SAVING_ACCOUNT_KIND[rec.cat] && !savingAccountFor(rec.cat, rec.memo)) savedMsg += ' · 계좌 미특정(잔액 그대로)';
  commit(savedMsg);
  closeSheet();
}
function deleteEditing() {
  if (!ed || !ed.id) return;
  var id = ed.id;
  confirmDlg('내역을 지울까요?', '지운 내역은 되돌릴 수 없어요.', '지우기', function () {
    var oldRec = null;
    for (var i = 0; i < DB.txns.length; i++) if (DB.txns[i].id === id) { oldRec = DB.txns[i]; break; }
    DB.txns = DB.txns.filter(function (t) { return t.id !== id; });
    DB.deleted = (DB.deleted || []).concat([{ id: id, at: Date.now() }]).slice(-300);
    syncSavingToAsset(null, oldRec);
    commit('지웠어요');
    closeSheet();
  }, true);
}

/* ---------------- 설정 ---------------- */
function openSettings(opts) {
  opts = opts || {};
  var b = DB.settings.budget;
  var h = '';
  h += '<div class="sheethead"><h2>⚙️ 설정</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>';
  h += '<div class="sheetbody">';

  /* 앱 버전 · 수동 새로고침 (맨 위 — 예전 화면이 보일 때 바로 찾을 수 있게) */
  h += '<div class="setsec"><h3>📱 앱 버전</h3>' +
    '<div class="sethelp" style="margin-top:0" id="appVer">지금 버전 <b>' +
    esc((typeof APP_BUILD === 'string' && APP_BUILD) ? APP_BUILD : '-') + '</b>' +
    ((typeof updateServerV === 'string' && updateServerV) ? ' · 서버 최신 <b>' + esc(updateServerV) + '</b>' : '') +
    '</div>' +
    '<button class="widebtn solid" data-act="force-update">🔄 최신 버전으로 새로고침</button>' +
    '<div class="sethelp">앱을 열 때마다 새 버전이 있는지 자동으로 확인해요. 그래도 예전 화면이 보이면 이 버튼을 눌러 주세요.</div></div>';

  h += '<div class="setsec"><h3>💰 월 예산</h3><div class="setgrid">' +
    '<label class="field full"><span>전체 예산 (원)</span><input id="st-total" inputmode="numeric" value="' + comma(b.total) + '"></label>' +
    '<label class="field full"><span>임시 기준 예산 (전달 수입이 없을 때만)</span><input id="st-fallback" inputmode="numeric" value="' + comma(b.fallback) + '"></label>' +
    EXP_CATS.filter(function (c) { return !NO_GAUGE_CATS[c]; }).map(function (c) {
      return '<label class="field"><span>' + CAT_ICON[c] + ' ' + c + '</span><input id="st-cat-' + c + '" inputmode="numeric" value="' + comma(b.cats[c]) + '"></label>';
    }).join('') + '</div>' +
    '<div class="sethelp">맨 위 게이지는 기본으로 <b>전달 전체 수입</b>을 기준으로 해요. 전달 수입이 0원일 때만 아래 임시 기준 예산이 쓰이고(0원이면 사용 안 함), 중분류 예산은 분류별 게이지에 쓰여요.</div></div>';

  ['jehun', 'jiwon'].forEach(function (p) {
    var ccs = creditCardsOf(p);
    h += '<div class="setsec"><h3>💳 ' + PEOPLE[p] + ' 신용카드 ' + ccs.length + '장</h3>';
    ccs.forEach(function (c) {
      var cfg = DB.settings.cards[c.id] || defaultCardCfg(c);
      h += '<div class="cardset"><div class="csh">' + esc(c.name) + '</div><div class="setgrid">' +
        '<label class="field"><span>총 이용한도</span><input id="st-' + c.id + '-total" inputmode="numeric" value="' + comma(cfg.totalLimit) + '"></label>' +
        '<label class="field"><span>월 목표 한도</span><input id="st-' + c.id + '-month" inputmode="numeric" value="' + comma(cfg.monthLimit) + '"></label>' +
        '<label class="field"><span>결제일 (1~28)</span><input id="st-' + c.id + '-stmt" inputmode="numeric" value="' + cfg.statementDay + '"></label>' +
        '<label class="field"><span>이용기간 시작일 (1~28)</span><input id="st-' + c.id + '-start" inputmode="numeric" value="' + cfg.startDay + '"></label>' +
        '<label class="field full"><span>기존 누적 사용액 (앱 시작 전)</span><input id="st-' + c.id + '-prior" inputmode="numeric" value="' + comma(cfg.priorUsed) + '"></label>' +
      '</div></div>';
    });
    h += '<div class="sethelp">예: 결제일 14일 · 시작일 15일 → 매달 15일~다음달 14일 사용분이 ②번 게이지에 잡혀요.</div></div>';
  });

  h += '<div class="setsec"><h3>📈 펀드</h3><label class="field"><span>펀드 원금</span><input id="st-principal" inputmode="numeric" value="' + comma(DB.fund.principal) + '"></label>' +
    '<div class="sethelp">매주 수익률을 기록하면 평가금액·손익이 자동 계산돼요. <b data-act="fund" style="color:#B4623F;text-decoration:underline">펀드 수익률 열기</b></div></div>';

  h += '<div class="setsec"><h3>🔗 공유</h3>' +
    '<div class="sharelink"><input id="st-link" readonly value="' + esc(shareURL()) + '"><button data-act="link-copy">복사</button></div>' +
    '<div class="dbstate"><span class="net ' + (netState === 'poll' ? 'syncing' : netState) + '"><i></i>' + esc(NETTXT[netState] || '') + '</span>' +
    '<span style="color:#B6A9A0">방 코드 ' + esc(roomId) + '</span></div>' +
    '<div class="sethelp">같은 링크를 열면 부부가 같은 가계부를 실시간으로 함께 써요.</div></div>';

  h += '<div class="setsec"><h3>🧾 데이터</h3>' +
    '<button class="widebtn solid" data-act="csv">⬇️ 이번 달 내역 CSV(엑셀)로 내려받기</button>' +
    '<button class="widebtn" data-act="sample">🐷 예시 데이터 채워 보기</button>' +
    '<button class="widebtn" data-act="reset" style="color:#C2533A;border-color:#F3C9BE">전체 기록 지우기</button></div>';

  h += '</div><div class="sheetfoot"><button class="btn primary" data-act="st-save">설정 저장</button></div>';
  openSheet(h);
  if (typeof paintVersionInfo === 'function') paintVersionInfo();
  if (typeof checkVersion === 'function') checkVersion();
  if (opts.focus === 'fallback') {
    setTimeout(function () {
      var el = document.getElementById('st-fallback');
      if (!el) return;
      var box = el.closest('.field');
      if (box) {
        box.scrollIntoView({ block: 'center' });
        box.style.outline = '2px solid #E9B44C';
        box.style.outlineOffset = '1px';
        setTimeout(function () { box.style.outline = ''; }, 2600);
      }
      try { el.focus(); } catch (e) {}
    }, 260);
  }
}
function saveSettings() {
  function gv(id) { var el = document.getElementById(id); return el ? num(el.value) : 0; }
  var b = DB.settings.budget;
  b.total = gv('st-total');
  b.fallback = gv('st-fallback');
  EXP_CATS.forEach(function (c) { if (!NO_GAUGE_CATS[c]) b.cats[c] = gv('st-cat-' + c); });
  ['jehun', 'jiwon'].forEach(function (p) {
    creditCardsOf(p).forEach(function (c) {
      var cfg = DB.settings.cards[c.id] || (DB.settings.cards[c.id] = defaultCardCfg(c));
      cfg.totalLimit = gv('st-' + c.id + '-total');
      cfg.monthLimit = gv('st-' + c.id + '-month');
      cfg.statementDay = clamp(gv('st-' + c.id + '-stmt') || cfg.statementDay || 14, 1, 28);
      cfg.startDay = clamp(gv('st-' + c.id + '-start') || ((cfg.statementDay % 28) + 1), 1, 28);
      cfg.priorUsed = gv('st-' + c.id + '-prior');
    });
  });
  DB.fund.principal = gv('st-principal');
  closeSheet();
  commit('설정을 저장했어요');
}

/* ---------------- 자산 상세 관리 & 메인 저축 연동 ----------------
   계좌 잔액을 직접 바꾸는 경로는 두 곳뿐이다.
   1) 부부 탭 납입 모달(saveAssetDepositModal) · 비상금 입출금 모달(saveAssetItemModal)
      → 계좌를 먼저 올린 뒤 txn 을 DB.txns 에 직접 넣기만 하고 이 함수를 부르지 않는다.
   2) 메인 ➕ 저축 입력·수정·삭제(saveEditor · deleteEditing)
      → syncSavingToAsset(rec, prevRec) 로 '이전 효과 되돌리기 + 새 효과 반영'만 한다.
   그래서 어느 경로로 만든 저축 내역이든 수정·삭제하면 차이만큼만 움직여 이중 반영이 없다. */
var SAVING_ACCOUNT_KIND = { '적금': 'savingAccounts', '펀드': 'fundAccounts', '연저펀': 'pensionAccounts', '군인공제회': 'militaryAccounts' };

function activeAccountsOf(kind) {
  var arr = DB[kind];
  return Array.isArray(arr) ? arr.filter(function (x) { return x && (x.status || 'active') === 'active'; }) : [];
}
/* active 계좌가 하나면 그 계좌, 여러 개면 메모에 계좌명이 들어간 계좌 하나로 특정한다. 못 찾으면 null */
function savingAccountFor(cat, memo) {
  var kind = SAVING_ACCOUNT_KIND[cat];
  if (!kind) return null;
  var act = activeAccountsOf(kind);
  if (act.length === 1) return act[0];
  if (act.length > 1) {
    var m = String(memo || '').trim();
    if (!m) return null;
    var hits = act.filter(function (x) { return x.name && m.indexOf(String(x.name)) >= 0; });
    if (hits.length === 1) return hits[0];
  }
  return null;
}
function sumActiveBalance(kind) {
  var t = 0;
  activeAccountsOf(kind).forEach(function (x) { t += num(x.balance); });
  return t;
}
/* savingInfo.balance 는 적금 계좌 합계와 맞춘다(계좌가 있으면 총액 계산은 계좌 목록을 쓴다) */
function syncSavingInfoBalance() {
  if (!DB.savingInfo) return;
  if (!activeAccountsOf('savingAccounts').length) return;
  DB.savingInfo.balance = sumActiveBalance('savingAccounts');
}
function emergencyLogOfTxn(txnId) {
  var logs = DB.emergencyLogs || [];
  for (var i = 0; i < logs.length; i++) if (logs[i] && logs[i].txnId && logs[i].txnId === txnId) return logs[i];
  return null;
}
/* 자산 계좌에 delta(원) 반영. 계좌를 특정하지 못하면 false */
function applySavingAmount(cat, memo, delta) {
  if (!delta) return false;
  var acct = savingAccountFor(cat, memo);
  if (!acct) return false;
  if (cat === '적금') {
    acct.balance = num(acct.balance) + delta;
    syncSavingInfoBalance();
  } else if (cat === '펀드') {
    /* 부부 탭 '입금(저축 연동)'과 같은 동작 — 원금과 평가금액을 함께 올린다(평가는 다음 시세 반영 때 다시 계산) */
    acct.principal = num(acct.principal) + delta;
    acct.value = num(acct.value) + delta;
  } else if (cat === '연저펀') {
    acct.balance = num(acct.balance) + delta;
  } else if (cat === '군인공제회') {
    acct.balance = num(acct.balance) + delta;
    DB.assets = DB.assets || {};
    DB.assets.military = sumActiveBalance('militaryAccounts');
  } else {
    return false;
  }
  return true;
}
function addEmergencyForTxn(rec) {
  DB.emergencyLogs = DB.emergencyLogs || [];
  DB.emergencyLogs.unshift({
    id: 'emg_' + uid(),
    date: rec.date,
    bank: rec.memo || '비상금 통장',
    kind: 'in',
    amount: num(rec.amount),
    memo: rec.memo || '저축 입금',
    txnId: rec.id
  });
}
function removeEmergencyForTxn(txnId) {
  var logs = DB.emergencyLogs || [];
  var n = logs.length;
  DB.emergencyLogs = logs.filter(function (x) { return !(x && x.txnId === txnId); });
  return DB.emergencyLogs.length !== n;
}
/* rec: 새 기록(삭제면 null) · prevRec: 바꾸기 전 기록(신규면 null). 계좌에 반영했으면 true */
function syncSavingToAsset(rec, prevRec) {
  prevRec = prevRec || null;
  var touched = false;
  if (prevRec && prevRec.type === 'saving') {
    if (prevRec.cat === '비상금') {
      var linked = emergencyLogOfTxn(prevRec.id);
      if (rec && rec.type === 'saving' && rec.cat === '비상금') {
        /* 같은 비상금 내역을 고치면 연결된 입금 기록을 제자리에서 고친다 */
        if (!linked) return false;
        linked.date = rec.date;
        linked.bank = rec.memo || '비상금 통장';
        linked.amount = num(rec.amount);
        linked.memo = rec.memo || '저축 입금';
        return true;
      }
      touched = removeEmergencyForTxn(prevRec.id) || touched;
    } else {
      touched = applySavingAmount(prevRec.cat, prevRec.memo, -num(prevRec.amount)) || touched;
    }
  }
  if (rec && rec.type === 'saving') {
    if (rec.cat === '비상금') { addEmergencyForTxn(rec); touched = true; }
    else touched = applySavingAmount(rec.cat, rec.memo, num(rec.amount)) || touched;
  }
  return touched;
}

function openMilitaryModal() {
  var a = DB.assets || {};
  var h = '<div class="sheethead"><h2>🎖️ 군인공제회 잔액 수정</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>' +
    '<div class="sheetbody">' +
    '<label class="field"><span>현재 잔액 (원)</span><input id="mil-val" inputmode="numeric" value="' + comma(num(a.military)) + '"></label>' +
    '<div class="sethelp">연복리 4.9% (2027.1월~ 연 6.0%) · 저율과세 퇴직급여</div>' +
    '<button class="widebtn solid" data-act="save-military" style="margin-top:12px">저장</button></div>';
  openSheet(h);
}
function saveMilitaryModal() {
  DB.assets = DB.assets || {};
  DB.assets.military = num((document.getElementById('mil-val') || {}).value);
  commit(true);
  closeSheet();
  showToast('군인공제회 잔액을 저장했어요');
}

var assetEd = null;
function openAssetItemModal(kind, id) {
  assetEd = { kind: kind, id: id };
  var statusOpts = [['active', '유지중'], ['matured', '만기해지'], ['canceled', '중도해지']];
  var h = '';
  if (kind === 'emergency') {
    var eItem = id ? (DB.emergencyLogs || []).find(function (x) { return x.id === id; }) : null;
    var isOut = eItem && eItem.kind === 'out';
    h += '<div class="sheethead"><h2>🛟 비상금 ' + (eItem ? '내역 수정' : '입출금 기록') + '</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div><div class="sheetbody">';
    h += '<div class="io2"><label class="field" style="flex:0 0 44%"><span>구분</span><select id="ae-kind"><option value="in"' + (!isOut ? ' selected' : '') + '>입금 (저축 연동)</option><option value="out"' + (isOut ? ' selected' : '') + '>출금 (사용)</option></select></label>' +
      '<label class="field" style="flex:1"><span>날짜</span><input id="ae-date" type="date" value="' + esc((eItem && eItem.date) || todayISO()) + '"></label></div>';
    h += '<label class="field"><span>통장명</span><input id="ae-bank" value="' + esc((eItem && eItem.bank) || '') + '" placeholder="예: 토스 파킹통장, 카뱅 세이프박스"></label>';
    h += '<label class="field"><span>금액 (원)</span><input id="ae-amt" inputmode="numeric" value="' + (eItem ? comma(eItem.amount) : '') + '"></label>';
    h += '<label class="field"><span>메모</span><input id="ae-memo" value="' + esc((eItem && eItem.memo) || '') + '" placeholder="어디서 들어왔는지/썼는지"></label>';
    h += '<button class="widebtn solid" data-act="asset-save" style="margin-top:12px">저장</button>';
    if (eItem) h += '<button class="widebtn" data-act="asset-del" style="color:#C44E44;border-color:#F3C6C3">삭제</button>';
    h += '</div>';
    openSheet(h);
    return;
  }

  var arr = kind === 'savings' ? (DB.savingAccounts || []) : (kind === 'fund' ? (DB.fundAccounts || []) : (kind === 'military' ? (DB.militaryAccounts || []) : (DB.pensionAccounts || [])));
  var item = id ? arr.find(function (x) { return x.id === id; }) : null;
  var curSt = (item && item.status) || 'active';
  var title = kind === 'savings' ? '🏦 적금' : (kind === 'fund' ? '📈 펀드' : (kind === 'military' ? '🎖️ 군인공제회' : '🪴 연저펀'));
  h += '<div class="sheethead"><h2>' + title + (item ? ' 수정' : ' 추가') + '</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div><div class="sheetbody">';
  h += '<label class="field"><span>상품/계좌명</span><input id="ae-name" value="' + esc((item && item.name) || '') + '" placeholder="예: NH진짜사나이 군간부적금"></label>';
  h += '<label class="field"><span>상태</span><select id="ae-status">' + statusOpts.map(function (o) {
    return '<option value="' + o[0] + '"' + (curSt === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
  }).join('') + '</select></label>';
  if (kind === 'savings' || kind === 'military') {
    h += '<div class="io2"><label class="field" style="flex:1"><span>' + (kind === 'military' ? '현재 잔액 (원)' : '납입액 (원)') + '</span><input id="ae-bal" inputmode="numeric" value="' + (item ? comma(item.balance) : '') + '"></label>' +
      '<label class="field" style="flex:0 0 34%"><span>이율 (%)</span><input id="ae-rate" inputmode="decimal" value="' + (item && item.rate ? item.rate : '') + '" placeholder="' + (kind === 'military' ? '4.9' : '6.1') + '"></label></div>';
    if (kind === 'savings') {
      h += '<div class="io2"><label class="field" style="flex:1"><span>가입일</span><input id="ae-start" type="date" value="' + esc((item && item.start) || '') + '"></label>' +
        '<label class="field" style="flex:1"><span>만기일</span><input id="ae-end" type="date" value="' + esc((item && item.end) || '') + '"></label></div>';
    } else {
      h += '<label class="field"><span>메모</span><input id="ae-memo" value="' + esc((item && item.memo) || '') + '" placeholder="예: 연복리 · 2027.01부터 6.0% 인상 예정"></label>';
    }
  } else if (kind === 'fund') {
    h += '<div class="io2"><label class="field" style="flex:1"><span>납입원금 (원)</span><input id="ae-pri" inputmode="numeric" value="' + (item ? comma(item.principal) : '') + '"></label>' +
      '<label class="field" style="flex:1"><span>평가금액 (원)</span><input id="ae-val" inputmode="numeric" value="' + (item ? comma(item.value) : '') + '"></label></div>';
    h += '<label class="field"><span>단순수익률 (%) · 비워두면 자동계산</span><input id="ae-rate" inputmode="decimal" value="' + (item && item.rate ? item.rate : '') + '" placeholder="-5.34"></label>';
  } else {
    h += '<div class="io2"><label class="field" style="flex:1"><span>보유수량 (주)</span><input id="ae-qty" inputmode="numeric" value="' + (item && item.qty ? comma(item.qty) : '') + '" placeholder="159"></label>' +
      '<label class="field" style="flex:1"><span>매입금액 (원)</span><input id="ae-buy" inputmode="numeric" value="' + (item && item.buyAmt ? comma(item.buyAmt) : '') + '" placeholder="1,724,400"></label></div>';
    h += '<div class="io2"><label class="field" style="flex:1"><span>평가금액 (원)</span><input id="ae-bal" inputmode="numeric" value="' + (item ? comma(item.balance) : '') + '" placeholder="1,762,515"></label>' +
      '<label class="field" style="flex:0 0 36%"><span>수익률 (%)</span><input id="ae-rate" inputmode="decimal" value="' + (item && item.rate ? item.rate : '') + '" placeholder="자동계산"></label></div>';
  }
  h += '<button class="widebtn solid" data-act="asset-save" style="margin-top:12px">저장</button>';
  if (item) h += '<button class="widebtn" data-act="asset-del" style="color:#C44E44;border-color:#F3C6C3">삭제</button>';
  h += '</div>';
  openSheet(h);
}

function saveAssetItemModal() {
  if (!assetEd) return;
  var kind = assetEd.kind, id = assetEd.id;
  if (kind === 'emergency') {
    var ek = (document.getElementById('ae-kind') || {}).value === 'out' ? 'out' : 'in';
    var edate = (document.getElementById('ae-date') || {}).value || todayISO();
    var ebank = ((document.getElementById('ae-bank') || {}).value || '').trim() || '비상금 통장';
    var eamt = num((document.getElementById('ae-amt') || {}).value);
    var ememo = ((document.getElementById('ae-memo') || {}).value || '').trim();
    if (!(eamt > 0)) { showToast('금액을 입력해 주세요'); return; }
    DB.emergencyLogs = DB.emergencyLogs || [];
    if (id) {
      var idx = DB.emergencyLogs.findIndex(function (x) { return x.id === id; });
      if (idx >= 0) {
        var old = DB.emergencyLogs[idx];
        DB.emergencyLogs[idx] = { id: id, date: edate, bank: ebank, kind: ek, amount: eamt, memo: ememo, txnId: old.txnId || '' };
      }
    } else {
      var tid = '';
      if (ek === 'in') {
        tid = uid();
        DB.txns.push(cleanTxn({ id: tid, date: edate, type: 'saving', scope: 'couple', cat: '비상금', sub: '', amount: eamt, inst: 1, method: CASH_NAME, owner: '부부', memo: ebank + (ememo ? ' · ' + ememo : ''), created: new Date().toISOString() }));
      }
      DB.emergencyLogs.unshift({ id: 'emg_' + uid(), date: edate, bank: ebank, kind: ek, amount: eamt, memo: ememo, txnId: tid });
    }
    commit(true); closeSheet(); showToast('비상금 내역을 저장했어요');
    return;
  }

  var nm = ((document.getElementById('ae-name') || {}).value || '').trim() || '상품';
  var st = (document.getElementById('ae-status') || {}).value || 'active';
  if (kind === 'savings') {
    DB.savingAccounts = DB.savingAccounts || [];
    var obj = {
      id: id || 'sav_' + uid(), name: nm, status: st,
      balance: num((document.getElementById('ae-bal') || {}).value),
      rate: num((document.getElementById('ae-rate') || {}).value),
      start: (document.getElementById('ae-start') || {}).value || '',
      end: (document.getElementById('ae-end') || {}).value || '', memo: ''
    };
    if (id) { var i1 = DB.savingAccounts.findIndex(function (x) { return x.id === id; }); if (i1 >= 0) DB.savingAccounts[i1] = obj; }
    else DB.savingAccounts.push(obj);
    syncSavingInfoBalance();
  } else if (kind === 'military') {
    DB.militaryAccounts = DB.militaryAccounts || [];
    var mobj = {
      id: id || 'mil_' + uid(), name: nm, status: st,
      balance: num((document.getElementById('ae-bal') || {}).value),
      rate: num((document.getElementById('ae-rate') || {}).value),
      memo: ((document.getElementById('ae-memo') || {}).value || '').trim()
    };
    if (id) { var im = DB.militaryAccounts.findIndex(function (x) { return x.id === id; }); if (im >= 0) DB.militaryAccounts[im] = mobj; }
    else DB.militaryAccounts.push(mobj);
    DB.assets = DB.assets || {};
    DB.assets.military = mobj.balance;
  } else if (kind === 'fund') {
    DB.fundAccounts = DB.fundAccounts || [];
    var pri = num((document.getElementById('ae-pri') || {}).value);
    var val = num((document.getElementById('ae-val') || {}).value);
    var rt = num((document.getElementById('ae-rate') || {}).value);
    if (!rt && pri > 0) rt = Number((((val - pri) / pri) * 100).toFixed(2));
    var fobj = { id: id || 'fnd_' + uid(), name: nm, status: st, principal: pri, value: val, rate: rt, date: todayISO(), memo: '' };
    if (id) { var i2 = DB.fundAccounts.findIndex(function (x) { return x.id === id; }); if (i2 >= 0) DB.fundAccounts[i2] = fobj; }
    else DB.fundAccounts.push(fobj);
  } else {
    DB.pensionAccounts = DB.pensionAccounts || [];
    var pQty = num((document.getElementById('ae-qty') || {}).value);
    var pBuy = num((document.getElementById('ae-buy') || {}).value);
    var pBal = num((document.getElementById('ae-bal') || {}).value);
    var pRt = num((document.getElementById('ae-rate') || {}).value);
    if (!pRt && pBuy > 0) pRt = Number((((pBal - pBuy) / pBuy) * 100).toFixed(2));
    var pobj = { id: id || 'pen_' + uid(), name: nm, status: st, qty: pQty, buyAmt: pBuy, balance: pBal, rate: pRt, date: todayISO(), memo: '' };
    if (id) { var i3 = DB.pensionAccounts.findIndex(function (x) { return x.id === id; }); if (i3 >= 0) DB.pensionAccounts[i3] = pobj; }
    else DB.pensionAccounts.push(pobj);
  }
  commit(true); closeSheet(); showToast('저장했어요');
}

function deleteAssetItemModal() {
  if (!assetEd || !assetEd.id) return;
  var kind = assetEd.kind, id = assetEd.id;
  if (kind === 'savings') { DB.savingAccounts = (DB.savingAccounts || []).filter(function (x) { return x.id !== id; }); syncSavingInfoBalance(); }
  else if (kind === 'fund') DB.fundAccounts = (DB.fundAccounts || []).filter(function (x) { return x.id !== id; });
  else if (kind === 'pension') DB.pensionAccounts = (DB.pensionAccounts || []).filter(function (x) { return x.id !== id; });
  else if (kind === 'military') DB.militaryAccounts = (DB.militaryAccounts || []).filter(function (x) { return x.id !== id; });
  else if (kind === 'emergency') DB.emergencyLogs = (DB.emergencyLogs || []).filter(function (x) { return x.id !== id; });
  commit(true); closeSheet(); showToast('삭제했어요');
}

var depEd = null;
function openAssetDepositModal(kind, id) {
  depEd = { kind: kind, id: id };
  var h = '<div class="sheethead"><h2>💰 납입 기록 (메인 저축 연동)</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div><div class="sheetbody">' +
    '<div class="io2"><label class="field" style="flex:1"><span>납입 날짜</span><input id="ad-date" type="date" value="' + todayISO() + '"></label>' +
    '<label class="field" style="flex:1"><span>금액 (원)</span><input id="ad-amt" inputmode="numeric" placeholder="300,000"></label></div>' +
    '<label class="field"><span>메모</span><input id="ad-memo" placeholder="예: 12월 정기납입"></label>' +
    '<div class="sethelp">저장하면 이 계좌 잔액과 메인 화면 <b>이번 달 저축</b>에 함께 반영돼요.</div>' +
    '<button class="widebtn solid" data-act="asset-deposit-save" style="margin-top:12px">납입 저장</button></div>';
  openSheet(h);
}
function saveAssetDepositModal() {
  if (!depEd) return;
  var dt = (document.getElementById('ad-date') || {}).value || todayISO();
  var amt = num((document.getElementById('ad-amt') || {}).value);
  var memo = ((document.getElementById('ad-memo') || {}).value || '').trim();
  if (!(amt > 0)) { showToast('금액을 입력해 주세요'); return; }
  var cat = depEd.kind === 'savings' ? '적금' : (depEd.kind === 'fund' ? '펀드' : (depEd.kind === 'military' ? '군인공제회' : '연저펀'));
  var arr = depEd.kind === 'savings' ? (DB.savingAccounts || []) : (depEd.kind === 'fund' ? (DB.fundAccounts || []) : (depEd.kind === 'military' ? (DB.militaryAccounts || []) : (DB.pensionAccounts || [])));
  var item = arr.find(function (x) { return x.id === depEd.id; });
  if (item) {
    if (depEd.kind === 'fund') { item.principal = num(item.principal) + amt; item.value = num(item.value) + amt; }
    else item.balance = num(item.balance) + amt;
    if (depEd.kind === 'savings') syncSavingInfoBalance();
    if (depEd.kind === 'military') { DB.assets = DB.assets || {}; DB.assets.military = sumActiveBalance('militaryAccounts'); }
  }
  DB.txns.push(cleanTxn({ id: uid(), date: dt, type: 'saving', scope: 'couple', cat: cat, sub: '', amount: amt, inst: 1, method: CASH_NAME, owner: '부부', memo: ((item && item.name) ? item.name : cat) + (memo ? ' · ' + memo : ''), created: new Date().toISOString() }));
  commit(true); closeSheet(); showToast('납입과 저축 연동을 완료했어요');
}

function openAssetsModal() {
  var a = DB.assets || {};
  var sav = num(a.savings) || (DB.savingInfo ? num(DB.savingInfo.balance) : 0);
  var h = '';
  h += '<div class="sheethead"><h2>💰 현재 모은 금액 수정</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>';
  h += '<div class="sheetbody">';
  h += '<label class="field"><span>🏦 적금 (원)</span><input id="as-sav" inputmode="numeric" value="' + comma(sav) + '"></label>';
  h += '<div class="io2">' +
    '<label class="field" style="flex:1"><span>🪴 연금저축 순자산 (원)</span><input id="as-pen" inputmode="numeric" value="' + comma(num(a.pension)) + '"></label>' +
    '<label class="field" style="flex:0 0 36%"><span>손익률 (%)</span><input id="as-pen-rate" inputmode="decimal" value="' + (num(a.pensionRate) || '') + '" placeholder="-1.74"></label>' +
  '</div>';
  h += '<label class="field"><span>🎖️ 군인공제회 (원)</span><input id="as-mil" inputmode="numeric" value="' + comma(num(a.military)) + '"></label>';
  h += '<label class="field"><span>🛟 비상금 (원)</span><input id="as-emg" inputmode="numeric" value="' + comma(num(a.emergency)) + '"></label>';
  h += '<div class="sethelp" style="margin-top:8px">📈 펀드는 펀드 카드에서 수익률을 기록하면 평가금액(' + comma(Math.round(fundCalc().value)) + '원)이 자동 반영돼요.</div>';
  h += '<button class="widebtn solid" data-act="save-assets" style="margin-top:12px">저장</button>';
  h += '</div>';
  openSheet(h);
}
function saveAssetsModal() {
  var sav = num((document.getElementById('as-sav') || {}).value);
  var pen = num((document.getElementById('as-pen') || {}).value);
  var penRate = num((document.getElementById('as-pen-rate') || {}).value);
  var mil = num((document.getElementById('as-mil') || {}).value);
  var emg = num((document.getElementById('as-emg') || {}).value);
  DB.assets = { savings: sav, pension: pen, pensionRate: penRate, military: mil, emergency: emg };
  if (DB.savingInfo) DB.savingInfo.balance = sav;
  commit(true);
  closeSheet();
  showToast('모은 금액을 저장했어요');
}

/* ---------------- 펀드 ---------------- */
function openFund() {
  var f = DB.fund;
  var fc = fundCalc();
  var h = '';
  h += '<div class="sheethead"><h2>📈 펀드 수익률</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>';
  h += '<div class="sheetbody">';
  h += '<label class="field" style="margin-top:4px"><span>펀드 원금 (원)</span><input id="fd-principal" inputmode="numeric" value="' + comma(f.principal) + '"></label>';
  h += '<div class="fundgrid" style="margin-top:9px">' +
    '<div class="f">원금<b>' + comma(fc.principal) + '</b></div>' +
    '<div class="f">평가금액<b>' + comma(fc.value) + '</b></div>' +
    '<div class="f">손익<b class="' + (fc.profit >= 0 ? 'up' : 'down') + '">' + (fc.profit >= 0 ? '+' : '') + comma(fc.profit) + '</b></div>' +
  '</div>';
  h += '<div class="fundhist"><div class="hrow">단순수익률<b class="' + (fc.cum >= 0 ? 'up' : 'down') + '">' + (fc.cum >= 0 ? '+' : '') + fc.cum.toFixed(2) + '%</b></div></div>';

  h += '<div class="setsec" style="margin-top:14px"><h3>수익률 기록</h3>' +
    '<div class="seg2" style="margin-bottom:7px">' +
      '<button data-act="fund-mode" data-v="cum" class="' + (fundMode === 'cum' ? 'on' : '') + '">단순수익률 %</button>' +
      '<button data-act="fund-mode" data-v="weekly" class="' + (fundMode === 'weekly' ? 'on' : '') + '">주간 등락률 %</button>' +
    '</div>' +
    '<div class="io2">' +
      '<label class="field" style="flex:0 0 46%"><span>기준일</span><input id="fd-date" type="date" value="' + todayISO() + '"></label>' +
      '<label class="field" style="flex:1"><span>수익률 (%)</span><input id="fd-rate" inputmode="decimal" placeholder="예: -5.34"></label>' +
    '</div>' +
    '<button class="widebtn solid" data-act="fund-add" style="border-color:#EBD9AE;background:#FFF8E6;color:#8E6A22">기록 추가</button>' +
    '<div class="sethelp">단순수익률(원금 대비 현재 총 수익률 %)을 기본으로 계산해요.</div></div>';

  h += '<div class="setsec"><h3>주간 히스토리 (' + fc.rows.length + '주)</h3>';
  if (!fc.rows.length) {
    h += '<div class="sethelp">아직 기록이 없어요. 원금을 넣고 첫 주 수익률을 기록해 보세요.</div>';
  } else {
    fc.rows.slice().reverse().forEach(function (r) {
      h += '<div class="fundhist" style="border-top:0;padding:0"><div class="hrow" style="font-size:11.5px;padding:6px 0;border-bottom:1px solid #F6EFE7">' +
        '<b style="margin:0;color:#5D4A1E;font-weight:700">' + r.d + '</b>' +
        '<span>' + (r.mode === 'cum' ? '단순' : '주간') + ' ' + (r.r >= 0 ? '+' : '') + r.r.toFixed(2) + '%</span>' +
        '<b class="' + (r.r >= 0 ? 'up' : 'down') + '">' + comma(r.value) + '원</b>' +
        '<button data-act="fund-del" data-d="' + r.d + '" style="border:0;background:none;color:#B6A9A0;font-size:13px;padding:0 2px">✕</button></div></div>';
    });
  }
  h += '</div></div>';
  openSheet(h);
}
function addFundWeek() {
  var dEl = document.getElementById('fd-date');
  var rEl = document.getElementById('fd-rate');
  var d = dEl ? dEl.value : todayISO();
  var r = rEl && rEl.value !== '' ? num(rEl.value) : null;
  if (r === null) { toast('수익률(%)을 입력해 주세요'); if (rEl) rEl.focus(); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('기준일을 확인해 주세요'); return; }
  DB.fund.weeks = (DB.fund.weeks || []).filter(function (w) { return w.d !== d; });
  DB.fund.weeks.push({ d: d, r: r, mode: fundMode });
  DB.fund.weeks.sort(function (a, b) { return a.d < b.d ? -1 : 1; });
  var pEl = document.getElementById('fd-principal');
  if (pEl) DB.fund.principal = num(pEl.value);
  commit('');
  var wasOpen = true;
  openFund();
  toast(wasOpen ? '수익률을 기록했어요' : '');
}

/* ---------------- 공유 / 복사 ---------------- */
function copyText(text, okMsg) {
  var ok = function () { toast(okMsg || '복사했어요'); };
  var fallback = function () {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    try {
      ta.focus(); ta.select();
      if (ta.setSelectionRange) ta.setSelectionRange(0, text.length);
      var done = document.execCommand('copy');
      ta.remove();
      if (done) { ok(); return; }
    } catch (e) { try { ta.remove(); } catch (e2) {} }
    toast('길게 눌러서 복사해 주세요');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback);
  else fallback();
}
function openShare() {
  var h = '';
  h += '<div class="sheethead"><h2>🔗 공유</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>';
  h += '<div class="sheetbody">' +
    '<p class="hint" style="margin-top:0">아래 링크를 남편 폰에서 열면 <b>같은 가계부</b>를 함께 보고 고칠 수 있어요. 한쪽에서 입력하면 다른 쪽에 바로 나타나요.</p>' +
    '<div class="sharelink"><input readonly value="' + esc(shareURL()) + '"><button data-act="link-copy">복사</button></div>' +
    '<div class="note" style="margin-top:12px">방 코드 <b>' + esc(roomId) + '</b><br>연결 상태 <b>' + esc(NETTXT[netState] || '') + '</b><br>' +
    '링크를 아는 사람만 이 가계부를 열 수 있어요.</div>' +
    '<div class="hint">아이폰은 사파리에서 <b>공유 → 홈 화면에 추가</b>를 하면 앱처럼 열려요.</div>' +
  '</div><div class="sheetfoot"><button class="btn primary" data-act="link-copy">공유 링크 복사</button></div>';
  openSheet(h);
}
function settlementText() {
  var ym = UI.ym;
  var st = settlement(ym);
  var lines = ['[' + ymLabel(ym) + ' 부부 카드값 정산]'];
  ['jehun', 'jiwon'].forEach(function (p) {
    var d = st.people[p];
    lines.push('· ' + PEOPLE[p] + ': ' + (d.net >= 0 ? '받을 ' : '넣을 ') + comma(Math.abs(d.net)) + '원');
    d.cards.forEach(function (c) {
      if (c.shared) lines.push('   ' + c.name + ' 공동 ' + comma(c.shared) + '원');
    });
    if (d.commonForPersonal) lines.push('   (공동체크로 결제한 ' + PEOPLE[p] + ' 개인지출 ' + comma(d.commonForPersonal) + '원 차감)');
  });
  lines.push('· 공동 지출 합계(🎁 체험단 제외) ' + comma(st.totalShared) + '원');
  lines.push('· 부부 공동통장에서 나갈 카드값 ' + comma(st.people.jehun.paidByCard + st.people.jiwon.paidByCard) + '원');
  return lines.join('\n');
}

/* ---------------- CSV ---------------- */
function exportCSV() {
  var list = (UI.tab === 'main' || UI.tab === 'couple') ? sharedTxns(UI.ym) : personTxns(UI.tab, UI.ym);
  if (UI.q) list = list.filter(function (t) { return matchesQuery(t, UI.q); });
  if (!list.length) { toast('내려받을 내역이 없어요'); return; }
  var who = UI.tab === 'main' || UI.tab === 'couple' ? '부부공동' : PEOPLE[UI.tab];
  var name = '가계부-' + UI.ym + '-' + who + '.csv';
  var blob = new Blob([buildCSV(list)], { type: 'text/csv;charset=utf-8' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  toast(name + ' 내려받는 중');
}

/* ---------------- 고정비 한 번에 입력·수정 ---------------- */
function loadFixedCosts() {
  var prev = shiftYM(UI.ym, -1);
  var src = sharedTxns(prev).filter(function (t) { return t.type === 'expense' && t.cat === '고정비'; });
  var exists = sharedTxns(UI.ym).filter(function (t) { return t.type === 'expense' && t.cat === '고정비'; });

  if (!src.length && !exists.length) {
    toast('먼저 고정비 항목을 하나 등록해 두면 다음 달부터 한 번에 금액만 고칠 수 있어요');
    openTxnModal(null, { type: 'expense', scope: 'couple', cat: '고정비' });
    return;
  }

  var rows = [];
  var usedKeys = {};
  exists.forEach(function (t) {
    var k = (t.sub || '') + '|' + (t.memo || '');
    usedKeys[k] = true;
    rows.push({ kind: 'edit', id: t.id, sub: t.sub || '관리비', memo: t.memo || t.sub || '고정비', method: t.method || '부부체크', owner: t.owner || '부부', day: Number(String(t.date || '').slice(8, 10)) || 5, amount: t.amount, skipCard: !!t.skipCard });
  });
  src.forEach(function (t) {
    var k = (t.sub || '') + '|' + (t.memo || '');
    if (usedKeys[k]) return;
    usedKeys[k] = true;
    rows.push({ kind: 'new', sub: t.sub || '관리비', memo: t.memo || t.sub || '고정비', method: t.method || '부부체크', owner: t.owner || '부부', day: Number(String(t.date || '').slice(8, 10)) || 5, amount: t.amount, skipCard: !!t.skipCard });
  });

  var body = '<div class="mnote" style="margin-bottom:8px">' + ymShort(UI.ym) + ' 고정비 금액을 고쳐서 한 번에 저장하세요. (0원 입력 시 제외)</div>';
  rows.forEach(function (r, idx) {
    var isCred = CARD_BY_NAME[r.method] && CARD_BY_NAME[r.method].kind === 'credit';
    body += '<div class="frow" style="padding:8px 0;border-bottom:1px solid #EFE7DF;gap:8px;align-items:center">' +
      '<div style="flex:1;min-width:0">' +
        '<div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(r.memo) +
          ' <span style="font-weight:500;font-size:11px;color:#8A7E75">' + (r.kind === 'edit' ? '이번달 등록됨' : '지난달 불러옴') + '</span></div>' +
        '<div style="font-size:11px;color:#8A7E75">' + esc(r.sub) + ' · ' + esc(r.method) + ' · 매월 ' + r.day + '일</div>' +
        (isCred ? '<label style="display:inline-flex;align-items:center;gap:4px;margin-top:3px;font-size:11px;color:#6E6259;cursor:pointer"><input type="checkbox" class="fx-skip" data-idx="' + idx + '"' + (r.skipCard ? ' checked' : '') + '> 카드 청구액에 이미 포함됨</label>' : '') +
      '</div>' +
      '<input class="in fx-amt" data-idx="' + idx + '" inputmode="numeric" value="' + comma(r.amount) + '" style="width:120px;text-align:right;font-weight:700">' +
    '</div>';
  });

  var m = openModal('🔁 ' + ymShort(UI.ym) + ' 고정비 일괄 입력', body, '<button class="btn pri" id="m-fx-save">한 번에 저장</button>');
  m.querySelectorAll('.fx-amt').forEach(function (inp) {
    inp.addEventListener('input', function () {
      var n = uncomma(inp.value);
      inp.value = n ? comma(n) : '';
    });
  });
  m.querySelector('#m-fx-save').addEventListener('click', function () {
    var added = 0, updated = 0;
    m.querySelectorAll('.fx-amt').forEach(function (inp) {
      var idx = Number(inp.getAttribute('data-idx'));
      var r = rows[idx];
      var amt = uncomma(inp.value);
      var skEl = m.querySelector('.fx-skip[data-idx="' + idx + '"]');
      var sk = skEl ? !!skEl.checked : false;
      if (r.kind === 'edit') {
        var target = DB.txns.find(function (t) { return t.id === r.id; });
        if (target && amt > 0 && (target.amount !== amt || !!target.skipCard !== sk)) {
          target.amount = amt;
          target.skipCard = sk;
          updated++;
        }
      } else if (amt > 0) {
        DB.txns.push(cleanTxn({
          id: uid(), date: isoOnDay(UI.ym, r.day), type: 'expense', scope: 'couple',
          cat: '고정비', sub: r.sub, amount: amt, method: r.method, owner: r.owner, memo: r.memo,
          skipCard: sk,
          created: new Date().toISOString()
        }));
        added++;
      }
    });
    closeModal();
    if (!added && !updated) { toast('변경된 고정비가 없어요'); return; }
    commit('고정비 ' + (added ? added + '건 추가 ' : '') + (updated ? updated + '건 수정' : ''));
  });
}

/* ---------------- 예시 데이터 / 초기화 ---------------- */
function insertSample() {
  var sample = sampleDoc(UI.ym);
  var ids = {};
  DB.txns.forEach(function (t) { ids[t.id] = true; });
  var added = 0;
  sample.txns.forEach(function (t) { if (!ids[t.id]) { DB.txns.push(t); added++; } });
  if (!DB.fund.principal) DB.fund = sample.fund;
  commit(added ? '예시 ' + added + '건을 넣었어요' : '이미 예시 데이터가 있어요');
}
function resetAll() {
  confirmDlg('전체 기록을 지울까요?', '이 방의 모든 내역·설정이 지워져요. 되돌릴 수 없어요.', '전부 지우기', function () {
    /* 지운 내역을 기록해 두어야 다른 기기와 다시 맞출 때 되살아나지 않아요. */
    var now = Date.now();
    var dels = DB.txns.map(function (t) { return { id: t.id, at: now }; }).concat(DB.deleted || []).slice(-300);
    DB = defaultDoc();
    DB.deleted = dels;
    commit('모두 지웠어요');
  }, true);
}

/* ---------------- 월 선택 ---------------- */
function openMonthPicker() {
  var y = UI.mpy;
  var h = '';
  h += '<div class="sheethead"><h2>월 선택</h2><button class="x" data-act="close-sheet" aria-label="닫기">✕</button></div>';
  h += '<div class="sheetbody"><div class="yearrow"><button data-act="mp-year" data-v="-1">‹</button><b>' + y + '년</b>' +
    '<button data-act="mp-year" data-v="1">›</button></div><div class="mpgrid">';
  for (var m = 1; m <= 12; m++) {
    var ym = y + '-' + pad2(m);
    h += '<button data-act="mp-set" data-v="' + ym + '" class="' + (ym === UI.ym ? 'on' : '') + '">' + m + '월</button>';
  }
  h += '</div><button class="widebtn solid" data-act="mp-today" style="margin-top:12px">이번 달로</button></div>';
  openSheet(h);
}

/* ---------------- 이벤트 ---------------- */
document.addEventListener('click', function (e) {
  var el = e.target.closest('[data-act]');
  if (!el) return;
  var act = el.getAttribute('data-act');

  if (act === 'tab') {
    UI.tab = el.getAttribute('data-tab');
    if (UI.tab === 'jehun' || UI.tab === 'jiwon') UI.lastPerson = UI.tab;
    UI.filter = 'all';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (act === 'filter') { UI.filter = el.getAttribute('data-v'); render(); return; }
  if (act === 'prev-month') { UI.ym = shiftYM(UI.ym, -1); UI.mpy = Number(UI.ym.slice(0, 4)); render(); return; }
  if (act === 'next-month') { UI.ym = shiftYM(UI.ym, 1); UI.mpy = Number(UI.ym.slice(0, 4)); render(); return; }
  if (act === 'pick-month') { UI.mpy = Number(UI.ym.slice(0, 4)); openMonthPicker(); return; }
  if (act === 'mp-year') { UI.mpy += Number(el.getAttribute('data-v')); openMonthPicker(); return; }
  if (act === 'mp-set') { UI.ym = el.getAttribute('data-v'); closeSheet(); render(); return; }
  if (act === 'mp-today') { UI.ym = thisYM(); closeSheet(); render(); return; }

  if (act === 'search-toggle') {
    var w = document.getElementById('searchWrap');
    w.classList.toggle('open');
    document.getElementById('searchBtn').classList.toggle('on', w.classList.contains('open'));
    if (w.classList.contains('open')) setTimeout(function () { document.getElementById('search').focus(); }, 80);
    return;
  }
  if (act === 'search-clear') {
    var s = document.getElementById('search');
    if (s) s.value = '';
    UI.q = '';
    render();
    return;
  }
  if (act === 'csv') { exportCSV(); return; }

  if (act === 'gauge') { UI.gauge = el.getAttribute('data-v'); render(); return; }
  if (act === 'toggle-cat') {
    var cat = el.getAttribute('data-cat');
    UI.open[cat] = !UI.open[cat];
    render();
    return;
  }
  if (act === 'quick-add') { openEditor({ tab: UI.tab, type: 'expense' }); return; }
  if (act === 'prev-income') {
    var pv = shiftYM(UI.ym, -1);
    openEditor({ tab: 'couple', type: 'income', date: pv + '-01', keepView: true });
    return;
  }
  if (act === 'quick-income') { openEditor({ tab: UI.tab, type: 'income' }); return; }
  if (act === 'quick-saving') { openEditor({ tab: UI.tab, type: 'saving' }); return; }
  if (act === 'add') { openEditor({ tab: UI.tab, type: 'expense', split: el.getAttribute('data-split') || 'personal' }); return; }
  if (act === 'add-cat') { openEditor({ tab: UI.tab, type: 'expense', cat: el.getAttribute('data-cat') }); return; }
  if (act === 'edit') { openEditor({ id: el.getAttribute('data-id') }); return; }
  if (act === 'sample') {
    confirmDlg('예시 데이터를 넣을까요?', '이번 달 예시 내역이 채워져요. 언제든 설정에서 지울 수 있어요.', '넣기', insertSample);
    return;
  }
  if (act === 'edit-assets') { openAssetsModal(); return; }
  if (act === 'save-assets') { saveAssetsModal(); return; }
  if (act === 'edit-military') { openMilitaryModal(); return; }
  if (act === 'save-military') { saveMilitaryModal(); return; }
  if (act === 'asset-tab') { UI.assetTab = el.getAttribute('data-v') || 'savings'; render(); return; }
  if (act === 'asset-range') { UI.assetRange = el.getAttribute('data-v') || 'day'; render(); return; }
  if (act === 'card-cycle') {
    var ck = el.getAttribute('data-key') || '';
    UI.cardOpen = UI.cardOpen || {};
    UI.cardOpen[ck] = !UI.cardOpen[ck];
    render();
    if (el.getAttribute('data-jump') && UI.cardOpen[ck]) {
      var ct = null;
      try { ct = document.querySelector('.cycpanel[data-key="' + ck + '"]'); } catch (e) { ct = null; }
      if (ct && ct.scrollIntoView) { try { ct.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e2) { ct.scrollIntoView(); } }
    }
    return;
  }
  if (act === 'main-view') { UI.mainView = el.getAttribute('data-v') || 'expense'; render(); return; }
  if (act === 'asset-add') { openAssetItemModal(el.getAttribute('data-kind'), null); return; }
  if (act === 'asset-edit') { openAssetItemModal(el.getAttribute('data-kind'), el.getAttribute('data-id')); return; }
  if (act === 'asset-save') { saveAssetItemModal(); return; }
  if (act === 'asset-del') { deleteAssetItemModal(); return; }
  if (act === 'asset-deposit') { openAssetDepositModal(el.getAttribute('data-kind'), el.getAttribute('data-id')); return; }
  if (act === 'asset-deposit-save') { saveAssetDepositModal(); return; }
  if (act === 'load-fixed') { loadFixedCosts(); return; }
  if (act === 'copy-settle') { copyText(settlementText(), '정산 내역을 복사했어요'); return; }

  if (act === 'settings') { openSettings({ focus: el.getAttribute('data-focus') }); return; }
  if (act === 'st-save') { saveSettings(); return; }
  if (act === 'reset') { resetAll(); return; }
  if (act === 'share') { openShare(); return; }
  if (act === 'link-copy') { copyText(shareURL(), '공유 링크를 복사했어요'); return; }
  if (act === 'fund') { closeSheet(); setTimeout(openFund, 30); return; }
  if (act === 'fund-mode') { fundMode = el.getAttribute('data-v'); readFundInputs(); openFund(); return; }
  if (act === 'fund-add') { addFundWeek(); return; }
  if (act === 'fund-del') {
    var dd = el.getAttribute('data-d');
    confirmDlg('이 주 기록을 지울까요?', dd + ' 수익률 기록을 지워요.', '지우기', function () {
      readFundInputs();
      DB.fund.weeks = DB.fund.weeks.filter(function (w) { return w.d !== dd; });
      commit('');
      openFund();
    }, true);
    return;
  }
  if (act === 'sync-now') {
    if (typeof refreshNow === 'function') { refreshNow(); toast('새로고침 중…'); }
    if (typeof checkVersion === 'function') checkVersion({ force: true });
    if (typeof paintVersionInfo === 'function') paintVersionInfo();
    return;
  }
  if (act === 'force-update') {
    if (typeof manualRefresh === 'function') manualRefresh();
    return;
  }
  if (act === 'sync-note-close') { syncNoteClosed[syncNoteKind || 'note'] = true; document.getElementById('syncwarn').hidden = true; return; }
  if (act === 'close-sheet') { closeSheet(); return; }

  /* editor */
  if (act === 'ed-type') {
    readEditorFields();
    var nt = el.getAttribute('data-v');
    if (nt !== ed.type) {
      ed.type = nt;
      if (nt !== 'expense') ed.refund = false;
      if (nt === 'expense') {
        if (ed.owner === '부부') ed.scope = 'couple';
        ed.cat = (ed.scope === 'personal') ? PERSONAL_CAT : EXP_CATS[0];
        ed.sub = (ed.scope === 'personal') ? PERSONAL_SUBS[0] : ((SUBCATS[ed.cat] || [])[0] || '');
        ed.method = (ed.owner === '부부') ? '부부체크' : firstCreditName(ed.owner);
      } else {
        ed.scope = (ed.owner === '부부') ? 'couple' : 'personal';
        ed.cat = catsFor(nt)[0];
        ed.sub = '';
        ed.method = CASH_NAME;
      }
    }
    renderEditor();
    return;
  }
  if (act === 'ed-kind') {
    readEditorFields();
    var rfd = el.getAttribute('data-v') === 'refund';
    if (rfd !== !!ed.refund) {
      ed.refund = rfd;
      if (rfd) { ed.inst = 1; ed.skipCard = false; }
      renderEditor();
    }
    return;
  }
  if (act === 'ed-scope') {
    readEditorFields();
    var sv = el.getAttribute('data-v');
    if (sv !== ed.scope) switchScope(sv);
    renderEditor();
    return;
  }
  if (act === 'ed-owner') {
    readEditorFields();
    ed.owner = el.getAttribute('data-v');
    UI.lastPerson = ed.owner;
    var co = cardOwnerName(ed.method);
    if (co && co !== ed.owner && co !== '부부') ed.method = firstCreditName(ed.owner);
    renderEditor();
    return;
  }
  if (act === 'ed-cat') {
    readEditorFields();
    var nc = el.getAttribute('data-v');
    if (nc !== ed.cat) {
      ed.cat = nc;
      ed.sub = (SUBCATS[nc] || [])[0] || '';
    }
    renderEditor();
    return;
  }
  if (act === 'ed-sub') { readEditorFields(); ed.sub = el.getAttribute('data-v'); renderEditor(); return; }
  if (act === 'ed-inst') { readEditorFields(); ed.inst = clamp(num(el.getAttribute('data-v')) || 1, 1, 36); var ic = document.getElementById('edInstCustom'); if (ic) ic.value = ''; renderEditor(); return; }
  if (act === 'ed-method') {
    readEditorFields();
    ed.method = el.getAttribute('data-v');
    var mo = cardOwnerName(ed.method);
    if (ed.scope === 'personal' && (mo === 'jehun' || mo === 'jiwon') && mo !== ed.owner) {
      ed.owner = mo;
      UI.lastPerson = mo;
    }
    renderEditor();
    return;
  }
  if (act === 'amt-add') { readEditorFields(); ed.amount = (ed.amount || 0) + num(el.getAttribute('data-v')); renderEditor(); return; }
  if (act === 'amt-clear') { readEditorFields(); ed.amount = 0; renderEditor(); return; }
  if (act === 'ed-save') { saveEditor(); return; }
  if (act === 'ed-delete') { deleteEditing(); return; }
});
function readFundInputs() {
  var p = document.getElementById('fd-principal');
  if (p) DB.fund.principal = num(p.value);
}

document.addEventListener('input', function (e) {
  var t = e.target;
  if (!t) return;
  if (t.id === 'search') { UI.q = String(t.value || '').trim(); render(); return; }
  if (t.id === 'edAmount') {
    var digits = String(t.value || '').replace(/[^0-9]/g, '').slice(0, 12);
    t.value = digits ? comma(digits) : '';
    return;
  }
  if (/^st-|^fd-/.test(t.id) && t.inputMode === 'numeric' && /^[\d,]*$/.test(t.value)) {
    var d2 = String(t.value || '').replace(/[^0-9]/g, '');
    t.value = d2 ? comma(d2) : '';
  }
});
document.addEventListener('change', function (e) {
  var t = e.target;
  if (!t) return;
  if (t.id === 'fd-principal') { DB.fund.principal = num(t.value); commit(''); }
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    if (!document.getElementById('cfWrap').hidden) closeConfirm(false);
    else if (sheetOpenFlag) closeSheet();
  }
  if (e.key === 'Enter' && e.target && e.target.id === 'edAmount') {
    e.preventDefault();
    var m = document.getElementById('edMemo');
    if (m) m.focus();
  }
});

document.getElementById('cfYes').addEventListener('click', function () { closeConfirm(true); });
document.getElementById('cfNo').addEventListener('click', function () { closeConfirm(false); });
document.getElementById('cfWrap').addEventListener('click', function (e) { if (e.target === this || e.target.className === 'veil') closeConfirm(false); });

/* ---------------- 시작 ---------------- */
(function boot() {
  ROOM = resolveRoom();
  var loaded = loadLocal();
  DB = loaded ? ensureDoc(loaded) : defaultDoc();
  bindSearchState();
  render();
  if (typeof syncInit === 'function') syncInit();
  setTimeout(render, 0);
  document.body.classList.remove('lock');
})();

function bindSearchState() {
  if (UI.q) {
    document.getElementById('searchWrap').classList.add('open');
    var s = document.getElementById('search');
    if (s) s.value = UI.q;
  }
}
window.addEventListener('load', function () {
  if (UI.q) {
    var s = document.getElementById('search');
    if (s) s.value = UI.q;
  }
});
