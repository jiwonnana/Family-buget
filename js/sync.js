/* =========================================================
   sync.js — Supabase 실시간 공유 (localStorage fallback 포함)
   방(room_id) 하나에 가계부 전체를 jsonb로 저장합니다.
   ========================================================= */
'use strict';

var SB_URL = 'https://vmrcstnytblkogsvepkz.supabase.co';
var SB_KEY = 'sb_publishable_815ZYV6xg1_8oVxdREt9Tg_U2AuxL2z';
var SB_TABLE = 'budgets';
var DEFAULT_ROOM = 'fb-60dx8dv6evp9';
/* 예전에 쓰던 유추 가능한 방 코드 → 새 기본 방으로 옮겨 갑니다. */
var LEGACY_ROOMS = { 'jiwon-family-budget-2027': 1 };
var ROOM_KEY = 'jwon-budget-room';
var PUSH_DELAY = 420;
var POLL_MS = 10000;

var NETTXT = {
  init: '연결 중…', syncing: '저장 중…', live: '실시간 공유 중',
  poll: '공유 중·자동 갱신', local: '이 기기에만 저장', error: '공유 오류', offline: '오프라인'
};

var roomId = '';
var sb = null, chan = null, chanOK = false, chanStatus = 'idle', chanRetry = null;
var netState = 'init';
var pushTimer = null, pushing = false, pushAgain = false;
var tableMissing = false, dbBlocked = '';
var fetchSeq = 0, pollTimer = null, deferredRemote = null;
var syncNoteKind = '', syncNoteClosed = {};

function cleanRoom(s) {
  s = String(s || '').trim().toLowerCase().slice(0, 60);
  s = s.replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return s;
}
function resolveRoom() {
  var m = /[?&]room=([^&#]*)/.exec(location.search || '');
  var r = '';
  if (m) { try { r = cleanRoom(decodeURIComponent(m[1])); } catch (e) { r = ''; } }
  if (!r) { try { r = cleanRoom(localStorage.getItem(ROOM_KEY) || ''); } catch (e) { r = ''; } }
  if (LEGACY_ROOMS[r]) r = '';
  if (!r) r = DEFAULT_ROOM;
  try { localStorage.setItem(ROOM_KEY, r); } catch (e) {}
  return r;
}
function shareURL() {
  return location.origin + location.pathname + '?room=' + encodeURIComponent(roomId);
}
function setNet(s, txt) {
  netState = s;
  var el = document.getElementById('netState');
  if (!el) return;
  el.className = 'net ' + (s === 'poll' ? 'syncing' : s);
  el.innerHTML = '<i></i>' + esc(txt || NETTXT[s] || '');
  el.title = '방 코드: ' + roomId;
  var box = document.getElementById('netState2');
  if (box) box.textContent = NETTXT[s] || '';
}
function showSyncNote(kind, html) {
  if (syncNoteClosed[kind]) return;
  syncNoteKind = kind;
  var box = document.getElementById('syncwarn');
  if (!box) return;
  var t = document.getElementById('syncwarnText');
  if (t) t.innerHTML = html;
  box.hidden = false;
}
function hideSyncNote() {
  var box = document.getElementById('syncwarn');
  if (box) box.hidden = true;
  syncNoteKind = '';
}

function loadLib(cb) {
  if (window.supabase && window.supabase.createClient) return cb(null);
  var s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  s.async = true;
  s.onload = function () { cb(window.supabase && window.supabase.createClient ? null : new Error('no-lib')); };
  s.onerror = function () { cb(new Error('load-error')); };
  document.head.appendChild(s);
}

function syncInit() {
  roomId = resolveRoom();
  setNet('init');
  loadLib(function (err) {
    if (err || !(window.supabase && window.supabase.createClient)) {
      setNet('local');
      showSyncNote('lib', 'ⓘ 공유 기능을 불러오지 못했어요. 입력한 내용은 <b>이 기기</b>에 저장돼요.');
      return;
    }
    try {
      sb = window.supabase.createClient(SB_URL, SB_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 10 } }
      });
    } catch (e) {
      sb = null;
      setNet('local');
      showSyncNote('lib', 'ⓘ 공유 기능을 시작하지 못했어요. 입력한 내용은 <b>이 기기</b>에 저장돼요.');
      return;
    }
    subscribeChannel();
    initialPull();
    startPoll();
    bindWake();
  });
}

