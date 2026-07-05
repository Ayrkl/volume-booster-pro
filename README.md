# 🔊 Volume Booster Pro — Chrome Extension

> Tarayıcı ses seviyenizi %600'e kadar artırın. YouTube, Puhu TV, Blu-TV ve daha fazlası.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue?logo=googlechrome)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-green)
![License](https://img.shields.io/badge/License-MIT-yellow)

---

## ✨ Özellikler

- 🎚️ **%0 – %600** arası gerçek ses yükseltme (Web Audio API)
- 🎯 YouTube, Spotify, Puhu TV, Blu-TV ve tüm streaming siteleri
- ⚡ Hızlı preset butonları (100%, 200%, 300%, 400%, 600%)
- 🌊 Canlı ses dalgası animasyonu
- 💾 Ayarlar otomatik kaydedilir
- 🖼️ iframe içindeki video oynatıcılarda da çalışır
- 🔄 Geç yüklenen video elementleri için retry mekanizması

---

## 🛠️ Kurulum

1. Bu repoyu indirin veya klonlayın:
   ```bash
   git clone https://github.com/Ayrkl/volume-booster-pro.git
   ```

2. Chrome'u açın → adres çubuğuna yazın:
   ```
   chrome://extensions
   ```

3. Sağ üstte **"Geliştirici modu"**nu açın

4. **"Paketlenmemiş uzantı yükle"** butonuna tıklayın

5. İndirdiğiniz klasörü seçin → **Bitti!**

---

## 🏗️ Teknik Mimari

| Dosya | Dünya | Görev |
|-------|-------|-------|
| `injected.js` | `MAIN` | AudioContext patch, media element bağlama |
| `content.js` | `ISOLATED` | popup ↔ injected.js köprüsü |
| `popup.html/css/js` | Extension | Kullanıcı arayüzü |
| `background.js` | Service Worker | Tab yönetimi |

### Nasıl Çalışır?

```
Kullanıcı slider'ı oynatır
    → popup.js chrome.tabs.sendMessage()
        → content.js (isolated world) CustomEvent dispatch
            → injected.js (MAIN world) AudioContext GainNode güncellenir
                → Ses yükseltilir 🔊
```

**AudioContext Patch:** `injected.js`, `document_start`'ta ve MAIN world'de çalıştığı için sayfa scriptleri AudioContext oluşturmadan önce constructor'ı sarar. Bu sayede YouTube ve diğer Web Audio API kullanan siteler de etkilenir.

**Media Element Fallback:** Web Audio API kullanmayan siteler için `createMediaElementSource()` ile video/audio elementleri doğrudan bağlanır.

---

## 📁 Dosya Yapısı

```
volume-booster-pro/
├── manifest.json      # Chrome Extension Manifest V3
├── injected.js        # MAIN world — AudioContext patch
├── content.js         # ISOLATED world — mesaj köprüsü  
├── background.js      # Service Worker
├── popup.html         # Popup arayüzü
├── popup.css          # Premium dark UI stilleri
├── popup.js           # Popup kontrol mantığı
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```

---

## ⚠️ Notlar

- **Widevine DRM** kullanan siteler (Netflix, Amazon Prime) ses işlemeyi kısıtlayabilir
- Çok yüksek ses seviyeleri (>200%) işitme hasarına yol açabilir — dikkatli kullanın
- Extension'ın çalışması için sayfanın **yenilenmesi** gerekebilir

---

## 📄 Lisans

MIT License — Dilediğiniz gibi kullanın ve katkıda bulunun.
