/**
 * injected.js — MAIN world'da çalışır (document_start, all_frames)
 *
 * İki katmanlı yaklaşım:
 *  A) AudioContext patch  → Web Audio API kullanan siteler (YouTube, Spotify…)
 *  B) createMediaElementSource → Düz HTML5 video/audio kullanan siteler
 *
 * Streaming siteleri video elementini GEÇ yüklediği için retry mekanizması eklendi.
 * all_frames=true sayesinde iframe içindeki oynatıcılarda da çalışır.
 */
(function () {
  'use strict';

  /* ── Orijinal constructor'ları sakla ── */
  const NativeAudioContext =
    window.AudioContext || window.webkitAudioContext;

  let gainValue = 1.0;
  let isEnabled = false;

  /** { gainNode, ctx } listesi — tüm AudioContext örnekleri */
  const gainNodes = [];

  /** Bağlanmış media elementleri */
  const connectedElements = new WeakSet();

  /* ─────────────────────────────────────────────────────────────
     A) Düz <audio>/<video> elementleri için ortak AudioContext
     ───────────────────────────────────────────────────────────── */
  let mediaCtx  = null;
  let mediaGain = null;

  function getMediaCtx() {
    if (mediaCtx && mediaCtx.state !== 'closed') return { ctx: mediaCtx, gain: mediaGain };
    if (!NativeAudioContext) return null;
    mediaCtx  = new NativeAudioContext();
    mediaGain = mediaCtx.createGain();
    mediaGain.gain.value = isEnabled ? gainValue : 1.0;
    mediaGain.connect(mediaCtx.destination);
    gainNodes.push({ gainNode: mediaGain, ctx: mediaCtx });
    return { ctx: mediaCtx, gain: mediaGain };
  }

  /**
   * Bir media elementinin bağlanmaya hazır olup olmadığını kontrol et.
   * Kaynak yoksa ya da hata durumundaysa beklemeye devam et.
   */
  function isElementReady(el) {
    // readyState: 0=HAVE_NOTHING, ≥1=has metadata
    if (el.readyState === 0 && !el.src && el.children.length === 0) return false;
    // NetworkState: 3=NETWORK_NO_SOURCE
    if (el.networkState === 3) return false;
    return true;
  }

  function connectMediaElement(el) {
    if (connectedElements.has(el)) return;
    if (!isElementReady(el)) return;

    const pair = getMediaCtx();
    if (!pair) return;
    const { ctx, gain } = pair;

    try {
      const src = ctx.createMediaElementSource(el);
      src.connect(gain);
      connectedElements.add(el);
      // AudioContext kullanıcı etkileşimiyle devam etmeli
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (err) {
      /*
       * InvalidStateError → element zaten başka bir context'e bağlı
       *   (pek çok streaming sitesinde karşılaşılır; WebAudio patch'i devreye girer)
       * NotSupportedError → cross-origin / CORS kısıtlaması
       */
    }
  }

  function connectAllMedia() {
    document.querySelectorAll('audio, video').forEach(connectMediaElement);
  }

  /* ─────────────────────────────────────────────────────────────
     B) AudioContext patch — Web Audio API (YouTube, Spotify vb.)
        Sayfa scriptleri çalışmadan ÖNCE constructor'ı sarıyoruz.
     ───────────────────────────────────────────────────────────── */
  function patchAudioContextClass(name) {
    const Native = window[name];
    if (!Native) return;

    window[name] = function VolumeBoosterCtx(...args) {
      const ctx = new Native(...args);

      // destination'ı OVERRIDE'dan önce yakala
      const realDest = ctx.destination;

      const gain = ctx.createGain();
      gain.gain.value = isEnabled ? gainValue : 1.0;
      gain.connect(realDest);

      Object.defineProperty(ctx, 'destination', {
        get: () => gain,
        configurable: true,
        enumerable: true,
      });

      gainNodes.push({ gainNode: gain, ctx });
      return ctx;
    };

    window[name].prototype = Native.prototype;
    Object.defineProperty(window[name], 'name', { value: name });
  }

  patchAudioContextClass('AudioContext');
  patchAudioContextClass('webkitAudioContext');

  /* ─────────────────────────────────────────────────────────────
     Tüm gain node'larına değer uygula
     ───────────────────────────────────────────────────────────── */
  function applyGain() {
    const target = isEnabled ? gainValue : 1.0;
    gainNodes.forEach(({ gainNode, ctx }) => {
      try {
        if (ctx.state === 'closed') return;
        gainNode.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      } catch (_) {}
    });
  }

  /* ─────────────────────────────────────────────────────────────
     Retry mekanizması
     Streaming siteleri videoyu geç yüklediğinden ilk çağrıda
     element hazır olmayabilir. 30 saniye boyunca her saniye dene.
     ───────────────────────────────────────────────────────────── */
  let retryTimer = null;

  function startRetry() {
    stopRetry();
    let attempts = 0;
    retryTimer = setInterval(() => {
      connectAllMedia();
      attempts++;
      if (attempts >= 30) stopRetry(); // 30 saniye yeterli
    }, 1000);
  }

  function stopRetry() {
    if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
  }

  /* ─────────────────────────────────────────────────────────────
     Media olaylarını dinle — play, playing, loadeddata, canplay
     ───────────────────────────────────────────────────────────── */
  ['play', 'playing', 'loadeddata', 'canplay', 'canplaythrough'].forEach(eventName => {
    document.addEventListener(eventName, (e) => {
      if (!isEnabled) return;
      const tag = e.target.tagName;
      if (tag === 'AUDIO' || tag === 'VIDEO') {
        connectMediaElement(e.target);
        // AudioContext askıda kalmış olabilir — devam ettir
        if (mediaCtx && mediaCtx.state === 'suspended') {
          mediaCtx.resume().catch(() => {});
        }
      }
    }, true);
  });

  /* ─────────────────────────────────────────────────────────────
     MutationObserver — dinamik eklenen elementler
     ───────────────────────────────────────────────────────────── */
  const observer = new MutationObserver(() => {
    if (isEnabled) connectAllMedia();
  });

  function startObserver() {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.body) startObserver();
  else document.addEventListener('DOMContentLoaded', startObserver);

  /* ─────────────────────────────────────────────────────────────
     content.js (isolated world) ↔ injected.js (MAIN) köprüsü
     ───────────────────────────────────────────────────────────── */
  window.addEventListener('__vb_cmd', (e) => {
    const { type, gain, enabled } = e.detail || {};

    switch (type) {
      case 'setGain':
        gainValue = typeof gain === 'number' ? gain : gainValue;
        isEnabled  = !!enabled;
        applyGain();
        if (isEnabled) {
          connectAllMedia();
          startRetry(); // geç yüklenen elementler için
        } else {
          stopRetry();
        }
        break;

      case 'getStatus':
        window.dispatchEvent(new CustomEvent('__vb_status', {
          detail: {
            gain: gainValue,
            isEnabled,
            mediaCount: document.querySelectorAll('audio, video').length,
            gainNodeCount: gainNodes.length,
          },
        }));
        break;
    }
  });

  /* Hata ayıklama */
  window.__vb = {
    info: () => ({ gainValue, isEnabled, gainNodeCount: gainNodes.length,
                   mediaCount: document.querySelectorAll('audio, video').length }),
  };
})();