function subscribeChannel() {
  if (!sb) return;
  try {
    if (chan) { try { sb.removeChannel(chan); } catch (e) {} chan = null; }
    chanStatus = 'connecting';
    chan = sb.channel('budgets-' + roomId);
    chan.on('postgres_changes', { event: '*', schema: 'public', table: SB_TABLE, filter: 'room_id=eq.' + roomId }, onRemoteRow);
    chan.subscribe(function (status) {
      if (status === 'SUBSCRIBED') {
        chanOK = true; chanStatus = 'joined';
        setNet(dbBlocked ? 'local' : 'live');
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        chanOK = false; chanStatus = 'error';
        if (!dbBlocked && netState !== 'offline') setNet('poll');
        if (!chanRetry) {
          chanRetry = setTimeout(function () {
            chanRetry = null;
            if (chanStatus === 'error' && !tableMissing) subscribeChannel();
          }, 8000);
        }
      } else if (status === 'CLOSED') {
        chanOK = false; chanStatus = 'idle';
      }
    });
  } catch (e) {
    chanOK = false; chanStatus = 'error';
    if (!tableMissing) setNet('poll');
  }
}

function fetchRow(cb) {
  if (!sb) return;
  var seq = ++fetchSeq;
  try {
    sb.from(SB_TABLE).select('data,updated_at').eq('room_id', roomId).limit(1).then(function (res) {
      if (seq !== fetchSeq) return;
      if (res && res.error) { cb(res.error, null); return; }
      cb(null, (res && res.data && res.data[0]) || null);
    }, function () { if (seq === fetchSeq) cb({ offline: true }, null); });
  } catch (e) { cb({ offline: true }, null); }
}

function initialPull() {
  if (!sb) return;
  if (!tableMissing) setNet('syncing');
  fetchRow(function (err, row) {
    if (err) { handleDbError(err); return; }
    tableMissing = false; dbBlocked = '';
    hideSyncNote();
    var curAt = Date.parse(DB.updatedAt || '') || 0;
    if (!row) { flushPush(); return; }
    var at = Date.parse(row.updated_at || '') || 0;
    if (Array.isArray(DB.txns) && DB.txns.length && curAt && curAt > at + 3000) { flushPush(); return; }
    if (!applyRemoteDoc(row.data, at, { silent: true })) { flushPush(); return; }
    setNet(chanOK ? 'live' : 'poll');
  });
}

function refreshNow() {
  if (!sb || tableMissing) return;
  fetchRow(function (err, row) {
    if (err) { handleDbError(err); return; }
    tableMissing = false; dbBlocked = '';
    hideSyncNote();
    if (!row) { if (!pushing && !pushTimer) flushPush(); return; }
    var at = Date.parse(row.updated_at || '') || 0;
    var curAt = Date.parse(DB.updatedAt || '') || 0;
    if (pushing || pushTimer) { deferredRemote = { data: row.data, at: at }; return; }
    if (at > curAt) {
      if (sheetOpen()) deferredRemote = { data: row.data, at: at };
      else applyRemoteDoc(row.data, at);
    }
    setNet(chanOK ? 'live' : 'poll');
  });
}

function queuePush() {
  if (!sb || tableMissing) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(function () { pushTimer = null; flushPush(); }, PUSH_DELAY);
  if (netState !== 'live') setNet('syncing');
}

