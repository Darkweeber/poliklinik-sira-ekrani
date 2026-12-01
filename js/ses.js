/* Zil sesi (Web Audio) ve Türkçe sesli anons (Web Speech API) */
(function () {
  'use strict';

  var baglam = null;
  var turkceSes = null;

  function sesSec() {
    if (!('speechSynthesis' in window)) return;
    var sesler = window.speechSynthesis.getVoices();
    turkceSes = sesler.find(function (s) { return /^tr(-|_|$)/i.test(s.lang); }) || null;
  }

  if ('speechSynthesis' in window) {
    sesSec();
    window.speechSynthesis.onvoiceschanged = sesSec;
  }

  function ton(frekans, baslangic, sure) {
    var osilator = baglam.createOscillator();
    var kazanc = baglam.createGain();
    osilator.type = 'sine';
    osilator.frequency.value = frekans;
    kazanc.gain.setValueAtTime(0.0001, baslangic);
    kazanc.gain.exponentialRampToValueAtTime(0.35, baslangic + 0.02);
    kazanc.gain.exponentialRampToValueAtTime(0.0001, baslangic + sure);
    osilator.connect(kazanc).connect(baglam.destination);
    osilator.start(baslangic);
    osilator.stop(baslangic + sure + 0.05);
  }

  window.SiraSes = {
    etkin: false,

    /** Tarayıcılar sesi ancak bir kullanıcı etkileşiminden sonra çalmaya izin verir. */
    etkinlestir: function () {
      try {
        var Ctor = window.AudioContext || window.webkitAudioContext;
        if (Ctor && !baglam) baglam = new Ctor();
        if (baglam && baglam.state === 'suspended') baglam.resume();
      } catch (e) { /* ses desteklenmiyor */ }
      this.etkin = true;
    },

    zil: function () {
      if (!baglam) return;
      var t = baglam.currentTime + 0.05;
      ton(988, t, 0.6);        // "ding"
      ton(784, t + 0.45, 0.9); // "dong"
    },

    konus: function (metin) {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      var soz = new SpeechSynthesisUtterance(metin);
      soz.lang = 'tr-TR';
      if (turkceSes) soz.voice = turkceSes;
      soz.rate = 0.9;
      window.speechSynthesis.speak(soz);
    },

    anons: function (metin) {
      if (!this.etkin) return;
      this.zil();
      var self = this;
      setTimeout(function () { self.konus(metin); }, 1300);
    }
  };
})();
