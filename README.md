# 🔔 Poliklinik Sıra Çağırma Ekranı

[![CI](https://github.com/Darkweeber/poliklinik-sira-ekrani/actions/workflows/ci.yml/badge.svg)](https://github.com/Darkweeber/poliklinik-sira-ekrani/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=nodedotjs&logoColor=white)
![Bağımlılık](https://img.shields.io/badge/bağımlılık-yok-brightgreen)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-green.svg)](LICENSE)

Poliklinik bekleme salonları için **sesli hasta çağrı sistemi**: hasta kiosktan numara alır, doktor/sekreter
panelden "sıradakini çağır"a basar, bekleme salonundaki TV numarayı zil sesi ve Türkçe anonsla gösterir.

**🔗 Canlı demo:** [Bekleme salonu ekranı](https://darkweeber.github.io/poliklinik-sira-ekrani/) ·
[Görevli paneli](https://darkweeber.github.io/poliklinik-sira-ekrani/gorevli.html) ·
[Numara kiosku](https://darkweeber.github.io/poliklinik-sira-ekrani/numara.html)
— üçünü aynı tarayıcıda ayrı sekmelerde açın.

![Bekleme salonu ekranı](docs/ekran.jpg)

## ✨ Özellikler

| Ekran | Ne yapar? |
|-------|-----------|
| **Bekleme salonu** (`index.html`) | Şu an çağrılan numara ve oda, son çağrılanlar, birim birim bekleyen sayısı, kayan bilgi yazısı. Yeni çağrıda yanıp söner, **zil çalar ve "A 12 numaralı hasta, Dahiliye 101 numaralı odaya" diye Türkçe anons yapar.** |
| **Görevli paneli** (`gorevli.html`) | Oda seçimi, *Sıradakini çağır* (`Enter`), *Tekrar çağır* (`R`), belirli numarayı çağırma, bekleyenler listesi. |
| **Numara kiosku** (`numara.html`) | Dokunmatik ekran için büyük birim düğmeleri; numara, önündeki kişi sayısı ve yazdırılabilir fiş. |

- Her birim kendi harfiyle numaralanır (`A-001`, `B-001`…); numaralar **her gün otomatik sıfırlanır**
- Gelmeyen hasta numarasıyla sonradan yeniden çağrılabilir; başka birimin numarası ya da henüz verilmemiş numara reddedilir
- Ardışık çağrılar sıraya alınır, anonslar üst üste binmez
- Sunucu yeniden başlasa da günün sırası kaybolmaz (`veri/durum.json`)

<p>
  <img src="docs/gorevli.png" alt="Görevli paneli" width="49%">
  <img src="docs/numara.png" alt="Numara kiosku" width="49%">
</p>

## 🚀 Kurulum (hastane ağı)

Gerekli olan tek şey [Node.js](https://nodejs.org) 18+. Ek paket kurulmaz.

```bash
git clone https://github.com/Darkweeber/poliklinik-sira-ekrani
cd poliklinik-sira-ekrani
node sunucu.js            # ya da: npm start  (port için: node sunucu.js --port 9000)
```

Sunucu açılışta ağ adreslerini yazar:

```
Poliklinik sıra sunucusu çalışıyor.
  Bekleme salonu ekranı : http://10.0.0.25:8080/
  Görevli paneli        : http://10.0.0.25:8080/gorevli.html
  Numara kiosku         : http://10.0.0.25:8080/numara.html
```

1. TV'ye bağlı bilgisayarda ekran adresini açın, `F` ile tam ekrana geçin ve **bir kez ekrana dokunarak sesi açın**.
2. Her muayene odasındaki bilgisayarda görevli panelini açıp odayı seçin (seçim hatırlanır).
3. Girişteki dokunmatik ekranda numara kioskunu açın.

Birimleri ve odaları [`ayarlar.json`](ayarlar.json) dosyasından düzenleyin:

```json
{
  "kurum": "Örnek Devlet Hastanesi",
  "bilgiMetni": "Lütfen numaranız ekranda görünene kadar bekleyiniz.",
  "birimler": [
    { "kod": "A", "ad": "Dahiliye", "odalar": ["101", "102"] },
    { "kod": "B", "ad": "Çocuk Sağlığı", "odalar": ["201"] }
  ]
}
```

> **Sunucusuz (yerel) mod:** Sayfalar `sunucu.js` olmadan, ör. GitHub Pages'te açılırsa aynı tarayıcıdaki sekmeler
> `localStorage` + `BroadcastChannel` ile senkron çalışır. Demo ve tek bilgisayarlık kurulumlar içindir;
> farklı bilgisayarlar arası kullanım için sunucuyu çalıştırın.

## 🏗️ Mimari

```
 Numara kiosku ──┐                       ┌──▶ Bekleme salonu ekranı (SSE)
                 ├─ POST /api/islem ──▶ sunucu.js ──┤
 Görevli paneli ─┘   (JSON)          (Node, http)    └──▶ Görevli panelleri (SSE)
                                          │
                                   veri/durum.json
```

- `js/sira.js` — sıra mantığının tamamı (numara verme, çağırma, gün sıfırlama, doğrulama). Saf fonksiyonlar;
  **tarayıcıda ve sunucuda aynı kod** çalışır.
- `sunucu.js` — bağımlılıksız Node.js sunucusu: REST API, Server-Sent Events ile anlık yayın, atomik dosya kaydı,
  yalnızca izinli dosyaları sunan statik dosya servisi.
- `js/baglanti.js` — sunucu varsa ağ modu, yoksa yerel mod.
- `js/ses.js` — Web Audio ile zil, Web Speech API ile Türkçe anons.

| Uç nokta | Açıklama |
|----------|----------|
| `GET /api/durum` | Ayarlar ve günün durumu |
| `POST /api/islem` | `{ "tur": "numara-al", "birim": "A" }`, `siradakini-cagir`, `tekrar-cagir`, `numara-cagir`, `gun-sifirla` |
| `GET /api/olaylar` | Server-Sent Events: her değişiklikte güncel durum |

## 🧪 Geliştirme

```bash
npm test
```

Testler sıra kurallarını (birim bazlı sıra, numara doğrulama, gün sıfırlama, 20 çağrı sınırı) ve sunucuyu
(API, hata kodları, SSE yayını, kalıcılık, `../` ve gizli dosya erişiminin engellenmesi) doğrular.

## 📄 Lisans

[MIT](LICENSE) © Berat Çağlar
