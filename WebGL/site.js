(function () {
  'use strict';
  // The shared SDK owns visit, consent persistence, delivery and session state.
  // Nothing is buffered here. Never replay events when a player opts back in.
  function protectedBrowser() {
    return navigator.globalPrivacyControl === true ||
      [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(function (v) {
        return String(v) === '1' || v === 'yes';
      });
  }
  window.meadowPreference = function (change) {
    try {
      if (protectedBrowser() || (window.YoYoOps && window.YoYoOps.restricted)) return 2;
      var ops = window.YoYoOps;
      if (!ops || typeof ops.enabled !== 'boolean' || typeof ops.setEnabled !== 'function') return -1;
      if (change === 0 || change === 1) ops.setEnabled(change === 1);
      return ops.enabled ? 1 : 0;
    } catch (ignored) { return -1; }
  };
  window.meadowTrack = function (name, stage) {
    try {
      if (protectedBrowser() || !window.YoYoOps || window.YoYoOps.enabled !== true) return;
      if (name === 'ready' || (name === 'load_error' && !stage)) {
        window.YoYoOps.track(name);
      } else if (Number.isInteger(stage) && stage > 0 && stage <= 999 &&
                 ['start','win','fail','retry','quit','sheep','load_error'].indexOf(name) !== -1) {
        window.YoYoOps.track(name, {stage: stage});
      }
    } catch (ignored) {}
  };
  var english = window.meadowLanguage === 'en';
  var canvas = document.getElementById('unity-canvas');
  var game = document.getElementById('game');
  var safe = document.getElementById('safe-area');
  var loading = document.getElementById('loading');
  var cover = document.getElementById('cover');
  var title = document.getElementById('title');
  var progress = document.getElementById('progress');
  var percent = document.getElementById('percent');
  var bar = document.getElementById('bar');
  var retry = document.getElementById('retry');
  var config = JSON.parse(document.getElementById('meadow-config').textContent);
  // The Unity file names are stable across releases. Never mix an old player
  // with this page's language bridge after a cached visit.
  var version = '?v=20261221-096';
  var loaderUrl = config.loaderUrl + version;
  delete config.loaderUrl;
  // Every URL resolves next to index.html; works at a domain root or in a subdirectory.
  ['dataUrl', 'frameworkUrl', 'codeUrl', 'streamingAssetsUrl'].forEach(function (key) {
    config[key] = new URL(config[key], document.baseURI).href + (key === 'streamingAssetsUrl' ? '' : version);
  });
  // Quality preset (2026-10-27): 0 流畅 / 1 均衡 / 2 精致. Phones default to 流畅. The canvas pixel
  // ratio is the biggest single cost on a 3x phone screen, so it is capped before Unity starts.
  var mobile = /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  if (mobile) document.documentElement.classList.add('mobile');
  window.meadowQualityDefault = mobile ? 0 : 2;
  var level = window.meadowQualityDefault;
  try {
    var saved = window.localStorage.getItem('meadow.quality');
    if (saved !== null && /^[0-2]$/.test(saved)) level = parseInt(saved, 10);
  } catch (e) {}
  // Use the same function on boot, preset changes and resize. Keep the native
  // option available, but prevent tablet-sized canvases from taxing Smooth.
  window.meadowPixelRatio = function (preset) {
    var ratio = Math.min(window.devicePixelRatio || 1, [1.375, 2, 4][preset]);
    if (mobile && preset !== 2) {
      var pixels = canvas.clientWidth * canvas.clientHeight;
      var budget = preset === 0 ? 720000 : 1450000;
      if (pixels > 0) ratio = Math.min(ratio, Math.sqrt(budget / pixels));
    }
    return ratio;
  };
  // A browser can change its visible height as toolbars retract. Let Unity
  // match its drawing buffer to the actual canvas and send only controls'
  // safe bounds, in CSS coordinates, through the existing host bridge.
  var viewport = window.visualViewport;
  var sendMetrics, previousMetrics, queued = false;
  var root = document.documentElement;
  var iphone = /iPhone|iPod/i.test(navigator.userAgent);
  function homePortraitHeight(measured) {
    // Never assume a Safari tab, embedded browser or zoomed view owns the whole display.
    if (!iphone || !(navigator.standalone === true ||
        (window.matchMedia && window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches)) ||
        (viewport && viewport.scale && Math.abs(viewport.scale - 1) > .01)) return 0;
    var width = window.innerWidth || root.clientWidth;
    if (!(measured > width) || window.innerHeight <= width) return 0;
    var device = window.screen;
    // The layout, visual and dynamic viewports can all omit one status bar.
    // Accept only a full-width portrait screen and a small discrepancy.
    if (device && Math.abs(device.width - width) <= 1 && device.height > measured &&
        device.height - measured <= Math.min(100, device.height * .12)) {
      return Math.ceil(device.height);
    }
    return measured;
  }
  function fitPhone() {
    // iOS can report a shorter visualViewport while the bottom toolbar
    // animates. Keep the canvas at least as tall as the layout viewport.
    // The visible bounds constrain only the controls inside the canvas.
    var visual = viewport && viewport.scale === 1 && viewport.height > 0;
    var top = visual ? Math.max(0, viewport.offsetTop || 0) : 0;
    var bottom = visual ? top + viewport.height : window.innerHeight;
    var height = Math.ceil(Math.max(document.documentElement.clientHeight || 0,
      window.innerHeight || 0, bottom || 0));
    if (iphone) {
      var homeHeight = homePortraitHeight(height);
      root.classList.toggle('home-portrait', homeHeight > 0);
      root.style.setProperty('--home-height', homeHeight ? homeHeight + 'px' : '');
      height = Math.max(height, homeHeight);
    }
    if (height > 0) game.style.minHeight = height + 'px';
    game.style.setProperty('--visible-top', top + 'px');
    game.style.setProperty('--visible-bottom', bottom > 0 ? bottom + 'px' : '100%');
  }
  // Keep the logo clear of the brim at tablet and wide aspect ratios.
  // Use the same crop anchor and safe bounds as MeadowLoading.Resize.
  function fitTitle(screen, area, unit, wide) {
    var x = area.left - screen.left + 24 * unit;
    var y = area.top - screen.top + 12 * unit + Math.min(44 * unit, Math.max(16 * unit, .04 * area.height));
    var visible = Math.min(1, 2 * screen.height / (3 * screen.width));
    var h = Math.min(170 * unit, area.height * .20);
    var focus = .47;
    if (!wide) {
      var brim = screen.height * (.47 - .16 / visible);
      h = Math.min(h, Math.max(48 * unit, brim - y - 12 * unit));
      if (visible < 1 && y + 48 * unit > brim) {
        focus = Math.max(0, Math.min(.47, (.31 - visible * (y + 60 * unit) / screen.height) / (1 - visible)));
      }
    }
    cover.style.objectPosition = '60% ' + (focus * 100) + '%';
    title.style.maxHeight = h + 'px';
    title.style.maxWidth = wide ? Math.max(132 * unit, screen.width * .36 - x) + 'px' : '';
  }
  function refresh() {
    if (mobile) fitPhone();
    var screen = canvas.getBoundingClientRect();
    var area = safe.getBoundingClientRect();
    if (!screen.width || !screen.height) return;
    var unit = Math.min(screen.width / 390, screen.height / 660);
    var wide = screen.width > screen.height;
    game.style.setProperty('--u', unit + 'px');
    game.classList.toggle('landscape', wide);
    if (loading.isConnected) fitTitle(screen, area, unit, wide);
    var module = window.meadowUnity && window.meadowUnity.Module;
    if (module && module.meadowQuality) {
      var quality = module.meadowQuality;
      module.devicePixelRatio = quality.pixelRatio = window.meadowPixelRatio(quality.level);
    } else {
      config.devicePixelRatio = window.meadowPixelRatio(level);
    }
    if (!sendMetrics || !area.width || !area.height) return;
    var metrics = JSON.stringify({
      width: screen.width, height: screen.height,
      left: area.left - screen.left, top: area.top - screen.top,
      right: area.right - screen.left, bottom: area.bottom - screen.top
    });
    if (metrics !== previousMetrics) {
      previousMetrics = metrics;
      sendMetrics(metrics);
    }
  }
  function requestRefresh() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; refresh(); });
  }
  refresh();
  window.addEventListener('resize', requestRefresh);
  // On iOS the first pageshow or rotation can precede the final viewport size.
  var settleTimer;
  function restoreViewport() {
    requestRefresh();
    if (!iphone) return;
    if (settleTimer) window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(requestRefresh, 1000);
  }
  window.addEventListener('orientationchange', restoreViewport);
  window.addEventListener('pageshow', restoreViewport);
  if (iphone && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) restoreViewport();
    });
  }
  if (viewport) {
    viewport.addEventListener('resize', requestRefresh);
    viewport.addEventListener('scroll', requestRefresh);
  }
  if (window.ResizeObserver) {
    var sizes = new ResizeObserver(requestRefresh);
    sizes.observe(game);
    sizes.observe(safe);
  }

  // Boot starts at 25%. Keep the HTML artwork up until Unity's first frame,
  // even if its loader promise resolves before MeadowPlatform.Start.
  function reveal() {
    if (window.meadowUnity && sendMetrics) requestAnimationFrame(function () { loading.remove(); });
  }
  window.meadowObserveViewport = function (listener) {
    sendMetrics = listener;
    previousMetrics = null;
    refresh();
    reveal();
    return function () { if (sendMetrics === listener) sendMetrics = null; };
  };
  // Measure the display refresh rate so the game can render on every Nth frame (60 on 120 Hz).
  (function () {
    var stamps = [];
    function tick(t) {
      stamps.push(t);
      if (stamps.length < 40) { requestAnimationFrame(tick); return; }
      var gaps = [];
      for (var i = 1; i < stamps.length; i++) gaps.push(stamps[i] - stamps[i - 1]);
      gaps.sort(function (a, b) { return a - b; });
      var mid = gaps[gaps.length >> 1];
      window.meadowRafHz = mid > 0 ? Math.round(1000 / mid) : 60;
      if (window.meadowUpdatePacing) window.meadowUpdatePacing();
    }
    requestAnimationFrame(tick);
  }());
  retry.addEventListener('click', function () { window.location.reload(); });
  var loaderFailed = false;
  function failed(error) {
    if (loaderFailed) return;
    loaderFailed = true;
    window.meadowTrack('load_error', 0);
    console.error(error);
    progress.textContent = english ? 'Load failed. Try again.' : '暂时没能进入草原，请重新加载。';
    loading.classList.add('error');
    retry.hidden = false;
  }
  var loader = document.createElement('script');
  loader.src = new URL(loaderUrl, document.baseURI).href;
  loader.onerror = failed;
  function launch() {
    var latest = -1;
    createUnityInstance(canvas, config, function (value) {
      var next = Math.min(25, Math.round(value * 25));
      if (!(next > latest)) return;
      latest = next;
      bar.style.setProperty('--progress', next + '%');
      bar.setAttribute('aria-valuenow', next);
      progress.textContent = english ? 'Gathering sheep…' : '正在牵回小羊…';
      percent.textContent = next + '%';
    }).then(function (instance) {
      window.meadowUnity = instance;
      reveal();
      if (!sendMetrics) setTimeout(function () { loading.remove(); }, 3000);
    }).catch(failed);
  }
  loader.onload = function () {
    try { launch(); } catch (error) { failed(error); }
  };
  document.body.appendChild(loader);
}());
