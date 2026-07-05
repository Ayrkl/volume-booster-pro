// popup.js — Volume Booster Pro kontrolcüsü

const STORAGE_KEY_ENABLED = 'enabled';
const STORAGE_KEY_GAIN    = 'gain';

// ── DOM Elementleri ──
const powerBtn     = document.getElementById('powerBtn');
const volumeSlider = document.getElementById('volumeSlider');
const boostValue   = document.getElementById('boostValue');
const sliderFill   = document.getElementById('sliderFill');
const statusDot    = document.getElementById('statusDot');
const statusText   = document.getElementById('statusText');
const mediaInfo    = document.getElementById('mediaInfo');
const boostRing    = document.getElementById('boostRing');
const waveBars     = document.getElementById('waveBars');
const warningBox   = document.getElementById('warningBox');
const presetBtns   = document.querySelectorAll('.preset-btn');
const container    = document.querySelector('.container');

// Slider thumb oluştur
const sliderWrapper = document.querySelector('.slider-wrapper');
const thumbEl = document.createElement('div');
thumbEl.className = 'slider-thumb';
sliderWrapper.appendChild(thumbEl);

// ── State ──
let isEnabled    = false;
let currentGain  = 1.0;   // 1.0 = %100
let activeTabId  = null;

// ── Yardımcı: percent ↔ gain ──
const toGain    = (pct) => pct / 100;
const toPercent = (g)   => Math.round(g * 100);

// ── Slider & Ring UI ──
function updateSliderUI(pct) {
  const frac = pct / 600;
  sliderFill.style.width = `${frac * 100}%`;

  const w = sliderWrapper.offsetWidth;
  thumbEl.style.left = `${frac * (w - 20)}px`;

  const isHigh = pct > 200;
  sliderFill.classList.toggle('high-boost', isHigh);
  thumbEl.style.boxShadow = isHigh
    ? '0 2px 8px rgba(0,0,0,0.4), 0 0 0 3px var(--accent-active)'
    : '0 2px 8px rgba(0,0,0,0.4), 0 0 0 3px var(--accent-primary)';
}

function updateRing(pct) {
  const deg = (pct / 600) * 360;
  const c2  = pct > 300 ? '#22d3ee' : '#a855f7';
  boostRing.style.background =
    `conic-gradient(#7c3aed 0deg, ${c2} ${deg}deg, var(--bg-card) ${deg}deg)`;
  boostValue.classList.toggle('high', pct > 200);
}

function updateUI(pct) {
  const p = Math.round(pct);
  boostValue.innerHTML = `${p}<span class="boost-unit">%</span>`;
  document.getElementById('currentLabel').textContent = `${p}%`;
  updateSliderUI(p);
  updateRing(p);
  warningBox.classList.toggle('visible', p > 200 && isEnabled);
  presetBtns.forEach(btn =>
    btn.classList.toggle('active', parseInt(btn.dataset.value) === p)
  );
}

function updateEnabledState(enabled) {
  isEnabled = enabled;
  container.classList.toggle('active',   enabled);
  container.classList.toggle('disabled', !enabled);
  powerBtn.classList.toggle('active', enabled);
  statusDot.classList.toggle('active', enabled);
  statusText.textContent = enabled ? 'Aktif — Ses Yükseltme Açık' : 'Devre Dışı';
  boostRing.classList.toggle('active', enabled);
  waveBars.classList.toggle('visible', enabled);
  if (!enabled) warningBox.classList.remove('visible');
}

// ── Tab iletişimi ──
async function sendToTab(gain, enabled) {
  if (!activeTabId) return;
  try {
    const res = await chrome.tabs.sendMessage(activeTabId, {
      action: 'setGain',
      gain,
      enabled,
    });
    // Medya sayısını güncelle
    if (res?.success) {
      try {
        const status = await chrome.tabs.sendMessage(activeTabId, { action: 'getStatus' });
        mediaInfo.textContent =
          status?.mediaCount > 0 ? `${status.mediaCount} medya` : '';
      } catch (_) {}
    }
  } catch (err) {
    // Content script henüz hazır değil — scripting API ile yeniden enjekte et
    try {
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: ['content.js'],
      });
      await chrome.scripting.executeScript({
        target: { tabId: activeTabId },
        files: ['injected.js'],
        world: 'MAIN',
      });
      setTimeout(async () => {
        try {
          await chrome.tabs.sendMessage(activeTabId, { action: 'setGain', gain, enabled });
        } catch (_) {}
      }, 150);
    } catch (_) {
      statusText.textContent = 'Bu sayfada çalışmıyor';
    }
  }
}

async function saveSettings() {
  await chrome.storage.local.set({
    [STORAGE_KEY_ENABLED]: isEnabled,
    [STORAGE_KEY_GAIN]:    currentGain,
  });
}

// ── Event Listeners ──

powerBtn.addEventListener('click', async () => {
  const next = !isEnabled;
  updateEnabledState(next);
  await sendToTab(currentGain, next);
  await saveSettings();
  powerBtn.style.transform = 'scale(0.9)';
  setTimeout(() => { powerBtn.style.transform = ''; }, 150);
});

volumeSlider.addEventListener('input', async () => {
  const pct = parseInt(volumeSlider.value);
  currentGain = toGain(pct);
  updateUI(pct);
  if (isEnabled) await sendToTab(currentGain, true);
});

volumeSlider.addEventListener('change', saveSettings);

presetBtns.forEach(btn => {
  btn.addEventListener('click', async () => {
    const pct = parseInt(btn.dataset.value);
    currentGain = toGain(pct);
    volumeSlider.value = pct;
    updateUI(pct);
    if (isEnabled) await sendToTab(currentGain, true);
    await saveSettings();
    btn.style.transform = 'scale(0.95)';
    setTimeout(() => { btn.style.transform = ''; }, 100);
  });
});

// ── Başlangıç ──
async function init() {
  // Aktif sekmeyi bul
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) activeTabId = tab.id;

  // Kayıtlı ayarları yükle
  const result = await chrome.storage.local.get([STORAGE_KEY_ENABLED, STORAGE_KEY_GAIN]);
  isEnabled    = result[STORAGE_KEY_ENABLED] ?? false;
  currentGain  = result[STORAGE_KEY_GAIN]    ?? 1.0;

  const pct = toPercent(currentGain);
  volumeSlider.value = pct;
  updateUI(pct);
  updateEnabledState(isEnabled);

  // Tab'ın mevcut durumunu sorgula & sync et
  if (activeTabId) {
    try {
      const status = await chrome.tabs.sendMessage(activeTabId, { action: 'getStatus' });
      if (status?.mediaCount > 0) {
        mediaInfo.textContent = `${status.mediaCount} medya`;
      }
    } catch (_) {}

    // Etkinse senkronize et
    if (isEnabled) {
      await sendToTab(currentGain, true);
    }
  }
}

document.addEventListener('DOMContentLoaded', init);