/* 서버 최신본과 합쳐서 저장 (동시에 입력해도 서로의 내역이 사라지지 않게) */
function flushPush() {
  if (!sb || tableMissing) return;
  if (pushing) { pushAgain = true; return; }
  pushTimer = null;
  pushing = true; pushAgain = false;
  var localDoc = getLocalDoc();
  fetchRow(function (err, row) {
    var doc = localDoc;
    if (!err && row && row.data) doc = mergeDocs(localDoc, row.data);
    var iso = new Date().toISOString();
    try {
      sb.from(SB_TABLE).upsert({ room_id: roomId, data: doc, updated_at: iso }, { onConflict: 'room_id' }).then(function (res) {
        pushing = false;
        if (res && res.error) {
          handleDbError(res.error, true);
          if (pushAgain) { pushAgain = false; flushPush(); }
          return;
        }
        tableMissing = false; dbBlocked = '';
        hideSyncNote();
        deferredRemote = null;
        DB.updatedAt = iso;
        saveLocal(iso);
        flashSaved('공유됨');
        setNet(chanOK ? 'live' : 'poll');
        if (pushAgain) { pushAgain = false; flushPush(); }
      }, function () {
        pushing = false;
        setNet(navigator.onLine ? 'error' : 'offline');
        if (pushAgain) { pushAgain = false; flushPush(); }
      });
    } catch (e) {
      pushing = false;
      setNet('error');
    }
  });
}

function mergedLive() {
  if (!deferredRemote) return;
  var d = deferredRemote;
  if (pushing || pushTimer || sheetOpen()) return;
  deferredRemote = null;
  var curAt = Date.parse(DB.updatedAt || '') || 0;
  if (d.at && d.at <= curAt) return;
  applyRemoteDoc(d.data, d.at);
}

function onRemoteRow(p) {
  if (!p || p.eventType === 'DELETE' || !p.new) return;
  var row = p.new;
  if (row.room_id !== roomId) return;
  var at = Date.parse(row.updated_at || '') || 0;
  if (pushing || pushTimer || sheetOpen()) { deferredRemote = { data: row.data, at: at }; return; }
  var curAt = Date.parse(DB.updatedAt || '') || 0;
  if (at && at <= curAt) return;
  applyRemoteDoc(row.data, at);
}

/* 로컬 문서 + 원격 문서 병합 */
function mergeDocs(local, remote) {
  var l = ensureDoc(local), r = ensureDoc(remote);
  var useRemoteMeta = (Date.parse(r.updatedAt || '') || 0) >= (Date.parse(l.updatedAt || '') || 0);
  var newest = useRemoteMeta ? r : l;
  var del = {}, cutoff = Date.now() - 1000 * 60 * 60 * 24 * 120;
  [l.deleted || [], r.deleted || []].forEach(function (arr) {
    arr.forEach(function (x) {
      if (!x || !x.id) return;
      if (!del[x.id]) del[x.id] = x.at || 0;
      else if ((x.at || 0) > del[x.id]) del[x.id] = x.at || 0;
    });
  });
  var map = {};
  /* 같은 내역이 양쪽에 있으면 더 새 문서(updatedAt) 쪽 내용을 쓴다.
     기기마다 갖고 있는 내역을 한쪽에서 고쳐도(소분류·메모) 다른 기기에 적용되도록. */
  (useRemoteMeta ? [r.txns || [], l.txns || []] : [l.txns || [], r.txns || []]).forEach(function (arr) {
    arr.forEach(function (t) { if (t && t.id && !map[t.id]) map[t.id] = t; });
  });
  var out = defaultDoc();
  out.settings = JSON.parse(JSON.stringify(newest.settings));
  out.fund = JSON.parse(JSON.stringify(newest.fund));
  out.savingInfo = newest.savingInfo ? JSON.parse(JSON.stringify(newest.savingInfo)) : (r.savingInfo || l.savingInfo || null);
  out.assets = JSON.parse(JSON.stringify(newest.assets || r.assets || l.assets || { savings: 0, pension: 0, pensionRate: 0, military: 0, emergency: 0 }));
  out.savingAccounts = JSON.parse(JSON.stringify((newest.savingAccounts && newest.savingAccounts.length ? newest.savingAccounts : (r.savingAccounts && r.savingAccounts.length ? r.savingAccounts : l.savingAccounts)) || []));
  out.fundAccounts = JSON.parse(JSON.stringify((newest.fundAccounts && newest.fundAccounts.length ? newest.fundAccounts : (r.fundAccounts && r.fundAccounts.length ? r.fundAccounts : l.fundAccounts)) || []));
  out.pensionAccounts = JSON.parse(JSON.stringify((newest.pensionAccounts && newest.pensionAccounts.length ? newest.pensionAccounts : (r.pensionAccounts && r.pensionAccounts.length ? r.pensionAccounts : l.pensionAccounts)) || []));
  out.militaryAccounts = JSON.parse(JSON.stringify((newest.militaryAccounts && newest.militaryAccounts.length ? newest.militaryAccounts : (r.militaryAccounts && r.militaryAccounts.length ? r.militaryAccounts : l.militaryAccounts)) || []));
  out.emergencyLogs = JSON.parse(JSON.stringify((newest.emergencyLogs && newest.emergencyLogs.length ? newest.emergencyLogs : (r.emergencyLogs && r.emergencyLogs.length ? r.emergencyLogs : l.emergencyLogs)) || []));
  out.fundHistory = JSON.parse(JSON.stringify((newest.fundHistory && newest.fundHistory.length ? newest.fundHistory : (r.fundHistory && r.fundHistory.length ? r.fundHistory : l.fundHistory)) || []));
  out.pensionHistory = JSON.parse(JSON.stringify((newest.pensionHistory && newest.pensionHistory.length ? newest.pensionHistory : (r.pensionHistory && r.pensionHistory.length ? r.pensionHistory : l.pensionHistory)) || []));
  out.assetHistory = JSON.parse(JSON.stringify((newest.assetHistory && newest.assetHistory.length ? newest.assetHistory : (r.assetHistory && r.assetHistory.length ? r.assetHistory : l.assetHistory)) || []));
  out.txns = Object.keys(map).map(function (k) { return map[k]; }).filter(function (t) { return !del[t.id]; });
  out.deleted = Object.keys(del).filter(function (id) { return del[id] > cutoff; })
    .map(function (id) { return { id: id, at: del[id] }; }).slice(-300);
  out.updatedAt = newest.updatedAt;
  return out;
}

