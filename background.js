// Background Service Worker
// Tab yönetimi ve ayar kalıcılığı

chrome.runtime.onInstalled.addListener(() => {
  // Varsayılan ayarları kaydet
  chrome.storage.local.set({
    enabled: false,
    gain: 1.0
  });
});

// Tab değiştiğinde durumu güncelle
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const result = await chrome.storage.local.get(['enabled', 'gain']);
    
    if (result.enabled) {
      await chrome.scripting.executeScript({
        target: { tabId: activeInfo.tabId },
        func: (gain) => {
          // Content script'e mesaj gönder
          window.postMessage({ 
            type: 'VOLUME_BOOSTER_SYNC', 
            gain: gain, 
            enabled: true 
          }, '*');
        },
        args: [result.gain]
      });
    }
  } catch (err) {
    // Bazı sayfalar script enjeksiyonuna izin vermez
    console.debug('[VolumeBooster BG] Tab sync error:', err.message);
  }
});

// Popup'tan gelen mesajları işle
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'applyToTab') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0]) {
        try {
          await chrome.tabs.sendMessage(tabs[0].id, {
            action: 'setGain',
            gain: message.gain,
            enabled: message.enabled
          });
          sendResponse({ success: true });
        } catch (err) {
          sendResponse({ success: false, error: err.message });
        }
      }
    });
    return true;
  }
});
