/*
 * Poliklinik Sıra Çağırma — çekirdek durum mantığı
 * Hem tarayıcıda (window.SiraCekirdek) hem Node.js sunucusunda (require) aynı kod çalışır.
 * Tüm işlemler saf fonksiyondur: (durum, işlem) -> yeni durum. Bu sayede birim testleriyle doğrulanır.
 */
(function (kok, fabrika) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = fabrika();
  else kok.SiraCekirdek = fabrika();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SURUM = 1;
  var SON_CAGRI_SAYISI = 20;

  var VARSAYILAN_AYARLAR = {
    kurum: 'Örnek Devlet Hastanesi',
    bilgiMetni: 'Lütfen numaranız ekranda görünene kadar bekleme salonunda bekleyiniz.',
    birimler: [
      { kod: 'A', ad: 'Dahiliye', odalar: ['101', '102'] },
      { kod: 'B', ad: 'Çocuk Sağlığı', odalar: ['201'] }
    ]
  };

  function SiraHatasi(mesaj) {
    var hata = new Error(mesaj);
    hata.name = 'SiraHatasi';
    return hata;
  }

  function ikiHane(n) { return (n < 10 ? '0' : '') + n; }

  function gunAnahtari(tarih) {
    return tarih.getFullYear() + '-' + ikiHane(tarih.getMonth() + 1) + '-' + ikiHane(tarih.getDate());
  }

  /* ---------- Ayarlar ---------- */

  function ayarlariDogrula(girdi) {
    if (!girdi || typeof girdi !== 'object') throw SiraHatasi('Ayarlar bir JSON nesnesi olmalı.');
    var birimler = Array.isArray(girdi.birimler) ? girdi.birimler : [];
    if (!birimler.length) throw SiraHatasi('En az bir birim tanımlanmalı.');
    var kodlar = {};
    var odalar = {};
    var temiz = birimler.map(function (b, i) {
      var kod = String(b && b.kod || '').trim().toUpperCase();
      var ad = String(b && b.ad || '').trim();
      if (!/^[A-Z]$/.test(kod)) throw SiraHatasi((i + 1) + '. birimin kodu tek harf (A-Z) olmalı.');
      if (!ad) throw SiraHatasi(kod + ' biriminin adı boş.');
      if (kodlar[kod]) throw SiraHatasi(kod + ' kodu birden fazla birimde kullanılmış.');
      kodlar[kod] = true;
      var odaListesi = (Array.isArray(b.odalar) ? b.odalar : []).map(function (o) { return String(o).trim(); }).filter(Boolean);
      if (!odaListesi.length) throw SiraHatasi(ad + ' için en az bir oda tanımlanmalı.');
      odaListesi.forEach(function (o) {
        if (odalar[o]) throw SiraHatasi(o + ' numaralı oda birden fazla birimde tanımlı.');
        odalar[o] = kod;
      });
      return { kod: kod, ad: ad, odalar: odaListesi };
    });
    return {
      kurum: String(girdi.kurum || VARSAYILAN_AYARLAR.kurum).trim(),
      bilgiMetni: String(girdi.bilgiMetni || '').trim(),
      birimler: temiz
    };
  }

  function birimBul(ayarlar, kod) {
    for (var i = 0; i < ayarlar.birimler.length; i++) {
      if (ayarlar.birimler[i].kod === kod) return ayarlar.birimler[i];
    }
    return null;
  }

  function odaninBirimi(ayarlar, oda) {
    for (var i = 0; i < ayarlar.birimler.length; i++) {
      if (ayarlar.birimler[i].odalar.indexOf(String(oda)) >= 0) return ayarlar.birimler[i];
    }
    return null;
  }

  /* ---------- Durum ---------- */

  function yeniDurum(simdi) {
    return { surum: SURUM, tarih: gunAnahtari(simdi || new Date()), sayaclar: {}, bekleyenler: [], cagrilar: [], sonKimlik: 0 };
  }

  /** Gün değiştiyse sıra numaraları sıfırlanır (her sabah A-001'den başlar). */
  function gunuKontrolEt(durum, simdi) {
    var bugun = gunAnahtari(simdi || new Date());
    if (!durum || durum.surum !== SURUM || durum.tarih !== bugun) return yeniDurum(simdi);
    return durum;
  }

  function numaraBicimle(kod, sayi) {
    return kod + '-' + (sayi < 10 ? '00' : sayi < 100 ? '0' : '') + sayi;
  }

  function numaraCoz(no) {
    var e = /^([A-Za-z])\s*-?\s*0*(\d{1,4})$/.exec(String(no || '').trim());
    if (!e || Number(e[2]) < 1) return null;
    return { kod: e[1].toUpperCase(), sayi: Number(e[2]) };
  }

  function kopya(durum) {
    return JSON.parse(JSON.stringify(durum));
  }

  function cagriEkle(d, no, birim, oda, simdi) {
    d.sonKimlik += 1;
    var cagri = { kimlik: d.sonKimlik, no: no, birim: birim, oda: String(oda), zaman: simdi.toISOString() };
    d.cagrilar.unshift(cagri);
    if (d.cagrilar.length > SON_CAGRI_SAYISI) d.cagrilar.length = SON_CAGRI_SAYISI;
    return cagri;
  }

  /**
   * Bir işlemi uygular ve { durum, sonuc } döndürür. Geçersiz işlemde SiraHatasi fırlatır.
   * İşlem türleri: numara-al, siradakini-cagir, tekrar-cagir, numara-cagir, gun-sifirla
   */
  function uygula(durum, islem, ayarlar, simdi) {
    simdi = simdi || new Date();
    var d = kopya(gunuKontrolEt(durum, simdi));
    var tur = islem && islem.tur;
    var birim;
    var oda;

    switch (tur) {
      case 'numara-al': {
        birim = birimBul(ayarlar, String(islem.birim || '').toUpperCase());
        if (!birim) throw SiraHatasi('Bilinmeyen birim: ' + islem.birim);
        var sayi = (d.sayaclar[birim.kod] || 0) + 1;
        if (sayi > 999) throw SiraHatasi(birim.ad + ' için bugünkü numara sınırına (999) ulaşıldı.');
        d.sayaclar[birim.kod] = sayi;
        var bilet = { no: numaraBicimle(birim.kod, sayi), birim: birim.kod, alinma: simdi.toISOString() };
        var onunde = d.bekleyenler.filter(function (b) { return b.birim === birim.kod; }).length;
        d.bekleyenler.push(bilet);
        return { durum: d, sonuc: { no: bilet.no, birim: birim.kod, birimAdi: birim.ad, onundeki: onunde } };
      }

      case 'siradakini-cagir': {
        oda = String(islem.oda || '');
        birim = odaninBirimi(ayarlar, oda);
        if (!birim) throw SiraHatasi('Bilinmeyen oda: ' + oda);
        var sira = -1;
        for (var i = 0; i < d.bekleyenler.length; i++) {
          if (d.bekleyenler[i].birim === birim.kod) { sira = i; break; }
        }
        if (sira < 0) throw SiraHatasi(birim.ad + ' için bekleyen hasta yok.');
        var siradaki = d.bekleyenler.splice(sira, 1)[0];
        return { durum: d, sonuc: cagriEkle(d, siradaki.no, birim.kod, oda, simdi) };
      }

      case 'tekrar-cagir': {
        oda = String(islem.oda || '');
        birim = odaninBirimi(ayarlar, oda);
        if (!birim) throw SiraHatasi('Bilinmeyen oda: ' + oda);
        var son = null;
        for (var j = 0; j < d.cagrilar.length; j++) {
          if (d.cagrilar[j].oda === oda) { son = d.cagrilar[j]; break; }
        }
        if (!son) throw SiraHatasi(oda + ' numaralı odada bugün henüz çağrı yapılmadı.');
        return { durum: d, sonuc: cagriEkle(d, son.no, son.birim, oda, simdi) };
      }

      case 'numara-cagir': {
        oda = String(islem.oda || '');
        birim = odaninBirimi(ayarlar, oda);
        if (!birim) throw SiraHatasi('Bilinmeyen oda: ' + oda);
        var cozulen = numaraCoz(islem.no);
        if (!cozulen) throw SiraHatasi('Numara "A-012" biçiminde olmalı.');
        if (cozulen.kod !== birim.kod) {
          throw SiraHatasi(numaraBicimle(cozulen.kod, cozulen.sayi) + ' numarası ' + birim.ad + ' birimine ait değil.');
        }
        if (cozulen.sayi > (d.sayaclar[birim.kod] || 0)) {
          throw SiraHatasi(numaraBicimle(cozulen.kod, cozulen.sayi) + ' numarası bugün henüz verilmedi.');
        }
        var no = numaraBicimle(cozulen.kod, cozulen.sayi);
        d.bekleyenler = d.bekleyenler.filter(function (b) { return b.no !== no; });
        return { durum: d, sonuc: cagriEkle(d, no, birim.kod, oda, simdi) };
      }

      case 'gun-sifirla':
        return { durum: yeniDurum(simdi), sonuc: null };

      default:
        throw SiraHatasi('Bilinmeyen işlem: ' + tur);
    }
  }

  /* ---------- Sorgular ---------- */

  function bekleyenler(durum, birimKodu) {
    return durum.bekleyenler.filter(function (b) { return b.birim === birimKodu; });
  }

  function odaninSonCagrisi(durum, oda) {
    for (var i = 0; i < durum.cagrilar.length; i++) {
      if (durum.cagrilar[i].oda === String(oda)) return durum.cagrilar[i];
    }
    return null;
  }

  /** Sesli anons: "A 12 numaralı hasta, Dahiliye 101 numaralı odaya." */
  function anonsMetni(cagri, ayarlar) {
    var cozulen = numaraCoz(cagri.no);
    var birim = birimBul(ayarlar, cagri.birim);
    var numara = cozulen ? cozulen.kod + ' ' + cozulen.sayi : cagri.no;
    return numara + ' numaralı hasta, ' + (birim ? birim.ad + ' ' : '') + cagri.oda + ' numaralı odaya.';
  }

  return {
    SURUM: SURUM,
    VARSAYILAN_AYARLAR: VARSAYILAN_AYARLAR,
    ayarlariDogrula: ayarlariDogrula,
    birimBul: birimBul,
    odaninBirimi: odaninBirimi,
    yeniDurum: yeniDurum,
    gunuKontrolEt: gunuKontrolEt,
    gunAnahtari: gunAnahtari,
    numaraBicimle: numaraBicimle,
    numaraCoz: numaraCoz,
    uygula: uygula,
    bekleyenler: bekleyenler,
    odaninSonCagrisi: odaninSonCagrisi,
    anonsMetni: anonsMetni
  };
});
