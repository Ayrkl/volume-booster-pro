/**
 * content.js — ISOLATED world köprüsü (all_frames)
 *
 * popup.js → chrome.runtime message → content.js → CustomEvent → injected.js
 *
 * all_frames=true olduğu için iframe'lerdeki content.js örnekleri de
 * storage.onChanged üzerinden gain değişimini algılar.
 */
'use strict';

let pendingStatusCb = null;

/* ── injected.js'e komut gönder ── */
function sendCmd(type, detail = {}) {
  window.dispatchEvent(
    new CustomEvent('__vb_cmd', { detail: { type, ...detail } })
  );
}

/* ── injected.js'ten durum al ── */
function getStatus() {
  return new Promise((resolve) => {
    pendingStatusCb = resolve;
    sendCmd('getStatus');
    setTimeout(() => {
      if (pendingStatusCb) { pendingStatusCb(null); pendingStatusCb = null; }
    }, 600);
  });
}

window.addEventListener('__vb_status', (e) => {
  if (pendingStatusCb) {
    pendingStatusCb(e.detail);
    pendingStatusCb = null;
  }
});

/* ── popup → chrome.runtime ── */
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  switch (msg.action) {
    case 'setGain':
      sendCmd('setGain', { gain: msg.gain, enabled: msg.enabled });
      sendResponse({ success: true });
      break;

    case 'getStatus':
      getStatus().then((s) =>
        sendResponse(s ?? { isEnabled: false, gain: 1.0, mediaCount: 0 })
      );
      return true;

    default:
      sendResponse({ success: false });
  }
  return true;
});

/* ── Storage değişimini dinle (iframe'ler dahil tüm frame'ler güncellenir) ── */
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  const enabled = changes.enabled?.newValue;
  const gain    = changes.gain?.newValue;
  // Sadece anlamlı değişikliklerde gönder
  if (enabled !== undefined || gain !== undefined) {
    chrome.storage.local.get(['enabled', 'gain'], (res) => {
      if (res.enabled) {
        sendCmd('setGain', { gain: res.gain ?? 1.0, enabled: true });
      } else {
        sendCmd('setGain', { gain: 1.0, enabled: false });
      }
    });
  }
});

/* ── Sayfa ilk yüklendiğinde kayıtlı ayarı uygula ── */
chrome.storage.local.get(['enabled', 'gain'], (res) => {
  if (res.enabled && typeof res.gain === 'number') {
    // Küçük gecikme: injected.js DOM'u hazırlayana kadar bekle
    setTimeout(() => {
      sendCmd('setGain', { gain: res.gain, enabled: true });
    }, 100);
  }
});
