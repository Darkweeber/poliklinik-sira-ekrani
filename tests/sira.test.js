'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/sira.js');
const ayarlar = S.ayarlariDogrula(require('../ayarlar.json'));

const SABAH = new Date(2026, 11, 1, 9, 0);
const ERTESI = new Date(2026, 11, 2, 8, 0);

function islemler(liste, durum = S.yeniDurum(SABAH)) {
  const sonuclar = [];
  for (const islem of liste) {
    const r = S.uygula(durum, islem, ayarlar, SABAH);
    durum = r.durum;
    sonuclar.push(r.sonuc);
  }
  return { durum, sonuclar };
}

test('ayarlar.json geçerlidir', () => {
  assert.equal(ayarlar.birimler.length, 4);
  assert.equal(S.odaninBirimi(ayarlar, '102').ad, 'Dahiliye');
});

test('ayarlariDogrula hatalı yapılandırmayı reddeder', () => {
  assert.throws(() => S.ayarlariDogrula({ birimler: [] }), /En az bir birim/);
  assert.throws(() => S.ayarlariDogrula({ birimler: [{ kod: 'AB', ad: 'X', odalar: ['1'] }] }), /tek harf/);
  assert.throws(() => S.ayarlariDogrula({ birimler: [{ kod: 'A', ad: 'X', odalar: [] }] }), /en az bir oda/);
  assert.throws(() => S.ayarlariDogrula({
    birimler: [{ kod: 'A', ad: 'X', odalar: ['1'] }, { kod: 'B', ad: 'Y', odalar: ['1'] }]
  }), /birden fazla birimde/);
});

test('numara-al her birim için ayrı sayaçla A-001 biçiminde numara verir', () => {
  const { sonuclar, durum } = islemler([
    { tur: 'numara-al', birim: 'A' },
    { tur: 'numara-al', birim: 'A' },
    { tur: 'numara-al', birim: 'b' },
    { tur: 'numara-al', birim: 'A' }
  ]);
  assert.deepEqual(sonuclar.map((s) => s.no), ['A-001', 'A-002', 'B-001', 'A-003']);
  assert.deepEqual(sonuclar.map((s) => s.onundeki), [0, 1, 0, 2]);
  assert.equal(sonuclar[2].birimAdi, 'Çocuk Sağlığı');
  assert.equal(durum.bekleyenler.length, 4);
  assert.throws(() => S.uygula(durum, { tur: 'numara-al', birim: 'Z' }, ayarlar, SABAH), /Bilinmeyen birim/);
});

test('siradakini-cagir odanın birimindeki ilk bekleyeni çağırır', () => {
  const { sonuclar, durum } = islemler([
    { tur: 'numara-al', birim: 'B' },
    { tur: 'numara-al', birim: 'A' },
    { tur: 'numara-al', birim: 'A' },
    { tur: 'siradakini-cagir', oda: '102' },
    { tur: 'siradakini-cagir', oda: '101' },
    { tur: 'siradakini-cagir', oda: '201' }
  ]);
  assert.deepEqual(sonuclar.slice(3).map((c) => [c.no, c.oda]), [['A-001', '102'], ['A-002', '101'], ['B-001', '201']]);
  assert.equal(durum.bekleyenler.length, 0);
  assert.deepEqual(durum.cagrilar.map((c) => c.kimlik), [3, 2, 1]);
  assert.throws(() => S.uygula(durum, { tur: 'siradakini-cagir', oda: '101' }, ayarlar, SABAH), /bekleyen hasta yok/);
  assert.throws(() => S.uygula(durum, { tur: 'siradakini-cagir', oda: '999' }, ayarlar, SABAH), /Bilinmeyen oda/);
});

test('tekrar-cagir aynı numarayı yeni bir anons olarak ekler', () => {
  const { sonuclar, durum } = islemler([
    { tur: 'numara-al', birim: 'C' },
    { tur: 'siradakini-cagir', oda: '305' },
    { tur: 'tekrar-cagir', oda: '305' }
  ]);
  assert.equal(sonuclar[2].no, 'C-001');
  assert.equal(sonuclar[2].kimlik, sonuclar[1].kimlik + 1);
  assert.equal(durum.cagrilar.length, 2);
  assert.throws(() => S.uygula(durum, { tur: 'tekrar-cagir', oda: '310' }, ayarlar, SABAH), /henüz çağrı/);
});

