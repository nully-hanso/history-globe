/* 진도 백업 (2026-12-15, 클라우드로 옮기기 전)
   iPad 홈 화면 앱은 아이콘마다 저장공간이 따로예요. 이 앱 아이콘 안에 있는 localStorage 전체를
   JSON 파일 하나로 저장해요(공유 시트 → '파일에 저장'). 저장을 마칠 때까지 화면 아래에 안내가 떠요.
   쓰는 법: <script src="backup.js" data-app="chess" defer></script>  — 원본은 kids-hub/shared/backup.js */
(function () {
  var DONE = "progress-backup-done";
  var AUTO_PROMPT = false;   // 2026-12-15 엄마 아빠가 백업을 마쳐서 자동 안내는 껐어요. 저장 기능(window.progressBackup)은 그대로.
  var app = (document.currentScript && document.currentScript.dataset.app) || location.pathname.split("/")[1] || "app";

  function snapshot() {
    var data = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k !== DONE) data[k] = localStorage.getItem(k);   // 값은 글자 그대로 (다시 넣을 때 바꿀 필요 없게)
    }
    return { app: app, origin: location.origin, path: location.pathname, savedAt: new Date().toISOString(),
             standalone: !!(navigator.standalone || matchMedia("(display-mode: standalone)").matches),
             count: Object.keys(data).length, data: data };
  }

  function fileName() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, "0"); };
    return "진도백업-" + app + "-" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + ".json";
  }

  async function save() {
    var snap = snapshot();
    var file = new File([JSON.stringify(snap, null, 1)], fileName(), { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file] });          // 취소하면 AbortError → 완료로 치지 않아요
    } else {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(file); a.download = file.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    }
    localStorage.setItem(DONE, snap.savedAt);
    return snap;
  }
  window.progressBackup = { snapshot: snapshot, save: save };

  function banner() {
    if (!AUTO_PROMPT) return;
    var hasProgress = false;
    for (var i = 0; i < localStorage.length; i++) if (localStorage.key(i) !== DONE) { hasProgress = true; break; }
    if (!hasProgress || localStorage.getItem(DONE)) return;

    var bar = document.createElement("div");
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "진도 백업");
    bar.style.cssText = "position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483647;" +
      "display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;max-width:calc(100% - 24px);padding:12px 14px;border-radius:18px;" +
      "background:#2F3A53;color:#fff;font:600 16px/1.3 ui-rounded,-apple-system,'Apple SD Gothic Neo',sans-serif;box-shadow:0 6px 0 rgba(0,0,0,.25)";
    var msg = document.createElement("span");
    msg.textContent = "엄마 아빠: 업데이트 전에 이 앱의 진도를 저장해 주세요";
    var go = document.createElement("button"), later = document.createElement("button");
    go.type = later.type = "button";
    go.textContent = "진도 파일 저장";
    later.textContent = "나중에";
    go.style.cssText = "font:inherit;border:0;border-radius:12px;padding:10px 14px;background:#FFCD3C;color:#2F3A53;cursor:pointer";
    later.style.cssText = "font:inherit;border:0;border-radius:12px;padding:10px 12px;background:transparent;color:#C9D2E6;cursor:pointer";
    go.onclick = function () {
      go.disabled = true;
      save().then(function (s) {
        msg.textContent = "저장했어요 (" + s.count + "개 항목). 파일 앱에서 확인해 주세요";
        go.remove(); later.textContent = "닫기";
      }).catch(function (e) {
        go.disabled = false;
        if (e && e.name !== "AbortError") msg.textContent = "저장하지 못했어요: " + (e.message || e) + " — 다시 눌러 주세요";
      });
    };
    later.onclick = function () { bar.remove(); };   // 다음에 열면 다시 떠요
    bar.append(msg, go, later);
    document.body.appendChild(bar);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", banner); else banner();
})();
