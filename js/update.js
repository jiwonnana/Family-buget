/* =========================================================
   update.js — 새 버전 자동 확인 · iOS 홈 화면 앱 캐시 우회 새로고침
   ---------------------------------------------------------
   · 앱을 열 때 / 화면으로 돌아올 때 version.json 을 확인해
     서버 버전(v)이 APP_BUILD 와 다르면 새 주소로 다시 열어요.
   · iOS "홈 화면에 추가" 앱은 index.html 을 캐시해 두므로
     단순 reload 대신 주소에 _v=<버전> 을 붙여 새로 받아옵니다.
     (room 등 기존 파라미터는 그대로 유지)

   ▶ 배포할 때: version.json 의 v, js/store.js 의 APP_BUILD,
     index.html 의 ?v= 숫자를 함께 올리면 됩니다.
   ========================================================= */
'use strict';

var UPDATE_MIN_GAP = 8000;              /* 자동 확인 최소 간격(ms) */
var UPDATE_RETRY_MS = 5000;             /* 미룬 새 버전을 다시 시도하는 간격 */
var UPDATE_STORE_KEY = 'fb_reloaded_v'; /* 무한 새로고침 방지 */
var updateLastAt = 0;
var updateChecking = false;
var updateServerV = '';
var updatePendingV = '';
var updateRetryTimer = null;

function currentBuild() {
  return (typeof APP_BUILD === 'string' && APP_BUILD) ? APP_BUILD : '';
}

/* version.json — 캐시를 절대 쓰지 않도록 매번 다른 주소로 요청 */
function versionURL() {
  return 'version.json?_=' + Date.now();
}

/* 현재 주소의 room 등 기존 파라미터를 유지한 채 _v 만 새로 갱신 */
function cacheBustURL(v) {
  var base = location.origin + location.pathname + location.search;
  var hash = location.hash || '';
  try {
    var url = new URL(base);
    url.searchParams.set('_v', String(v));
    return url.href + hash;
  } catch (e) {
    var sep = base.indexOf('?') >= 0 ? '&' : '?';
    return base + sep + '_v=' + encodeURIComponent(String(v)) + hash;
  }
}

function reloadWithCacheBust(v) {
  var next = cacheBustURL(v);
  try { location.replace(next); } catch (e) { location.reload(); }
}

function updateBusyWithInput() {
  try {
    if (typeof sheetOpen === 'function' && sheetOpen()) return true;
    var cf = document.getElementById('cfWrap');
    if (cf && !cf.hidden) return true;
  } catch (e) {}
  return false;
}

function rememberReload(v) {
  try { sessionStorage.setItem(UPDATE_STORE_KEY, String(v)); } catch (e) {}
}
function alreadyReloadedFor(v) {
  try { return sessionStorage.getItem(UPDATE_STORE_KEY) === String(v); } catch (e) { return false; }
}

/* 화면에 버전 정보가 떠 있으면 갱신 (설정 시트의 '지금 버전') */
function paintVersionInfo() {
  var box = document.getElementById('appVer');
  if (!box) return;
  var cur = currentBuild() || '-';
  box.innerHTML = '지금 버전 <b>' + esc(cur) + '</b>' +
    (updateServerV ? ' · 서버 최신 <b>' + esc(updateServerV) + '</b>' : '') +
    (updateServerV && updateServerV === currentBuild() ? ' ✓' : '');
}

/* 자동 확인: 서버가 더 새 버전이면 캐시를 비켜 새로고침 */
function checkVersion(opts) {
  opts = opts || {};
  if (updateChecking) return;
  var now = Date.now();
  if (!opts.force && now - updateLastAt < UPDATE_MIN_GAP) return;
  updateLastAt = now;
  updateChecking = true;

  var timer = setTimeout(function () { updateChecking = false; }, 7000);

  fetch(versionURL(), { cache: 'no-store', credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      clearTimeout(timer);
      updateChecking = false;
      var sv = (j && (j.v || j.version)) ? String(j.v || j.version) : '';
      if (!sv) return;
      updateServerV = sv;
      paintVersionInfo();
      if (!currentBuild() || sv === currentBuild()) { updatePendingV = ''; return; }
      /* 새 버전이 있는데 사용자가 입력 중이면 저장이 끝난 뒤로 미룬다 */
      if (updateBusyWithInput()) { updatePendingV = sv; schedulePendingReload(); return; }
      if (alreadyReloadedFor(sv)) return;
      rememberReload(sv);
      reloadWithCacheBust(sv);
    })
    .catch(function () {
      clearTimeout(timer);
      updateChecking = false;
    });
}

function schedulePendingReload() {
  if (updateRetryTimer) return;
  updateRetryTimer = setInterval(function () {
    if (!updatePendingV) { clearInterval(updateRetryTimer); updateRetryTimer = null; return; }
    if (updateBusyWithInput()) return;
    var v = updatePendingV;
    updatePendingV = '';
    clearInterval(updateRetryTimer);
    updateRetryTimer = null;
    if (alreadyReloadedFor(v)) return;
    rememberReload(v);
    reloadWithCacheBust(v);
  }, UPDATE_RETRY_MS);
}

/* 입력 시트가 닫히면 미뤄 둔 새 버전 적용 */
function updateFlushPending() {
  if (!updatePendingV) return;
  if (updateBusyWithInput()) return;
  var v = updatePendingV;
  updatePendingV = '';
  if (updateRetryTimer) { clearInterval(updateRetryTimer); updateRetryTimer = null; }
  if (alreadyReloadedFor(v)) return;
  rememberReload(v);
  setTimeout(function () { reloadWithCacheBust(v); }, 1200);
}

/* 수동 새로고침: 서버 버전을 먼저 확인하고, 무조건 캐시를 비켜 새로 불러온다 */
function manualRefresh() {
  if (typeof toast === 'function') toast('최신 버전으로 새로고침…');
  var stamp = 'm' + Date.now();
  var go = function () { reloadWithCacheBust(stamp); };
  var timer = setTimeout(go, 2500);
  fetch(versionURL(), { cache: 'no-store', credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      clearTimeout(timer);
      var sv = (j && (j.v || j.version)) ? String(j.v || j.version) : '';
      if (sv) { updateServerV = sv; rememberReload(sv); }
      go();
    })
    .catch(function () { clearTimeout(timer); go(); });
}

function bindUpdateWatch() {
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') checkVersion();
  });
  window.addEventListener('pageshow', function (e) { if (e && e.persisted) checkVersion(); });
  window.addEventListener('online', function () { checkVersion({ force: true }); });
  /* 첫 확인은 화면이 그려진 뒤에 (초기 로딩·동기화를 방해하지 않도록) */
  setTimeout(function () { checkVersion({ force: true }); }, 1200);
}

bindUpdateWatch();