test('numara-cagir belirli bir numarayı sıradan alır ve doğrular', () => {
  let { durum } = islemler([
    { tur: 'numara-al', birim: 'A' },
    { tur: 'numara-al', birim: 'A' },
    { tur: 'numara-al', birim: 'A' }
  ]);
  const r = S.uygula(durum, { tur: 'numara-cagir', oda: '101', no: 'a 2' }, ayarlar, SABAH);
  assert.equal(r.sonuc.no, 'A-002');
  assert.deepEqual(r.durum.bekleyenler.map((b) => b.no), ['A-001', 'A-003']);
  durum = r.durum;
  assert.throws(() => S.uygula(durum, { tur: 'numara-cagir', oda: '101', no: 'B-001' }, ayarlar, SABAH), /ait değil/);
  assert.throws(() => S.uygula(durum, { tur: 'numara-cagir', oda: '101', no: 'A-009' }, ayarlar, SABAH), /henüz verilmedi/);
  assert.throws(() => S.uygula(durum, { tur: 'numara-cagir', oda: '101', no: 'xyz' }, ayarlar, SABAH), /biçiminde/);
  // Daha önce çağrılmış ama gelmemiş hasta yeniden çağrılabilir
  assert.equal(S.uygula(durum, { tur: 'numara-cagir', oda: '102', no: 'A-002' }, ayarlar, SABAH).sonuc.oda, '102');
});

test('gün değişince numaralar sıfırlanır', () => {
  const { durum } = islemler([{ tur: 'numara-al', birim: 'A' }, { tur: 'numara-al', birim: 'A' }]);
  const r = S.uygula(durum, { tur: 'numara-al', birim: 'A' }, ayarlar, ERTESI);
  assert.equal(r.sonuc.no, 'A-001');
  assert.equal(r.durum.tarih, '2026-12-02');
  assert.equal(S.gunuKontrolEt(durum, ERTESI).bekleyenler.length, 0);
  assert.equal(S.gunuKontrolEt(durum, SABAH), durum);
});

test('son çağrılar listesi 20 ile sınırlıdır', () => {
  const liste = [];
  for (let i = 0; i < 25; i++) liste.push({ tur: 'numara-al', birim: 'A' }, { tur: 'siradakini-cagir', oda: '101' });
  const { durum } = islemler(liste);
  assert.equal(durum.cagrilar.length, 20);
  assert.equal(durum.cagrilar[0].no, 'A-025');
  assert.equal(durum.sonKimlik, 25);
});

test('uygula orijinal durumu değiştirmez', () => {
  const durum = S.yeniDurum(SABAH);
  S.uygula(durum, { tur: 'numara-al', birim: 'A' }, ayarlar, SABAH);
  assert.deepEqual(durum.bekleyenler, []);
});

test('gun-sifirla ve bilinmeyen işlem', () => {
  const { durum } = islemler([{ tur: 'numara-al', birim: 'A' }]);
  assert.equal(S.uygula(durum, { tur: 'gun-sifirla' }, ayarlar, SABAH).durum.bekleyenler.length, 0);
  assert.throws(() => S.uygula(durum, { tur: 'sil' }, ayarlar, SABAH), /Bilinmeyen işlem/);
});

test('numara biçimleme ve anons metni', () => {
  assert.equal(S.numaraBicimle('A', 7), 'A-007');
  assert.equal(S.numaraBicimle('A', 123), 'A-123');
  assert.deepEqual(S.numaraCoz('b-012'), { kod: 'B', sayi: 12 });
  assert.equal(S.numaraCoz('A-000'), null);
  assert.equal(
    S.anonsMetni({ no: 'A-012', birim: 'A', oda: '101' }, ayarlar),
    'A 12 numaralı hasta, Dahiliye 101 numaralı odaya.'
  );
});
