'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { olusturSunucu } = require('../sunucu.js');

const KOK = path.resolve(__dirname, '..');

async function baslat(veriYolu) {
  const sunucu = olusturSunucu({ kok: KOK, veriYolu });
  await new Promise((coz) => sunucu.listen(0, '127.0.0.1', coz));
  const adres = `http://127.0.0.1:${sunucu.address().port}`;
  return { sunucu, adres };
}

function geciciVeri() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sira-')), 'durum.json');
}

async function islem(adres, govde) {
  const yanit = await fetch(adres + '/api/islem', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof govde === 'string' ? govde : JSON.stringify(govde)
  });
  return { kod: yanit.status, veri: await yanit.json() };
}

function ilkOlaylar(adres, adet) {
  return new Promise((coz, reddet) => {
    const olaylar = [];
    const istek = http.get(adres + '/api/olaylar', (yanit) => {
      let tampon = '';
      yanit.setEncoding('utf8');
      yanit.on('data', (parca) => {
        tampon += parca;
        let ayrim;
        while ((ayrim = tampon.indexOf('\n\n')) >= 0) {
          const blok = tampon.slice(0, ayrim);
          tampon = tampon.slice(ayrim + 2);
          const veri = blok.split('\n').find((s) => s.startsWith('data: '));
          if (veri) olaylar.push(JSON.parse(veri.slice(6)));
          if (olaylar.length === adet) {
            istek.destroy();
            coz(olaylar);
          }
        }
      });
    });
    istek.on('error', (h) => { if (olaylar.length < adet) reddet(h); });
  });
}

test('API: durum, işlem ve hata yanıtları', async () => {
  const { sunucu, adres } = await baslat(geciciVeri());
  try {
    const durum = await (await fetch(adres + '/api/durum')).json();
    assert.equal(durum.ayarlar.birimler[0].kod, 'A');
    assert.deepEqual(durum.durum.bekleyenler, []);

    const al = await islem(adres, { tur: 'numara-al', birim: 'A' });
    assert.equal(al.kod, 200);
    assert.equal(al.veri.sonuc.no, 'A-001');

    const cagir = await islem(adres, { tur: 'siradakini-cagir', oda: '101' });
    assert.equal(cagir.veri.sonuc.no, 'A-001');

    const hata = await islem(adres, { tur: 'siradakini-cagir', oda: '101' });
    assert.equal(hata.kod, 400);
    assert.match(hata.veri.hata, /bekleyen hasta yok/);

    assert.equal((await islem(adres, '{bozuk')).kod, 400);
    assert.equal((await islem(adres, 'x'.repeat(20 * 1024))).kod, 413);
  } finally {
    await sunucu.kapat();
  }
});

test('SSE: değişiklikler bağlı ekranlara anında iletilir', async () => {
  const { sunucu, adres } = await baslat(geciciVeri());
  try {
    const bekleyen = ilkOlaylar(adres, 2);
    await new Promise((r) => setTimeout(r, 100));
    await islem(adres, { tur: 'numara-al', birim: 'B' });
    const [ilk, ikinci] = await bekleyen;
    assert.equal(ilk.bekleyenler.length, 0);
    assert.equal(ikinci.bekleyenler[0].no, 'B-001');
  } finally {
    await sunucu.kapat();
  }
});

test('durum dosyaya kaydedilir ve yeniden başlatınca korunur', async () => {
  const veriYolu = geciciVeri();
  let { sunucu, adres } = await baslat(veriYolu);
  await islem(adres, { tur: 'numara-al', birim: 'C' });
  await sunucu.kapat();

  ({ sunucu, adres } = await baslat(veriYolu));
  try {
    const al = await islem(adres, { tur: 'numara-al', birim: 'C' });
    assert.equal(al.veri.sonuc.no, 'C-002');
  } finally {
    await sunucu.kapat();
  }
});

test('statik dosyalar: yalnızca izinli dosyalar sunulur', async () => {
  const { sunucu, adres } = await baslat(geciciVeri());
  try {
    const ana = await fetch(adres + '/');
    assert.equal(ana.status, 200);
    assert.match(ana.headers.get('content-type'), /text\/html/);
    assert.equal((await fetch(adres + '/js/sira.js')).status, 200);
    assert.equal((await fetch(adres + '/ayarlar.json')).status, 200);
    for (const yasak of ['/sunucu.js', '/package.json', '/tests/sira.test.js', '/veri/durum.json',
      '/%2e%2e/%2e%2e/etc/passwd', '/js/../sunucu.js', '/.git/config']) {
      assert.equal((await fetch(adres + yasak)).status, 404, yasak);
    }
  } finally {
    await sunucu.kapat();
  }
});
