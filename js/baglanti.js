/*
 * Bağlantı katmanı
 *  - Sunucu modu: sunucu.js çalışıyorsa REST + Server-Sent Events ile tüm ağdaki ekranlar senkron.
 *  - Yerel mod:   sunucu yoksa (ör. GitHub Pages demosu) aynı tarayıcıdaki sekmeler
 *                 localStorage + BroadcastChannel ile senkron çalışır.
 */
(function (S) {
  'use strict';

  var ANAHTAR = 'poliklinik-sira:durum:v1';
  var KANAL = 'poliklinik-sira';

  function zamanAsimi(ms, vaat) {
    return Promise.race([vaat, new Promise(function (_, reddet) {
      setTimeout(function () { reddet(new Error('Zaman aşımı')); }, ms);
    })]);
  }

  async function sunucuyaBaglan(dinleyici) {
    var yanit = await zamanAsimi(1500, fetch('api/durum', { cache: 'no-store' }));
    if (!yanit.ok || !/json/.test(yanit.headers.get('content-type') || '')) throw new Error('Sunucu yok');
    var ilk = await yanit.json();
    var ayarlar = S.ayarlariDogrula(ilk.ayarlar);
    dinleyici(ilk.durum);

    var durumDinleyicisi = function () {};
    var kaynak = new EventSource('api/olaylar');
    kaynak.addEventListener('durum', function (e) { dinleyici(JSON.parse(e.data)); });
    kaynak.onopen = function () { durumDinleyicisi(true); };
    kaynak.onerror = function () { durumDinleyicisi(false); };

    return {
      mod: 'sunucu',
      ayarlar: ayarlar,
      baglantiDurumu: function (fn) { durumDinleyicisi = fn; },
      islem: async function (islem) {
        var y = await fetch('api/islem', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(islem)
        });
        var veri = await y.json();
        if (!y.ok) throw new Error(veri.hata || 'İşlem yapılamadı.');
        dinleyici(veri.durum);
        return veri.sonuc;
      }
    };
  }

  async function yerelBaglan(dinleyici) {
    var ayarlar;
    try {
      var y = await fetch('ayarlar.json', { cache: 'no-store' });
      ayarlar = S.ayarlariDogrula(await y.json());
    } catch (e) {
      ayarlar = S.ayarlariDogrula(S.VARSAYILAN_AYARLAR);
    }

    function oku() {
      try {
        return S.gunuKontrolEt(JSON.parse(localStorage.getItem(ANAHTAR)), new Date());
      } catch (e) {
        return S.yeniDurum(new Date());
      }
    }

    var kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(KANAL) : null;
    if (kanal) kanal.onmessage = function () { dinleyici(oku()); };
    window.addEventListener('storage', function (e) { if (e.key === ANAHTAR) dinleyici(oku()); });
    dinleyici(oku());

    return {
      mod: 'yerel',
      ayarlar: ayarlar,
      baglantiDurumu: function () {},
      islem: async function (islem) {
        var r = S.uygula(oku(), islem, ayarlar, new Date());
        localStorage.setItem(ANAHTAR, JSON.stringify(r.durum));
        if (kanal) kanal.postMessage('degisti');
        dinleyici(r.durum);
        return r.sonuc;
      }
    };
  }

  window.SiraBaglanti = {
    baglan: async function (dinleyici) {
      try {
        return await sunucuyaBaglan(dinleyici);
      } catch (e) {
        return yerelBaglan(dinleyici);
      }
    }
  };
})(window.SiraCekirdek);
