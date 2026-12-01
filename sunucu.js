#!/usr/bin/env node
/*
 * Poliklinik Sıra Çağırma — bağımlılıksız yerel ağ sunucusu
 *
 *   node sunucu.js                 -> http://0.0.0.0:8080
 *   node sunucu.js --port 9000 --veri ./veri/durum.json
 *
 * Bekleme salonu ekranı, görevli panelleri ve numara kiosku aynı sunucuya bağlanır;
 * değişiklikler Server-Sent Events ile anında tüm ekranlara iletilir.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const Sira = require('./js/sira.js');

const ICERIK_TURLERI = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};
// Yalnızca bu dosya ve klasörler dışarıya sunulur (sunucu kodu, testler ve veri dosyası sunulmaz).
const IZINLI = /^(?:[\w-]+\.html|ayarlar\.json|(?:css|js|docs)\/[\w.-]+)$/;
const EN_BUYUK_ISTEK = 10 * 1024;

function jsonGonder(yanit, kod, veri) {
  const govde = JSON.stringify(veri);
  yanit.writeHead(kod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  yanit.end(govde);
}

function govdeOku(istek) {
  return new Promise((coz, reddet) => {
    let boyut = 0;
    let asildi = false;
    const parcalar = [];
    istek.on('data', (parca) => {
      if (asildi) return; // kalan veri okunup atılır; yanıt 413 olarak gönderilir
      boyut += parca.length;
      if (boyut > EN_BUYUK_ISTEK) {
        asildi = true;
        reddet(Object.assign(new Error('İstek çok büyük.'), { kod: 413 }));
        return;
      }
      parcalar.push(parca);
    });
    istek.on('end', () => {
      if (asildi) return;
      try {
        coz(JSON.parse(Buffer.concat(parcalar).toString('utf8') || '{}'));
      } catch {
        reddet(Object.assign(new Error('Geçersiz JSON.'), { kod: 400 }));
      }
    });
    istek.on('error', reddet);
  });
}

function olusturSunucu(secenekler = {}) {
  const kok = path.resolve(secenekler.kok || __dirname);
  const veriYolu = path.resolve(secenekler.veriYolu || path.join(kok, 'veri', 'durum.json'));
  const simdi = secenekler.simdi || (() => new Date());
  const ayarlar = Sira.ayarlariDogrula(JSON.parse(fs.readFileSync(path.join(kok, 'ayarlar.json'), 'utf8')));

  let durum;
  try {
    durum = Sira.gunuKontrolEt(JSON.parse(fs.readFileSync(veriYolu, 'utf8')), simdi());
  } catch {
    durum = Sira.yeniDurum(simdi());
  }

  const dinleyiciler = new Set();

  function kaydet() {
    fs.mkdirSync(path.dirname(veriYolu), { recursive: true });
    const gecici = veriYolu + '.tmp';
    fs.writeFileSync(gecici, JSON.stringify(durum));
    fs.renameSync(gecici, veriYolu);
  }

  function yayinla() {
    const mesaj = 'event: durum\ndata: ' + JSON.stringify(durum) + '\n\n';
    for (const yanit of dinleyiciler) yanit.write(mesaj);
  }

  // Gece yarısı ekranlar kendiliğinden sıfırlansın.
  const gunZamanlayici = setInterval(() => {
    const kontrol = Sira.gunuKontrolEt(durum, simdi());
    if (kontrol !== durum) {
      durum = kontrol;
      kaydet();
      yayinla();
    }
  }, 60 * 1000);
  const nabiz = setInterval(() => {
    for (const yanit of dinleyiciler) yanit.write(': nabiz\n\n');
  }, 25 * 1000);
  gunZamanlayici.unref();
  nabiz.unref();

  async function apiIslem(istek, yanit) {
    let islem;
    try {
      islem = await govdeOku(istek);
    } catch (hata) {
      jsonGonder(yanit, hata.kod || 400, { hata: hata.message });
      return;
    }
    try {
      const sonuc = Sira.uygula(durum, islem, ayarlar, simdi());
      durum = sonuc.durum;
      kaydet();
      yayinla();
      jsonGonder(yanit, 200, { durum, sonuc: sonuc.sonuc });
    } catch (hata) {
      jsonGonder(yanit, hata.name === 'SiraHatasi' ? 400 : 500, { hata: hata.message });
    }
  }

  function olaylar(istek, yanit) {
    yanit.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive'
    });
    yanit.write('retry: 3000\nevent: durum\ndata: ' + JSON.stringify(Sira.gunuKontrolEt(durum, simdi())) + '\n\n');
    dinleyiciler.add(yanit);
    istek.on('close', () => dinleyiciler.delete(yanit));
  }

  function statik(istekYolu, yanit) {
    let goreli;
    try {
      goreli = decodeURIComponent(istekYolu).replace(/^\/+/, '') || 'index.html';
    } catch {
      goreli = '';
    }
    const tam = path.resolve(kok, goreli);
    if (!IZINLI.test(goreli) || !tam.startsWith(kok + path.sep)) {
      jsonGonder(yanit, 404, { hata: 'Bulunamadı' });
      return;
    }
    fs.readFile(tam, (hata, icerik) => {
      if (hata) {
        jsonGonder(yanit, 404, { hata: 'Bulunamadı' });
        return;
      }
      yanit.writeHead(200, {
        'Content-Type': ICERIK_TURLERI[path.extname(tam)] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff'
      });
      yanit.end(icerik);
    });
  }

  const sunucu = http.createServer((istek, yanit) => {
    const url = new URL(istek.url, 'http://yerel');
    if (url.pathname === '/api/durum' && istek.method === 'GET') {
      durum = Sira.gunuKontrolEt(durum, simdi());
      jsonGonder(yanit, 200, { ayarlar, durum });
    } else if (url.pathname === '/api/islem' && istek.method === 'POST') {
      apiIslem(istek, yanit);
    } else if (url.pathname === '/api/olaylar' && istek.method === 'GET') {
      olaylar(istek, yanit);
    } else if (istek.method === 'GET' || istek.method === 'HEAD') {
      statik(url.pathname, yanit);
    } else {
      jsonGonder(yanit, 405, { hata: 'Desteklenmeyen istek.' });
    }
  });

  sunucu.on('close', () => {
    clearInterval(gunZamanlayici);
    clearInterval(nabiz);
    for (const yanit of dinleyiciler) yanit.end();
  });
  sunucu.kapat = () => {
    for (const yanit of dinleyiciler) yanit.end();
    dinleyiciler.clear();
    const kapanis = new Promise((coz) => sunucu.close(coz));
    if (sunucu.closeAllConnections) sunucu.closeAllConnections();
    return kapanis;
  };
  return sunucu;
}

function argumanlar(argv) {
  const sonuc = { port: Number(process.env.PORT) || 8080, veri: null };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port') sonuc.port = Number(argv[++i]);
    else if (argv[i] === '--veri') sonuc.veri = argv[++i];
  }
  return sonuc;
}

if (require.main === module) {
  const arg = argumanlar(process.argv.slice(2));
  const sunucu = olusturSunucu({ veriYolu: arg.veri || undefined });
  sunucu.listen(arg.port, () => {
    const adresler = Object.values(require('node:os').networkInterfaces())
      .flat()
      .filter((a) => a && a.family === 'IPv4' && !a.internal)
      .map((a) => a.address);
    console.log('Poliklinik sıra sunucusu çalışıyor.');
    for (const ip of adresler.length ? adresler : ['localhost']) {
      console.log(`  Bekleme salonu ekranı : http://${ip}:${arg.port}/`);
      console.log(`  Görevli paneli        : http://${ip}:${arg.port}/gorevli.html`);
      console.log(`  Numara kiosku         : http://${ip}:${arg.port}/numara.html`);
    }
  });
}

module.exports = { olusturSunucu };
