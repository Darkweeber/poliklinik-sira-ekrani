/* Görevli (doktor / sekreter) paneli */
(function (S, B) {
  'use strict';

  var ODA_ANAHTARI = 'poliklinik-sira:oda';
  var ayarlar = null;
  var durum = null;
  var baglanti = null;
  var bildirimZamanlayici = null;

  function $(id) { return document.getElementById(id); }

  function el(etiket, sinif, metin) {
    var e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin != null) e.textContent = metin;
    return e;
  }

  function bildir(mesaj, hata) {
    var kutu = $('bildirim');
    kutu.textContent = mesaj;
    kutu.className = 'bildirim' + (hata ? ' hata' : '');
    kutu.hidden = false;
    clearTimeout(bildirimZamanlayici);
    bildirimZamanlayici = setTimeout(function () { kutu.hidden = true; }, hata ? 5000 : 2500);
  }

  function seciliOda() { return $('oda').value; }

  function ciz() {
    if (!ayarlar || !durum) return;
    var oda = seciliOda();
    var birim = S.odaninBirimi(ayarlar, oda);
    if (!birim) return;
    var son = S.odaninSonCagrisi(durum, oda);
    var bekleyen = S.bekleyenler(durum, birim.kod);

    $('odadaki-no').textContent = son ? son.no : '—';
    $('odadaki-bilgi').textContent = son
      ? 'Çağrılma: ' + new Date(son.zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
      : 'Bu odada bugün henüz çağrı yapılmadı.';
    $('birim-adi').textContent = birim.ad;
    $('bekleyen-sayi').textContent = bekleyen.length;
    $('siradaki').disabled = !bekleyen.length;
    $('tekrar').disabled = !son;

    var liste = $('bekleyen-listesi');
    liste.replaceChildren();
    bekleyen.slice(0, 12).forEach(function (b) {
      var li = el('li');
      li.appendChild(el('strong', null, b.no));
      li.appendChild(el('span', 'soluk', new Date(b.alinma).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })));
      liste.appendChild(li);
    });
    if (bekleyen.length > 12) liste.appendChild(el('li', 'soluk', '+' + (bekleyen.length - 12) + ' kişi daha'));
    if (!bekleyen.length) liste.appendChild(el('li', 'soluk', 'Bekleyen hasta yok.'));
  }

  async function islem(veri, basariMesaji) {
    try {
      var sonuc = await baglanti.islem(veri);
      if (basariMesaji) bildir(basariMesaji(sonuc));
      return sonuc;
    } catch (hata) {
      bildir(hata.message, true);
      return null;
    }
  }

  function siradaki() {
    islem({ tur: 'siradakini-cagir', oda: seciliOda() }, function (c) { return c.no + ' çağrıldı.'; });
  }

  function tekrar() {
    islem({ tur: 'tekrar-cagir', oda: seciliOda() }, function (c) { return c.no + ' tekrar çağrıldı.'; });
  }

  function odalariDoldur() {
    var secim = $('oda');
    ayarlar.birimler.forEach(function (b) {
      var grup = document.createElement('optgroup');
      grup.label = b.ad;
      b.odalar.forEach(function (o) {
        var secenek = document.createElement('option');
        secenek.value = o;
        secenek.textContent = o + ' — ' + b.ad;
        grup.appendChild(secenek);
      });
      secim.appendChild(grup);
    });
    var kayitli = null;
    try { kayitli = localStorage.getItem(ODA_ANAHTARI); } catch (e) { /* yok */ }
    if (kayitli && S.odaninBirimi(ayarlar, kayitli)) secim.value = kayitli;
  }

  async function basla() {
    baglanti = await B.baglan(function (d) { durum = S.gunuKontrolEt(d, new Date()); ciz(); });
    ayarlar = baglanti.ayarlar;
    $('kurum').textContent = ayarlar.kurum;
    $('mod').textContent = baglanti.mod === 'sunucu' ? 'Ağ modu' : 'Yerel mod (aynı tarayıcı)';
    baglanti.baglantiDurumu(function (acik) { $('mod').classList.toggle('kopuk', !acik); });
    odalariDoldur();
    ciz();

    $('oda').addEventListener('change', function () {
      try { localStorage.setItem(ODA_ANAHTARI, seciliOda()); } catch (e) { /* yok */ }
      ciz();
    });
    $('siradaki').addEventListener('click', siradaki);
    $('tekrar').addEventListener('click', tekrar);
    $('numara-formu').addEventListener('submit', function (e) {
      e.preventDefault();
      var no = $('numara').value;
      islem({ tur: 'numara-cagir', oda: seciliOda(), no: no }, function (c) { return c.no + ' çağrıldı.'; })
        .then(function (sonuc) { if (sonuc) $('numara').value = ''; });
    });
    $('gun-sifirla').addEventListener('click', function () {
      if (window.confirm('Bugünkü tüm numaralar ve çağrılar silinecek. Devam edilsin mi?')) {
        islem({ tur: 'gun-sifirla' }, function () { return 'Gün sıfırlandı.'; });
      }
    });
    document.addEventListener('keydown', function (e) {
      if (/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!$('siradaki').disabled) siradaki(); }
      if (e.key === 'r' || e.key === 'R') { if (!$('tekrar').disabled) tekrar(); }
    });
  }

  basla();
})(window.SiraCekirdek, window.SiraBaglanti);