function handleDbError(err, isWrite) {
  var code = String((err && (err.code || err.status)) || '');
  var msg = String((err && err.message) || '');
  if (err && err.offline) { setNet(navigator.onLine ? 'error' : 'offline'); return; }
  if (code === 'PGRST205' || code === '42P01' || code === '404' || /Could not find the table|does not exist/i.test(msg)) {
    tableMissing = true; dbBlocked = 'missing';
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    setNet('local');
    showSyncNote('note', 'ⓘ 공유 저장소가 아직 준비되지 않아 지금은 <b>이 기기에만</b> 저장하고 있어요. 준비가 끝나면 자동으로 켜져요.');
    return;
  }
  if (code === '42501' || code === '401' || code === '403' || /row-level security|permission denied|Invalid API key|JWT/i.test(msg)) {
    tableMissing = false; dbBlocked = 'denied';
    setNet('local');
    showSyncNote('rls', 'ⓘ 공유 저장소 권한 설정이 아직 남아 있어 지금은 <b>이 기기에만</b> 저장하고 있어요. 준비가 끝나면 자동으로 켜져요.');
    return;
  }
  tableMissing = false;
  setNet(navigator.onLine ? 'error' : 'offline');
  if (isWrite) showSyncNote('err', '⚠︎ 공유 서버에 저장하지 못했어요. 입력한 내용은 이 기기에 저장돼 있어요.');
}

function startPoll() {
  clearInterval(pollTimer);
  pollTimer = setInterval(function () {
    if (!sb) return;
    if (document.visibilityState !== 'visible') return;
    if (tableMissing) { initialPull(); return; }
    if (pushing || pushTimer) return;
    refreshNow();
  }, POLL_MS);
}

function bindWake() {
  document.addEventListener('visibilitychange', function () {
    if (!sb) return;
    if (document.visibilityState === 'hidden') {
      if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; flushPush(); }
    } else {
      refreshNow();
    }
  });
  window.addEventListener('focus', function () { if (sb) { refreshNow(); mergedLive(); } });
  window.addEventListener('online', function () {
    if (!sb) return;
    setNet('syncing');
    if (tableMissing) initialPull(); else refreshNow();
  });
  window.addEventListener('offline', function () { setNet('offline'); });
  window.addEventListener('pagehide', function () {
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; flushPush(); }
  });
}
