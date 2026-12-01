/* Bekleme salonu ekranı */
(function (S, B, Ses) {
  'use strict';

  var GECMIS_SAYISI = 6;
  var ANONS_ARALIGI_MS = 7000;

  var ayarlar = null;
  var durum = null;
  var sonGorulen = null;   // anons edilmiş son çağrı kimliği
  var anonsKuyrugu = [];
  var anonsSuruyor = false;

  function $(id) { return document.getElementById(id); }

  function el(etiket, sinif, metin) {
    var e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin != null) e.textContent = metin;
    return e;
  }

  function birimAdi(kod) {
    var b = S.birimBul(ayarlar, kod);
    return b ? b.ad : '';
  }

  function ciz() {
    if (!durum || !ayarlar) return;
    var simdi = durum.cagrilar[0];
    var kart = $('simdi-kart');
    if (simdi) {
      kart.classList.remove('bos');
      $('simdi-no').textContent = simdi.no;
      $('simdi-oda').textContent = simdi.oda;
      $('simdi-birim').textContent = birimAdi(simdi.birim);
    } else {
      kart.classList.add('bos');
      $('simdi-no').textContent = '—';
      $('simdi-oda').textContent = '—';
      $('simdi-birim').textContent = 'Henüz çağrı yapılmadı';
    }

    // Aynı numaranın tekrar çağrıları geçmişte bir kez gösterilir.
    var gorulen = {};
    if (simdi) gorulen[simdi.no] = true;
    var liste = $('gecmis-listesi');
    liste.replaceChildren();
    durum.cagrilar.slice(1).forEach(function (c) {
      if (gorulen[c.no] || liste.children.length >= GECMIS_SAYISI) return;
      gorulen[c.no] = true;
      var li = el('li');
      li.appendChild(el('span', 'g-no', c.no));
      li.appendChild(el('span', 'g-ok', '→'));
      li.appendChild(el('span', 'g-oda', 'Oda ' + c.oda));
      li.appendChild(el('span', 'g-birim', birimAdi(c.birim)));
      liste.appendChild(li);
    });
    if (!liste.children.length) liste.appendChild(el('li', 'g-bos', 'Henüz kayıt yok'));

    var serit = $('bekleyen-serit');
    serit.replaceChildren();
    ayarlar.birimler.forEach(function (b) {
      var sayi = S.bekleyenler(durum, b.kod).length;
      var kutu = el('div', 'bekleyen-kutu');
      kutu.appendChild(el('span', 'b-ad', b.ad));
      kutu.appendChild(el('span', 'b-sayi', sayi ? sayi + ' kişi bekliyor' : 'Bekleyen yok'));
      serit.appendChild(kutu);
    });
  }

  function anonsSirasi() {
    if (anonsSuruyor || !anonsKuyrugu.length) return;
    anonsSuruyor = true;
    var cagri = anonsKuyrugu.shift();
    var kart = $('simdi-kart');
    kart.classList.remove('yanip-son');
    void kart.offsetWidth;
    kart.classList.add('yanip-son');
    Ses.anons(S.anonsMetni(cagri, ayarlar));
    setTimeout(function () {
      anonsSuruyor = false;
      anonsSirasi();
    }, ANONS_ARALIGI_MS);
  }

  function durumGeldi(yeni) {
    durum = S.gunuKontrolEt(yeni, new Date());
    if (sonGorulen === null) {
      // Sayfa ilk açıldığında eski çağrılar anons edilmez.
      sonGorulen = durum.sonKimlik;
    } else if (durum.sonKimlik < sonGorulen) {
      sonGorulen = durum.sonKimlik; // gün sıfırlandı
    } else {
      durum.cagrilar
        .filter(function (c) { return c.kimlik > sonGorulen; })
        .reverse()
        .forEach(function (c) { anonsKuyrugu.push(c); });
      sonGorulen = durum.sonKimlik;
    }
    ciz();
    anonsSirasi();
  }

  function saat() {
    var simdi = new Date();
    $('saat').textContent = simdi.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    $('tarih').textContent = simdi.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });
    if (durum && durum.tarih !== S.gunAnahtari(simdi)) durumGeldi(durum);
  }

  function tamEkran() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  }

  function sesiAc() {
    Ses.etkinlestir();
    $('ses-perdesi').hidden = true;
  }

  async function basla() {
    saat();
    setInterval(saat, 1000);
    $('tam-ekran').addEventListener('click', tamEkran);
    document.addEventListener('keydown', function (e) { if (e.key === 'f' || e.key === 'F') tamEkran(); });
    $('ses-perdesi').addEventListener('click', function (e) { if (e.target.tagName !== 'A') sesiAc(); });
    $('ses-perdesi').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') sesiAc(); });

    var baglanti = await B.baglan(function (d) { if (ayarlar) durumGeldi(d); else durum = d; });
    ayarlar = baglanti.ayarlar;
    $('kurum').textContent = ayarlar.kurum;
    document.title = ayarlar.kurum + ' — Bekleme Salonu';
    $('bilgi-metni').textContent = ayarlar.bilgiMetni;
    $('mod').textContent = baglanti.mod === 'sunucu' ? 'Ağ modu' : 'Yerel mod';
    baglanti.baglantiDurumu(function (acik) { $('mod').classList.toggle('kopuk', !acik); });
    durumGeldi(durum || S.yeniDurum(new Date()));
  }

  basla();
})(window.SiraCekirdek, window.SiraBaglanti, window.SiraSes);
