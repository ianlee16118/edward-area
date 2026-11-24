/* 全站背景音乐：提前预载、先定位后播放、跨页续接与切页淡接 */
(function () {
  var SRC = "../assets/audio/bgm-edward.mp3";
  var STORE_KEY = "stage-bgm-edward";
  var POS_KEY = "stage-bgm-edward-pos";
  var POS_AT_KEY = "stage-bgm-edward-at";
  var VOLUME = 0.32;

  var audio = document.getElementById("stageBgmAudio");
  if (!audio) {
    audio = new Audio();
    audio.src = SRC;
  } else if (!audio.getAttribute("src")) {
    audio.src = SRC;
  }
  audio.loop = true;
  audio.preload = "auto";
  audio.volume = 0;
  audio.setAttribute("playsinline", "");

  var startAt = 0;
  var savedAt = 0;
  try {
    startAt = parseFloat(sessionStorage.getItem(POS_KEY)) || 0;
    savedAt = parseFloat(sessionStorage.getItem(POS_AT_KEY)) || 0;
  } catch (e) {}
  if (!isFinite(startAt) || startAt < 0) startAt = 0;
  if (!isFinite(savedAt) || savedAt <= 0) savedAt = 0;
  if (startAt > 0 && savedAt) {
    // 把上一页卸载、当前页加载的这段时间也补进播放位置，避免切页后重复刚听过的一小段。
    startAt += Math.min(2.5, Math.max(0, (Date.now() - savedAt) / 1000));
  }

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "music-toggle";
  btn.id = "musicToggle";
  btn.setAttribute("aria-pressed", "false");
  btn.innerHTML =
    '<span class="music-disc" aria-hidden="true"><span class="music-note">♪</span></span>' +
    '<span class="music-bars" aria-hidden="true"><i></i><i></i><i></i></span>' +
    '<span class="music-text">BGM</span>';

  var actions = document.querySelector(".topbar .actions");
  if (actions) actions.insertBefore(btn, actions.querySelector(".resume-btn") || null);
  else document.body.appendChild(btn);

  var fadeTimer = null;
  var wantPlay = true;
  var isPlaying = false;
  var playToken = 0;
  var prepareToken = 0;
  var lastSave = 0;
  var hasResumePoint = startAt > 0.4;
  try {
    wantPlay = localStorage.getItem(STORE_KEY) !== "0";
  } catch (e) {}

  function label(key) {
    return window.stageT ? window.stageT(key) : key;
  }

  function syncA11y(playing) {
    btn.setAttribute("aria-pressed", playing ? "true" : "false");
    btn.setAttribute("aria-label", label(playing ? "pause" : "play"));
    btn.title = label(playing ? "pause" : "play");
  }

  function setState(playing) {
    isPlaying = playing;
    btn.classList.toggle("is-playing", playing);
    btn.classList.toggle("is-ready", !playing && wantPlay);
    syncA11y(playing);
  }

  function savePos() {
    if (audio.currentTime < 0.15) return;
    try {
      sessionStorage.setItem(POS_KEY, String(audio.currentTime));
      sessionStorage.setItem(POS_AT_KEY, String(Date.now()));
    } catch (e) {}
  }

  function fadeTo(target, duration, done) {
    clearInterval(fadeTimer);
    fadeTimer = null;
    target = Math.max(0, Math.min(1, target));
    if (!duration) {
      audio.volume = target;
      if (done) done();
      return;
    }
    var from = audio.volume;
    var startedAt = Date.now();
    fadeTimer = setInterval(function () {
      var p = Math.min(1, (Date.now() - startedAt) / duration);
      audio.volume = from + (target - from) * p;
      if (p >= 1) {
        clearInterval(fadeTimer);
        fadeTimer = null;
        audio.volume = target;
        if (done) done();
      }
    }, 16);
  }

  // 元数据就绪后先跳到上一页保存的位置，再开始 play；避免先从头播一下再跳转造成的卡顿。
  function prepare(callback) {
    var token = ++prepareToken;

    function finish() {
      if (token !== prepareToken) return;
      hasResumePoint = false;
      callback();
    }

    function afterMeta() {
      if (token !== prepareToken) return;
      if (hasResumePoint && isFinite(audio.duration) && audio.duration > 0) {
        var target = startAt % audio.duration;
        if (Math.abs(audio.currentTime - target) > 0.08) {
          try { audio.currentTime = target; } catch (e) { finish(); return; }
          var seekTimer = setTimeout(finish, 700);
          audio.addEventListener("seeked", function () {
            clearTimeout(seekTimer);
            finish();
          }, { once: true });
          return;
        }
      }
      finish();
    }

    if (audio.readyState >= 1 && isFinite(audio.duration) && audio.duration > 0) afterMeta();
    else audio.addEventListener("loadedmetadata", afterMeta, { once: true });
  }

  function unarmGesture() {
    document.removeEventListener("pointerdown", resumeOnGesture, true);
  }

  function resumeOnGesture(e) {
    if (btn.contains(e.target)) return;
    unarmGesture();
    if (!isPlaying && wantPlay) start(true);
  }

  function armGesture() {
    document.removeEventListener("pointerdown", resumeOnGesture, true);
    document.addEventListener("pointerdown", resumeOnGesture, true);
  }

  function start(withFade) {
    var token = ++playToken;
    wantPlay = true;
    btn.classList.remove("needs-tap");
    unarmGesture();
    try { localStorage.setItem(STORE_KEY, "1"); } catch (e) {}
    if (audio.readyState === 0) audio.load();
    setState(true);
    prepare(function () {
      if (token !== playToken || !wantPlay) return;
      var promise = audio.play();
      if (!promise || !promise.then) {
        fadeTo(VOLUME, withFade ? 260 : 0);
        return;
      }
      promise.then(function () {
        if (token !== playToken || !wantPlay) {
          audio.pause();
          return;
        }
        setState(true);
        fadeTo(VOLUME, withFade ? 260 : 0);
      }).catch(function () {
        if (token !== playToken) return;
        audio.pause();
        audio.volume = 0;
        setState(false);
        if (wantPlay) {
          btn.classList.add("needs-tap");
          armGesture();
        }
      });
    });
  }

  function pause() {
    playToken += 1;
    prepareToken += 1;
    wantPlay = false;
    unarmGesture();
    btn.classList.remove("needs-tap");
    try { localStorage.setItem(STORE_KEY, "0"); } catch (e) {}
    savePos();
    setState(false);
    fadeTo(0, 520, function () {
      if (!wantPlay) audio.pause();
    });
  }

  btn.addEventListener("click", function () {
    if (isPlaying || !audio.paused) pause();
    else start(true);
  });

  audio.addEventListener("timeupdate", function () {
    var now = Date.now();
    if (now - lastSave > 2500) {
      lastSave = now;
      savePos();
    }
  });

  document.addEventListener("stage:languagechange", function () {
    syncA11y(isPlaying);
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) savePos();
  });

  window.addEventListener("pagehide", function () {
    savePos();
    audio.pause();
  });

  window.addEventListener("pageshow", function (e) {
    if (e.persisted && wantPlay && audio.paused) start(false);
  });

  // 供页面切换逻辑调用：先短淡出，再离开当前文档。
  window.stageBgmFadeOut = function (duration) {
    savePos();
    if (audio.paused || audio.volume <= 0) return Promise.resolve();
    return new Promise(function (resolve) {
      fadeTo(0, duration || 180, resolve);
    });
  };

  setState(false);

  if (wantPlay) {
    setTimeout(function () {
      if (!wantPlay || isPlaying) return;
      start(true);
    }, 180);
  }
})();
