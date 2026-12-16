(function () {
  'use strict';
  var canvas = document.getElementById('unity-canvas');
  var loading = document.getElementById('loading');
  var progress = document.getElementById('progress');
  var bar = document.getElementById('bar');
  var retry = document.getElementById('retry');
  var config = JSON.parse(document.getElementById('meadow-config').textContent);
  var loaderUrl = config.loaderUrl;
  delete config.loaderUrl;
  // Every URL resolves next to index.html; works at a domain root or in a subdirectory.
  ['dataUrl', 'frameworkUrl', 'codeUrl', 'streamingAssetsUrl'].forEach(function (key) {
    config[key] = new URL(config[key], document.baseURI).href;
  });
  // Quality preset (2026-10-27): 0 流畅 / 1 均衡 / 2 精致. Phones default to 流畅. The canvas pixel
  // ratio is the biggest single cost on a 3x phone screen, so it is capped before Unity starts.
  var mobile = /Android|iPhone|iPad|iPod|HarmonyOS|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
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
  config.devicePixelRatio = window.meadowPixelRatio(level);
  window.addEventListener('resize', function () {
    var module = window.meadowUnity && window.meadowUnity.Module;
    if (module && module.meadowQuality) {
      var quality = module.meadowQuality;
      module.devicePixelRatio = quality.pixelRatio = window.meadowPixelRatio(quality.level);
    }
  }, true);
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
  function failed(error) {
    console.error(error);
    progress.textContent = '暂时没能进入草原，请重新加载。';
    bar.hidden = true;
    retry.hidden = false;
  }
  var loader = document.createElement('script');
  loader.src = new URL(loaderUrl, document.baseURI).href;
  loader.onerror = failed;
  loader.onload = function () {
    var percent = -1;
    createUnityInstance(canvas, config, function (value) {
      var next = Math.round(value * 100);
      if (next === percent) return;
      percent = next;
      bar.value = value;
      progress.textContent = '准备出发  ' + percent + '%';
    }).then(function (instance) {
      window.meadowUnity = instance;
      loading.remove();
    }).catch(failed);
  };
  document.body.appendChild(loader);
}());
