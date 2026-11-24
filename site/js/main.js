/* 舞台交互：主页追光 + 子页追光 + 换场读条 + 站内软导航 */
(function () {
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var pageCoreCleanup = null;
  var loader = null;
  var loaderBar = null;
  var loaderPercent = null;
  var loaderRunner = null;
  var loaderDest = null;
  var loaderMeterLabel = null;
  var progress = 0;
  var progressRaf = 0;
  var hideTimer = 0;
  var navigating = false;
  var navToken = 0;

  var PAGE_NAMES = {
    "index.html": ["返回舞台", "BACK TO STAGE"],
    "works.html": ["作品与项目", "WORKS"],
    "research.html": ["研究与发表", "RESEARCH"],
    "career.html": ["履历与教育", "CAREER"],
    "skills.html": ["技能与荣誉", "SKILLS"],
    "about.html": ["关于我", "ABOUT"],
    "contact.html": ["联系我", "CONTACT"]
  };

  function currentLang() {
    return document.documentElement.getAttribute("data-lang") === "en" ? "en" : "zh";
  }

  function pageName(pathname) {
    var file = (pathname || "").split("/").pop() || "index.html";
    var names = PAGE_NAMES[file] || ["下一站", "NEXT STOP"];
    return currentLang() === "en" ? names[1] : names[0];
  }

  function destForLink(a, target) {
    var label = a.querySelector(".label");
    if (label) {
      var first = label.firstChild;
      var text = first && first.textContent ? first.textContent.trim() : "";
      if (text) return text;
    }
    var raw = (a.textContent || "").replace(/\s+/g, " ").trim();
    raw = raw.replace(/^[←→·\s]+|[←→·\s]+$/g, "");
    return raw || pageName(target.pathname);
  }

  /* ---------- 主页 / 子页追光 ---------- */
  function bindStageSpotlight() {
    var stage = document.getElementById("stage");
    if (!stage) return null;
    var spotlight = document.getElementById("spotlight");
    var tx = 50, ty = 40, cx = 50, cy = 40;
    var raf = null;

    function lerp(a, b, t) { return a + (b - a) * t; }
    function loop() {
      cx = lerp(cx, tx, 0.09);
      cy = lerp(cy, ty, 0.09);
      if (spotlight) {
        spotlight.style.setProperty("--mx", cx + "%");
        spotlight.style.setProperty("--my", cy + "%");
      }
      raf = requestAnimationFrame(loop);
    }
    function onMove(e) {
      var r = stage.getBoundingClientRect();
      tx = (e.clientX - r.left) / r.width * 100;
      ty = (e.clientY - r.top) / r.height * 100;
      if (!raf) raf = requestAnimationFrame(loop);
    }
    function onLeave() { tx = 50; ty = 40; }

    stage.addEventListener("mousemove", onMove);
    stage.addEventListener("mouseleave", onLeave);
    if (!reduceMotion) loop();

    return function () {
      if (raf) cancelAnimationFrame(raf);
      raf = null;
      stage.removeEventListener("mousemove", onMove);
      stage.removeEventListener("mouseleave", onLeave);
    };
  }

  function bindPageSpotlight() {
    var page = document.querySelector("main.subpage");
    if (!page) return null;

    var spot = document.createElement("div");
    spot.className = "page-spotlight";
    spot.setAttribute("aria-hidden", "true");
    page.insertBefore(spot, page.firstChild);

    if (reduceMotion) {
      spot.style.setProperty("--sx", "50%");
      spot.style.setProperty("--sy", "32%");
      return null;
    }

    var tx = 50, ty = 32, cx = 50, cy = 32;
    var raf = null;
    function lerp(a, b, t) { return a + (b - a) * t; }
    function paint() {
      cx = lerp(cx, tx, 0.10);
      cy = lerp(cy, ty, 0.10);
      spot.style.setProperty("--sx", cx.toFixed(2) + "%");
      spot.style.setProperty("--sy", cy.toFixed(2) + "%");
      if (Math.abs(cx - tx) > 0.08 || Math.abs(cy - ty) > 0.08) raf = requestAnimationFrame(paint);
      else raf = null;
    }
    function onMove(e) {
      if (e.pointerType === "touch") return;
      tx = e.clientX / Math.max(1, document.documentElement.clientWidth) * 100;
      ty = e.clientY / Math.max(1, document.documentElement.clientHeight) * 100;
      if (!raf) raf = requestAnimationFrame(paint);
    }
    function onOut(e) {
      if (e.relatedTarget) return;
      tx = 50; ty = 32;
      if (!raf) raf = requestAnimationFrame(paint);
    }

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("mouseout", onOut);
    spot.style.setProperty("--sx", "50%");
    spot.style.setProperty("--sy", "32%");

    return function () {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("mouseout", onOut);
      if (raf) cancelAnimationFrame(raf);
      raf = null;
    };
  }

  function initPageEffects() {
    if (pageCoreCleanup) {
      pageCoreCleanup();
      pageCoreCleanup = null;
    }
    pageCoreCleanup = bindStageSpotlight() || bindPageSpotlight();
  }

  /* ---------- 换场读条页 ---------- */
  function ensureLoader() {
    if (loader) return;
    loader = document.createElement("div");
    loader.className = "page-loader";
    loader.id = "stagePageLoader";
    loader.setAttribute("role", "status");
    loader.setAttribute("aria-live", "polite");
    loader.setAttribute("aria-hidden", "true");
    loader.innerHTML =
      '<div class="loader-scene">' +
        '<div class="loader-stars" aria-hidden="true"></div>' +
        '<i class="loader-beam loader-beam-a" aria-hidden="true"></i>' +
        '<i class="loader-beam loader-beam-b" aria-hidden="true"></i>' +
        '<div class="loader-horizon" aria-hidden="true"></div>' +
        '<div class="loader-copy">' +
          '<span class="loader-kicker">STAGE TRANSIT</span>' +
          '<div class="loader-title"><span>NOW ENTERING</span><em id="stageLoaderDest">下一站</em></div>' +
          '<span class="loader-sub">EDWARD IS ON THE WAY</span>' +
        '</div>' +
        '<div class="loader-track" aria-hidden="true">' +
          '<span class="loader-track-glow"></span>' +
          '<span class="loader-bar"></span>' +
        '</div>' +
        '<div class="loader-runner" aria-hidden="true">' +
          '<span class="runner-speed"></span>' +
          '<img class="runner-ghost ghost-a" src="../assets/character/hero-v6/hero-running.webp" alt="">' +
          '<img class="runner-ghost ghost-b" src="../assets/character/hero-v6/hero-running.webp" alt="">' +
          '<img class="runner-main" src="../assets/character/hero-v6/hero-running.webp" alt="">' +
          '<span class="runner-shadow"></span>' +
        '</div>' +
        '<div class="loader-meter">' +
          '<span class="loader-percent">00%</span>' +
          '<span class="loader-meter-label">STAGE LOADING</span>' +
        '</div>' +
      '</div>';
    document.body.appendChild(loader);
    loaderBar = loader.querySelector(".loader-bar");
    loaderPercent = loader.querySelector(".loader-percent");
    loaderRunner = loader.querySelector(".loader-runner");
    loaderDest = loader.querySelector("#stageLoaderDest");
    loaderMeterLabel = loader.querySelector(".loader-meter-label");
  }

  function setLoaderProgress(value) {
    progress = Math.max(0, Math.min(100, value));
    if (!loader) return;
    loaderBar.style.width = progress + "%";
    loaderPercent.textContent = String(Math.round(progress)).padStart(2, "0") + "%";
    loaderRunner.style.left = (8 + progress * 0.84) + "%";
  }

  function showLoader(dest) {
    ensureLoader();
    clearTimeout(hideTimer);
    loaderDest.textContent = dest || pageName(location.href);
    loaderMeterLabel.textContent = "STAGE LOADING";
    loader.classList.remove("is-error");
    loader.classList.add("is-visible");
    loader.setAttribute("aria-hidden", "false");
    setLoaderProgress(0);

    cancelAnimationFrame(progressRaf);
    var startedAt = Date.now();
    function tick() {
      var p = Math.min(88, (Date.now() - startedAt) / 1000 * 88);
      if (p > progress) setLoaderProgress(p);
      if (p < 88) progressRaf = requestAnimationFrame(tick);
    }
    tick();
  }

  function finishLoader() {
    return new Promise(function (resolve) {
      cancelAnimationFrame(progressRaf);
      var from = progress;
      var startedAt = Date.now();
      function tick() {
        var p = from + (100 - from) * Math.min(1, (Date.now() - startedAt) / 180);
        setLoaderProgress(p);
        if (p < 100) progressRaf = requestAnimationFrame(tick);
        else setTimeout(resolve, 80);
      }
      tick();
    });
  }

  function hideLoader(immediate) {
    if (!loader) return;
    cancelAnimationFrame(progressRaf);
    loader.classList.remove("is-visible");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      loader.setAttribute("aria-hidden", "true");
    }, immediate ? 0 : 280);
  }

  function loaderError() {
    if (!loader) return;
    loader.classList.add("is-error");
    loaderMeterLabel.textContent = currentLang() === "en" ? "RECONNECTING" : "重新连接舞台";
    setLoaderProgress(100);
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  /* ---------- 软导航 ---------- */
  function fetchPage(href) {
    var controller = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, 8000);
    return fetch(href, {
      credentials: "same-origin",
      cache: "no-cache",
      signal: controller ? controller.signal : undefined
    }).then(function (response) {
      clearTimeout(timer);
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.text();
    }).catch(function (error) {
      clearTimeout(timer);
      throw error;
    });
  }

  function runInlineScripts(doc) {
    var scripts = doc.querySelectorAll("script:not([src])");
    scripts.forEach(function (old) {
      if (old.type && old.type !== "text/javascript") return;
      var text = old.textContent;
      if (!text || !text.trim()) return;
      var script = document.createElement("script");
      script.textContent = text;
      document.body.appendChild(script);
      script.remove();
    });
  }

  function refreshLang() {
    if (typeof window.applyLang === "function") {
      window.applyLang(currentLang());
    }
  }

  function updateActiveNav(target) {
    var file = (target.pathname || "").split("/").pop();
    document.querySelectorAll(".nav-links a").forEach(function (link) {
      link.classList.toggle("active", link.getAttribute("href") === file);
    });
  }

  function swapPage(html, target, opts) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var newRoot = doc.querySelector("[data-page-root]");
    var oldRoot = document.querySelector("[data-page-root]");
    if (!newRoot || !oldRoot) throw new Error("Page root missing");

    if (window.__stagePageCleanup) {
      try { window.__stagePageCleanup(); } catch (e) {}
      window.__stagePageCleanup = null;
    }
    if (pageCoreCleanup) {
      pageCoreCleanup();
      pageCoreCleanup = null;
    }

    var imported = document.importNode(newRoot, true);
    oldRoot.parentNode.replaceChild(imported, oldRoot);
    document.body.className = doc.body.className || "";

    var meta = document.querySelector('meta[name="description"]');
    var newMeta = doc.querySelector('meta[name="description"]');
    if (meta && newMeta) {
      meta.setAttribute("content", newMeta.getAttribute("content") || "");
      meta.__zhContent = null;
    }

    updateActiveNav(target);
    initPageEffects();
    runInlineScripts(doc);
    refreshLang();

    var title = doc.title || document.title;
    document.title = currentLang() === "en" && window.I18N_TEXT && window.I18N_TEXT[title] ? window.I18N_TEXT[title] : title;

    if (opts.mode === "push") {
      try { history.pushState({ stage: true, scroll: 0 }, "", target.href); } catch (e) {}
    } else if (opts.mode === "replace") {
      try { history.replaceState({ stage: true, scroll: 0 }, "", target.href); } catch (e) {}
    }
    window.scrollTo(0, opts.scroll || 0);
  }

  function softNavigate(href, opts) {
    if (navigating) return;
    opts = opts || {};
    var target;
    try { target = new URL(href, location.href); } catch (e) { return; }
    navigating = true;
    var token = ++navToken;
    var minDelay = reduceMotion ? 150 : (opts.fromHistory ? 540 : 720);

    showLoader(opts.title || pageName(target.pathname));
    Promise.all([fetchPage(target.href), wait(minDelay)]).then(function (results) {
      if (token !== navToken) return null;
      swapPage(results[0], target, opts);
      return finishLoader();
    }).then(function () {
      if (token !== navToken) return;
      hideLoader();
      navigating = false;
    }).catch(function () {
      if (token !== navToken) return;
      loaderError();
      setTimeout(function () {
        if (token === navToken) location.assign(target.href);
      }, 760);
    });
  }

  function rememberScroll() {
    try {
      var state = history.state || {};
      state.stage = true;
      state.scroll = window.scrollY || 0;
      history.replaceState(state, "", location.href);
    } catch (e) {}
  }

  function isInternalPage(url) {
    if (url.origin !== location.origin) return false;
    return /\.html$/i.test(url.pathname);
  }

  function bindNavigation() {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    try {
      history.replaceState({ stage: true, scroll: window.scrollY || 0 }, "", location.href);
    } catch (e) {}

    document.addEventListener("click", function (e) {
      if (navigating || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var el = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
      if (!el || !el.closest) return;
      var a = el.closest("a[href]");
      if (!a || a.hasAttribute("download") || (a.target && a.target !== "_self")) return;
      if (a.getAttribute("data-no-transition") != null) return;

      var url;
      try { url = new URL(a.href, location.href); } catch (err) { return; }
      if (!isInternalPage(url)) return;
      if (url.pathname === location.pathname && url.hash && !url.search) return;
      if (url.href === location.href) return;

      e.preventDefault();
      rememberScroll();
      var bubble = a.closest(".bubble");
      if (bubble) {
        bubble.classList.add("is-launching");
        bubble.setAttribute("aria-busy", "true");
      }
      softNavigate(url.href, {
        mode: "push",
        title: destForLink(a, url)
      });
    }, false);

    window.addEventListener("popstate", function (e) {
      var url;
      try { url = new URL(location.href); } catch (err) { return; }
      if (!isInternalPage(url)) return;
      var state = e.state || {};
      if (navigating) {
        navToken += 1;
        navigating = false;
      }
      softNavigate(url.href, {
        mode: "none",
        fromHistory: true,
        scroll: typeof state.scroll === "number" ? state.scroll : 0,
        title: pageName(url.pathname)
      });
    });
  }

  // 预载奔跑角色，避免首次换场读条页空一帧
  var preload = new Image();
  preload.src = "../assets/character/hero-v6/hero-running.webp";

  bindNavigation();
  initPageEffects();

  window.addEventListener("pageshow", function (e) {
    if (e.persisted) {
      navigating = false;
      hideLoader(true);
    }
  });
  window.addEventListener("pagehide", function () {
    if (loader) {
      loader.classList.remove("is-visible");
      if (hideTimer) clearTimeout(hideTimer);
      loader.setAttribute("aria-hidden", "true");
    }
  });
})();
