/* Numara alma kiosku */
(function (S, B) {
  'use strict';

  var ayarlar = null;
  var durum = null;
  var baglanti = null;
  var kapatZamanlayici = null;

  function $(id) { return document.getElementById(id); }

  function el(etiket, sinif, metin) {
    var e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin != null) e.textContent = metin;
    return e;
  }

  function ciz() {
    if (!ayarlar || !durum) return;
    ayarlar.birimler.forEach(function (b) {
      var sayac = document.querySelector('[data-birim="' + b.kod + '"] .k-bekleyen');
      if (!sayac) return;
      var sayi = S.bekleyenler(durum, b.kod).length;
      sayac.textContent = sayi ? sayi + ' kişi bekliyor' : 'Bekleyen yok';
    });
  }

  function biletKapat() {
    clearTimeout(kapatZamanlayici);
    $('bilet-perdesi').hidden = true;
  }

  function biletGoster(sonuc) {
    $('bilet-kurum').textContent = ayarlar.kurum;
    $('bilet-no').textContent = sonuc.no;
    $('bilet-birim').textContent = sonuc.birimAdi;
    $('bilet-onunde').textContent = sonuc.onundeki
      ? 'Önünüzde ' + sonuc.onundeki + ' kişi var'
      : 'Sıradaki hasta sizsiniz';
    $('bilet-zaman').textContent = new Date().toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
    $('bilet-perdesi').hidden = false;
    $('kapat').focus();
    clearTimeout(kapatZamanlayici);
    kapatZamanlayici = setTimeout(biletKapat, 10000);
  }

  async function numaraAl(kod) {
    try {
      biletGoster(await baglanti.islem({ tur: 'numara-al', birim: kod }));
    } catch (hata) {
      var kutu = $('bildirim');
      kutu.textContent = hata.message;
      kutu.hidden = false;
      setTimeout(function () { kutu.hidden = true; }, 5000);
    }
  }

  async function basla() {
    baglanti = await B.baglan(function (d) { durum = S.gunuKontrolEt(d, new Date()); ciz(); });
    ayarlar = baglanti.ayarlar;
    $('kurum').textContent = ayarlar.kurum;
    $('mod').textContent = baglanti.mod === 'sunucu' ? 'Ağ modu' : 'Yerel mod (aynı tarayıcı)';

    var kap = $('birimler');
    ayarlar.birimler.forEach(function (b) {
      var dugme = el('button', 'kiosk-dugme');
      dugme.type = 'button';
      dugme.setAttribute('data-birim', b.kod);
      dugme.appendChild(el('span', 'k-kod', b.kod));
      dugme.appendChild(el('span', 'k-ad', b.ad));
      dugme.appendChild(el('span', 'k-bekleyen', ''));
      dugme.addEventListener('click', function () { numaraAl(b.kod); });
      kap.appendChild(dugme);
    });
    ciz();

    $('kapat').addEventListener('click', biletKapat);
    $('yazdir').addEventListener('click', function () { window.print(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') biletKapat(); });
  }

  basla();
})(window.SiraCekirdek, window.SiraBaglanti);
