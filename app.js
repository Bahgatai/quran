/* قرءان.com — نسخة ٢ مطوّرة: نص من alquran.cloud، تلاوة آية-بآية من everyayah، مشغّل ثابت */
(function () {
  "use strict";
  var D = window.DATA || { surahs: [], reciters: [] };
  var SRC = window.SOURCES || {};
  var SURAHS = D.surahs;
  var KEY = "quran-v2";
  var API = "https://api.alquran.cloud/v1";

  /* ---------- helpers ---------- */
  function an(v) { return String(v).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; }); }
  function p3(n) { return String(n).padStart(3, "0"); }
  function fmt(t) {
    if (!isFinite(t) || t < 0) t = 0;
    var m = Math.floor(t / 60), s = Math.floor(t % 60);
    return m + ":" + String(s).padStart(2, "0");
  }
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function cleanName(n) { return String(n).replace(/^سُورَةُ\s*/, ""); }
  function norm(s) {
    return String(s)
      .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640\u06E7\u06E8]/g, "")
      .replace(/[\u0622\u0623\u0625\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/\u0629/g, "\u0647")
      .replace(/\s+/g, " ")
      .trim();
  }
  function surahOf(n) { return SURAHS.find(function (s) { return s.n === n; }) || SURAHS[0]; }

  /* reciters that have real per-ayah audio */
  var RECITERS = D.reciters.filter(function (r) { return SRC[r.id] && SRC[r.id].f; })
    .map(function (r) { return { id: r.id, name: SRC[r.id].name || r.name, folder: SRC[r.id].f }; })
    .sort(function (a, b) { return a.name.localeCompare(b.name, "ar"); });
  function reciterOf(id) { return RECITERS.find(function (r) { return r.id === id; }) || RECITERS[0]; }

  /* ---------- state ---------- */
  var st = { surah: 36, ayah: 1, reciter: RECITERS[0].id, rate: 1, theme: "dark", size: "m", taf: false, tr: false, target: 20, rem: "", hist: [] };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    Object.keys(saved).forEach(function (k) { if (saved[k] !== undefined && saved[k] !== null) st[k] = saved[k]; });
  } catch (e) {}
  if (!SURAHS.some(function (s) { return s.n === st.surah; })) st.surah = 36;
  if (!RECITERS.some(function (r) { return r.id === st.reciter; })) st.reciter = RECITERS[0].id;
  if (!st.hist || !st.hist.length) st.hist = [];
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        surah: st.surah, ayah: st.ayah, reciter: st.reciter, rate: st.rate,
        theme: st.theme, size: st.size, taf: !!st.taf, tr: !!st.tr, target: +st.target || 20, rem: st.rem || "", hist: st.hist.slice(0, 6)
      }));
    } catch (e) {}
  }
  function pushHist() {
    st.hist = st.hist.filter(function (h) { return h.s !== st.surah; });
    st.hist.unshift({ s: st.surah, a: st.ayah, r: st.reciter, t: Date.now() });
    st.hist = st.hist.slice(0, 6);
  }

  /* ---------- ورد يومي وختمة ---------- */
  var TOTAL_AYAT = 6236;
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function wird() {
    var w = {};
    try { w = JSON.parse(localStorage.getItem("q3:wird") || "{}"); } catch (e) {}
    if (w.date !== todayStr()) w = { date: todayStr(), n: 0 };
    if (!w.total) w.total = 0;
    return w;
  }
  function saveWird(w) { try { localStorage.setItem("q3:wird", JSON.stringify(w)); } catch (e) {} }
  function bumpWird() {
    var w = wird();
    w.n = (w.n || 0) + 1;
    w.total = (w.total || 0) + 1;
    saveWird(w);
  }
  function target() { return +st.target || 20; }

  /* ---------- تذكير يومي ---------- */
  function reminderDue() {
    if (!st.rem) return false;
    var now = new Date();
    var hm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    if (hm < st.rem) return false;
    try { return JSON.parse(localStorage.getItem("q3:remDone") || "\"\"") !== todayStr(); } catch (e) { return true; }
  }
  function fireReminder() {
    var w = wird();
    if (w.n >= target()) return;
    var msg = "وردك النهارده فاضل منه " + an(Math.max(0, target() - w.n)) + " آية — افتح قرءان.com واقرأ شوية";
    toast(msg);
    try { localStorage.setItem("q3:remDone", JSON.stringify(todayStr())); } catch (e) {}
    if ("Notification" in window && Notification.permission === "granted") {
      try { new Notification("قرءان.com", { body: msg, icon: "icon-192.png" }); } catch (e) {}
    }
  }

  /* ---------- marks (إشارات وملاحظات) ---------- */
  function marks() {
    try { return JSON.parse(localStorage.getItem("q3:marks") || "{}"); } catch (e) { return {}; }
  }
  function saveMarks(m) { try { localStorage.setItem("q3:marks", JSON.stringify(m)); } catch (e) {} }
  function markKey(s, ay) { return s + ":" + ay; }
  function hasMark(s, ay) { return !!marks()[markKey(s, ay)]; }

  /* ---------- text ---------- */
  var mem = {};
  function getSurah(n) {
    if (mem[n]) return Promise.resolve(mem[n]);
    var ck = "q3:text:" + n;
    try {
      var raw = localStorage.getItem(ck);
      if (raw) { var arr0 = JSON.parse(raw); mem[n] = arr0; return Promise.resolve(arr0); }
    } catch (e) {}
    return fetch(API + "/surah/" + n + "/quran-uthmani")
      .then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (j) {
        var arr = j.data.ayahs.map(function (a, i) {
          return { n: a.numberInSurah || i + 1, text: a.text };
        });
        mem[n] = arr;
        try { localStorage.setItem(ck, JSON.stringify(arr)); } catch (e) {}
        return arr;
      });
  }
  var edMem = {};
  function getEdition(n, ed) {
    var key = ed + ":" + n;
    if (edMem[key]) return Promise.resolve(edMem[key]);
    return fetch(API + "/surah/" + n + "/" + ed)
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var m = {};
        (j.data.ayahs || []).forEach(function (a, i) { m[a.numberInSurah || i + 1] = a.text; });
        edMem[key] = m;
        return m;
      });
  }
  var tafMem = {};
  function getTafseer(n) {
    if (tafMem[n]) return Promise.resolve(tafMem[n]);
    return fetch(API + "/surah/" + n + "/ar.muyassar")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var m = {};
        (j.data.ayahs || []).forEach(function (a, i) { m[a.numberInSurah || i + 1] = a.text; });
        tafMem[n] = m;
        return m;
      });
  }

  var AY = null;
  function ensureAyahs() {
    if (AY && AY.s === st.surah) return Promise.resolve(AY.a);
    return getSurah(st.surah).then(function (a) { AY = { s: st.surah, a: a }; return a; });
  }
  function total() { return surahOf(st.surah).ayahs; }

  var HARK = /[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/;
  function stripBasmala(t) {
    if (st.surah === 1 || st.surah === 9) return null;
    var norm = t.replace(new RegExp(HARK.source, "g"), "").replace(/\u0671/g, "ا");
    var B = "بسم الله الرحمن الرحيم";
    if (norm.indexOf(B) !== 0) return null;
    var cnt = 0, i = 0;
    for (; i < t.length && cnt < B.length; i++) { if (!HARK.test(t[i])) cnt++; }
    return { b: t.slice(0, i).trim(), rest: t.slice(i).trim() };
  }

  /* ---------- audio ---------- */
  var audio = el("audio");
  var wantPlay = false, pre = null, srcTok = 0;
  function urlFor(rec, surah, ayah) { return "https://everyayah.com/data/" + rec.folder + "/" + p3(surah) + p3(ayah) + ".mp3"; }
  function curUrl() { return urlFor(reciterOf(st.reciter), st.surah, st.ayah); }

  function preload(n) {
    if (n > total()) return;
    try {
      if (pre) { pre.src = ""; }
      pre = new Audio();
      pre.preload = "auto";
      pre.src = urlFor(reciterOf(st.reciter), st.surah, n);
      pre.load();
    } catch (e) {}
  }

  function load(play) {
    var tok = ++srcTok;
    var u = curUrl();
    audio.src = u;
    audio.playbackRate = st.rate;
    paint();
    var onMeta = function () {
      audio.removeEventListener("loadedmetadata", onMeta);
      if (tok !== srcTok) return;
      paintTime();
      if (play || wantPlay) {
        audio.play().catch(function () { wantPlay = false; paint(); });
      }
      preload(st.ayah + 1);
    };
    audio.addEventListener("loadedmetadata", onMeta);
  }

  function playAyah(n, play) {
    var sh = el("sheet"); if (sh) sh.hidden = true;
    n = Math.max(1, Math.min(total(), n));
    st.ayah = n;
    wantPlay = !!play;
    AY = null;
    ensureAyahs().then(function () {
      load(play);
      markAyah(true);
      pushHist();
      save();
    });
  }

  audio.addEventListener("ended", function () {
    bumpWird();
    if (st.ayah < total()) { playAyah(st.ayah + 1, true); }
    else { wantPlay = false; paint(); toast("خلصت السورة — تقبّل الله"); }
  });
  audio.addEventListener("error", function () {
    if (!audio.src) return;
    if (st.ayah < total()) { setTimeout(function () { playAyah(st.ayah + 1, wantPlay); }, 400); }
    else { wantPlay = false; paint(); toast("التسجيل مش متاح دلوقتي"); }
  });
  audio.addEventListener("play", function () { paint(); });
  audio.addEventListener("pause", function () { paint(); });
  audio.addEventListener("timeupdate", function () {
    paintTime();
    var p = progress();
    var fill = el("pfill"), thumb = el("pthumb");
    if (fill) fill.style.width = (p * 100).toFixed(2) + "%";
    if (thumb) thumb.style.right = (p * 100).toFixed(2) + "%";
  });

  function progress() {
    var d = audio.duration || 0;
    var frac = d ? Math.min(1, audio.currentTime / d) : 0;
    return Math.min(1, (st.ayah - 1 + frac) / total());
  }

  /* ---------- views ---------- */
  var view = el("view"), top = el("topbar"), player = el("player");

  function route() {
    var h = (location.hash || "").replace(/^#\/?/, "");
    if (h.indexOf("s/") === 0) return { name: "surah", n: +h.slice(2) || st.surah };
    if (h.indexOf("reciters") === 0) return { name: "reciters" };
    if (h.indexOf("surahs") === 0) return { name: "surahs" };
    if (h.indexOf("juz") === 0) return { name: "juz" };
    if (h.indexOf("marks") === 0) return { name: "marks" };
    if (h.indexOf("search") === 0) {
      var q = "";
      var i = h.indexOf("?q=");
      if (i >= 0) { try { q = decodeURIComponent(h.slice(i + 3)); } catch (e) { q = h.slice(i + 3); } }
      return { name: "search", q: q };
    }
    return { name: "home" };
  }
  function go(h) { location.hash = h; }

  function brand() { return '<a class="brand" href="#/">قرءان<i>.com</i></a>'; }
  var ICON = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M5 8h14M5 16h14"/><circle cx="9.5" cy="8" r="2.2"/><circle cx="14.5" cy="16" r="2.2"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M9 5.5v13M15 5.5v13" stroke-width="2.6"/></svg>',
    books: '<svg viewBox="0 0 24 24"><path d="M4 6.5A1.5 1.5 0 0 1 5.5 5H10v14H5.5A1.5 1.5 0 0 1 4 17.5z"/><path d="M14 5h4.5A1.5 1.5 0 0 1 20 6.5v11a1.5 1.5 0 0 1-1.5 1.5H14z"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3.5" width="6" height="10" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M10 6l6 6-6 6"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4.2l2.6 1.6"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke-width="2"/></svg>',
    trans: '<svg viewBox="0 0 24 24"><path d="M4 6h9M8.5 6v1.5c0 3-2 5.5-4.5 6.5"/><path d="M6 10.5c1.2 2 3 3.4 5 4"/><path d="M13 19l3.6-8L20 19M14.4 16.2h4.2"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 16V4M8 8l4-4 4 4"/><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"/></svg>',
    list: '<svg viewBox="0 0 24 24"><path d="M5 7h14M5 12h14M5 17h9"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/></svg>'
  };

  function render() {
    var r = route();
    if (r.name === "surah") { st.surah = r.n; st.ayah = Math.min(st.ayah, surahOf(st.surah).ayahs); }
    document.body.dataset.theme = st.theme;
    document.body.dataset.font = st.size;
    player.hidden = false;
    var sh = el("sheet"); if (sh) sh.hidden = true;
    if (r.name === "home") renderHome();
    else if (r.name === "surah") renderSurah();
    else if (r.name === "surahs") renderSurahs();
    else if (r.name === "juz") renderJuz();
    else if (r.name === "marks") renderMarks();
    else if (r.name === "reciters") renderReciters();
    else renderSearch(r.q);
    paint();
    paintTime();
    window.scrollTo(0, 0);
  }

  function suggest() {
    var d = new Date().getDay();
    var h = new Date().getHours();
    if (d === 5) return { n: 18, why: "سُنّة يوم الجمعة" };
    if (h >= 20 || h < 5) return { n: 67, why: "تُقرأ قبل النوم" };
    if (h < 11) return { n: 36, why: "بداية اليوم" };
    return { n: 55, why: "عروس القرآن" };
  }

  function renderHome() {
    var s = surahOf(st.surah), rec = reciterOf(st.reciter);
    document.title = "قرءان.com — القرآن الكريم صوتاً ونصاً";
    top.innerHTML = brand() +
      '<div class="hgroup"><button class="iconbtn" data-act="search">' + ICON.search + "</button>" +
      '<button class="iconbtn" data-act="settings">' + ICON.gear + "</button></div>";

    var started = st.ayah > 1 || st.hist.length > 0;
    var hist = st.hist.slice(0, 4).filter(function (h) { return h.s !== st.surah; });
    var sg = suggest(), sgS = surahOf(sg.n);

    view.innerHTML =
      '<section class="resume">' +
        '<div class="rlabel"><b>' + (started ? "كمّل من حيث وقفت" : "ابدأ التلاوة") + "</b><span>الآية " + an(st.ayah) + " من " + an(s.ayahs) + "</span></div>" +
        '<div class="rmain"><button class="playbig" data-act="resume">' + (wantPlay ? ICON.pause : ICON.play) + "</button>" +
          '<div style="flex:1;min-width:0"><div class="sname">' + esc(s.name) + "</div>" +
          '<div class="smeta">' + esc(rec.name) + " · " + esc(s.type || "") + "</div></div></div>" +
      "</section>" +
      '<div class="tiles">' +
        '<button class="tile" data-act="surahs">' + ICON.books + "<span>السور</span></button>" +
        '<button class="tile" data-act="reciters">' + ICON.mic + "<span>القراء</span></button>" +
        '<button class="tile" data-act="juz">' + ICON.list + "<span>الأجزاء</span></button>" +
        '<button class="tile" data-act="search">' + ICON.search + "<span>بحث</span></button>" +
      "</div>" +
      (function () {
        var w = wird(), t = target();
        var pct = Math.min(100, Math.round((w.n / t) * 100));
        var kh = Math.min(100, (w.total / TOTAL_AYAT) * 100);
        return '<div class="wird">' +
          '<div class="wrow"><span>وردك النهارده</span><b>' + an(w.n) + " / " + an(t) + " آية</b></div>" +
          '<div class="wbar"><i style="width:' + pct + '%"></i></div>' +
          '<div class="wrow small"><span>ختمة: ' + an(Math.floor(kh)) + "% · " + an(w.total) + " آية من " + an(TOTAL_AYAT) + "</span>" +
          '<span>' + (w.n >= t ? "تم ورد النهارده" : "فاضل " + an(t - w.n)) + "</span></div>" +
          "</div>";
      })() +
      '<div class="sechead"><h3>اقتراح النهارده</h3><span>' + esc(sg.why) + "</span></div>" +
      '<div class="rows"><button class="row" data-surah="' + sg.n + '" data-ayah="1"><span class="rp">' + ICON.play + "</span>" +
        '<span class="rinfo"><b>' + esc(sgS.name) + "</b><span>" + an(sgS.ayahs) + " آية · " + esc(sgS.type || "") + "</span></span>" +
        '<span class="rdur">استمع</span></button></div>' +
      '<div class="sechead"><h3>سور مختارة</h3></div><div class="rows">' +
      [36, 55, 67].filter(function (n) { return n !== sg.n && n !== st.surah; }).map(function (n) {
        var q = surahOf(n);
        return '<button class="row" data-surah="' + n + '" data-ayah="1"><span class="rp">' + ICON.play + "</span>" +
          '<span class="rinfo"><b>' + esc(q.name) + "</b><span>" + an(q.ayahs) + " آية · " + esc(q.type || "") + "</span></span>" +
          '<span class="rdur">استمع</span></button>';
      }).join("") + "</div>" +
      (function () {
        var list = window.AYAT_DAY || [];
        if (!list.length) return "";
        var d0 = new Date(), doy = Math.floor((d0 - new Date(d0.getFullYear(), 0, 0)) / 86400000);
        var v = list[doy % list.length];
        return '<div class="sechead"><h3>آية اليوم</h3><span>' + esc(cleanName(surahOf(v.s).name)) + " · " + an(v.a) + "</span></div>" +
          '<div class="ayahday"><p>' + esc(v.t) + '</p>' +
          '<button class="mini" data-surah="' + v.s + '" data-ayah="' + v.a + '">استمع من هنا</button></div>';
      })() +
      (hist.length ? '<div class="sechead"><h3>آخر ما استمعت</h3></div><div class="rows">' + hist.map(function (h) {
        var rs = surahOf(h.s);
        return '<button class="row" data-surah="' + h.s + '" data-ayah="' + h.a + '"><span class="rp">' + ICON.play + "</span>" +
          '<span class="rinfo"><b>' + esc(rs.name) + "</b><span>" + esc(reciterOf(h.r).name) + " · الآية " + an(h.a) + "</span></span>" +
          '<span class="rdur">' + an(rs.ayahs) + " آية</span></button>";
      }).join("") + "</div>" : "") +
      '<div class="foot">النص من alquran.cloud · التلاوات من everyayah.com<br>بلا إعلانات ولا تتبّع</div>';
  }

  function renderSurah() {
    var s = surahOf(st.surah), rec = reciterOf(st.reciter);
    document.title = cleanName(s.name) + " — قرءان.com";
    top.innerHTML = '<button class="backbtn" data-act="home">' + ICON.back + "</button>" +
      '<div class="stitle"><b>' + esc(s.name) + "</b><span>" + esc(s.type || "") + " · " + an(s.ayahs) + " آية</span></div>" +
      '<div class="hgroup"><button class="iconbtn ' + (st.taf ? "on" : "") + '" data-act="taf" aria-label="التفسير">' + ICON.trans + "</button>" +
      '<button class="iconbtn ' + (hasMark(st.surah, st.ayah) ? "on" : "") + '" data-act="mark" aria-label="علامة وملاحظة">' + ICON.book + "</button>" +
      '<button class="iconbtn ' + (st.tr ? "on" : "") + '" data-act="tr" aria-label="الترجمة الإنجليزية">EN</button>' +
      '<button class="iconbtn" data-act="share" aria-label="مشاركة الآية كصورة">' + ICON.share + "</button>" +
      '<button class="iconbtn ' + (isDownloaded(st.surah, st.reciter) ? "on" : "") + '" data-act="dl" aria-label="تحميل السورة أوفلاين">' + ICON.down + "</button>" +
      '<button class="iconbtn" data-act="reciters" aria-label="القارئ">' + ICON.mic + "</button></div>";
    view.innerHTML = '<div class="hint">اضغط أي آية تبدأ التلاوة منها</div><div class="verses" id="verses"><div class="loading"><div class="spin"></div><span>بيحمّل النص…</span></div></div>';

    getSurah(st.surah).then(function (arr) {
      AY = { s: st.surah, a: arr };
      if (route().name !== "surah") return;
      var basmala = null, html = arr.map(function (a, i) {
        var t = a.text;
        if (i === 0) { var sb = stripBasmala(t); if (sb) { basmala = sb.b; t = sb.rest; } }
        return '<button class="ayah' + (hasMark(st.surah, a.n) ? " marked" : "") + '" data-ayah="' + a.n + '"><p>' + esc(t) + '<span class="num">' + an(a.n) + "</span></p>" +
          '<span class="tr" hidden dir="ltr"></span><span class="taf" hidden></span></button>';
      }).join("");
      var v = el("verses");
      if (v) { v.innerHTML = (basmala ? '<div class="basmala">' + esc(basmala) + "</div>" : "") + html; lastMark = -1; markAyah(true); }
      if (st.taf || st.tr) paintTaf();
    }).catch(function () {
      var v = el("verses");
      if (v) v.innerHTML = '<div class="empty">تعذّر تحميل النص — جرّب تحديث الصفحة</div>';
    });
  }

  function paintTaf() {
    var v = el("verses");
    if (!v) return;
    if (st.tr) {
      getEdition(st.surah, "en.sahih").then(function (m) {
        var nodes = v.querySelectorAll(".ayah");
        for (var i = 0; i < nodes.length; i++) {
          var n = +nodes[i].getAttribute("data-ayah");
          var t = nodes[i].querySelector(".tr");
          if (!t) continue;
          if (m[n]) { t.textContent = m[n]; t.hidden = false; } else { t.hidden = true; }
        }
      }).catch(function () { toast("تعذّر تحميل الترجمة"); });
    } else {
      v.querySelectorAll(".tr").forEach(function (t) { t.hidden = true; });
    }
    if (!st.taf) {
      v.querySelectorAll(".taf").forEach(function (t) { t.hidden = true; t.textContent = ""; });
      return;
    }
    getTafseer(st.surah).then(function (m) {
      var nodes = v.querySelectorAll(".ayah");
      var prev = "";
      for (var i = 0; i < nodes.length; i++) {
        var n = +nodes[i].getAttribute("data-ayah");
        var t = nodes[i].querySelector(".taf");
        if (!t) continue;
        var txt = m[n] || "";
        if (txt && txt === prev) { t.hidden = true; t.textContent = ""; continue; }
        if (txt) { t.textContent = txt; t.hidden = false; prev = txt; }
        else { t.hidden = true; t.textContent = ""; }
      }
    }).catch(function () { toast("تعذّر تحميل التفسير"); });
  }

  function wrap(ctx, text, maxW) {
    var words = text.split(" "), lines = [], line = "";
    for (var i = 0; i < words.length; i++) {
      var t = line ? line + " " + words[i] : words[i];
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = t;
    }
    if (line) lines.push(line);
    return lines;
  }

  function dlKey(surah, rec) { return "dl:" + surah + ":" + rec; }
  function isDownloaded(surah, rec) {
    try { return !!JSON.parse(localStorage.getItem("q3:dl") || "{}")[dlKey(surah, rec)]; } catch (e) { return false; }
  }
  function markDownloaded(surah, rec) {
    try {
      var d = JSON.parse(localStorage.getItem("q3:dl") || "{}");
      d[dlKey(surah, rec)] = Date.now();
      localStorage.setItem("q3:dl", JSON.stringify(d));
    } catch (e) {}
  }
  var dlBusy = false;
  function downloadSurah() {
    if (dlBusy) { toast("فيه تحميل شغال دلوقتي"); return; }
    if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) {
      toast("التخزين الأوفلاين مش جاهز — جرّب بعد تحديث الصفحة");
      return;
    }
    var rec = reciterOf(st.reciter), s = surahOf(st.surah), n = s.ayahs;
    var done = 0, fail = 0, next = 1;
    dlBusy = true;
    toast("بنزّل " + cleanName(s.name) + "… 0%");
    function worker() {
      if (next > n) return Promise.resolve();
      var i = next++;
      return fetch(urlFor(rec, st.surah, i), { cache: "reload" }).then(function (r) {
        if (r.ok) done++; else fail++;
      }).catch(function () { fail++; }).then(function () {
        if ((done + fail) % 6 === 0) toast("بنزّل " + cleanName(s.name) + "… " + Math.round(((done + fail) / n) * 100) + "%");
        return worker();
      });
    }
    var pool = [];
    for (var k = 0; k < 4; k++) pool.push(worker());
    Promise.all(pool).then(function () {
      dlBusy = false;
      if (fail === 0) { markDownloaded(st.surah, rec.id); toast("السورة بقت متاحة أوفلاين · " + an(done) + " آية"); }
      else toast("نزل " + an(done) + " من " + an(n) + " — في " + an(fail) + " فشلت، جرّب تاني");
      paint();
    });
  }

  function shareAyah() {
    var s = surahOf(st.surah), num = st.ayah;
    ensureAyahs().then(function (arr) {
      var a = arr[num - 1];
      if (!a) return;
      var text = a.text;
      var sb = stripBasmala(text);
      if (sb) text = sb.rest;
      return document.fonts.ready.then(function () {
        var W = 1080, H = 1080;
        var c = document.createElement("canvas");
        c.width = W; c.height = H;
        var x = c.getContext("2d");
        x.fillStyle = "#f7f4ec"; x.fillRect(0, 0, W, H);
        x.strokeStyle = "#c9a227"; x.lineWidth = 5; x.strokeRect(46, 46, W - 92, H - 92);
        x.strokeStyle = "rgba(201,162,39,.35)"; x.lineWidth = 1; x.strokeRect(64, 64, W - 128, H - 128);
        x.direction = "rtl"; x.textAlign = "center";
        var size = 100, lh, lines;
        for (;;) {
          x.font = size + "px 'Amiri Quran','Amiri',serif";
          lh = size * 1.85;
          lines = wrap(x, text, W - 190);
          if (lines.length * lh <= 560 || size <= 38) break;
          size -= 4;
        }
        var blockH = lines.length * lh;
        var top = Math.round((H - 220 - blockH) / 2 + size * 0.82) + 30;
        x.fillStyle = "#12251b";
        for (var i = 0; i < lines.length; i++) x.fillText(lines[i], W / 2, top + i * lh);
        x.fillStyle = "#c9a227";
        x.font = "500 40px 'Amiri','Tajawal',serif";
        x.fillText("سورة " + cleanName(s.name) + " · الآية " + an(num), W / 2, H - 190);
        x.fillStyle = "#7d8a80";
        x.font = "500 30px 'Tajawal',sans-serif";
        x.fillText("قرءان.com", W / 2, H - 118);
        c.toBlob(function (blob) {
          if (!blob) { toast("تعذّر إنشاء الصورة"); return; }
          var file = null;
          try { file = new File([blob], "ayah.png", { type: "image/png" }); } catch (e) {}
          if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
            navigator.share({ files: [file], title: cleanName(s.name) }).catch(function () {});
            return;
          }
          var u = URL.createObjectURL(blob);
          var link = document.createElement("a");
          link.href = u; link.download = "quran-" + st.surah + "-" + num + ".png";
          document.body.appendChild(link); link.click(); link.remove();
          setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
          toast("الصورة اتحفظت");
        }, "image/png");
      });
    }).catch(function () { toast("تعذّر تحضير الصورة"); });
  }

  var lastMark = -1;
  function markAyah(force) {
    var v = el("verses");
    if (!v) return;
    if (!force && st.ayah === lastMark) return;
    lastMark = st.ayah;
    var nodes = v.querySelectorAll(".ayah");
    for (var i = 0; i < nodes.length; i++) {
      var on = +nodes[i].getAttribute("data-ayah") === st.ayah;
      nodes[i].classList.toggle("on", on);
      if (on) {
        var r = nodes[i].getBoundingClientRect();
        if (r.top < 90 || r.bottom > window.innerHeight - 120) {
          window.scrollTo({ top: Math.max(0, r.top + window.scrollY - window.innerHeight * 0.35), behavior: "smooth" });
        }
      }
    }
  }

  var jzTab = "juz";
  function renderJuz() {
    document.title = "الأجزاء والأحزاب — قرءان.com";
    var juz = window.JUZ || [], hizb = window.HIZB || [];
    var list = jzTab === "juz" ? juz : hizb;
    top.innerHTML = '<button class="backbtn" data-act="home">' + ICON.back + "</button>" +
      '<div class="stitle"><b>' + (jzTab === "juz" ? "الأجزاء" : "الأحزاب") + "</b><span>" + an(list.length) + "</span></div><span style=\"width:34px\"></span>";
    view.innerHTML =
      '<div class="seg segwide" id="jzseg"><button data-jz="juz" class="' + (jzTab === "juz" ? "on" : "") + '">الأجزاء (٣٠)</button>' +
      '<button data-jz="hizb" class="' + (jzTab === "hizb" ? "on" : "") + '">الأحزاب (٦٠)</button></div>' +
      '<div class="list">' + list.map(function (j) {
        return '<button class="li" data-surah="' + j.s + '" data-ayah="' + j.a + '">' +
          '<span class="num">' + an(j.n) + "</span>" +
          '<span class="t"><b>' + (jzTab === "juz" ? "الجزء " : "الحزب ") + an(j.n) + "</b><span>" + esc(cleanName(j.sn)) + " · الآية " + an(j.a) + "</span></span></button>";
      }).join("") + "</div>";
  }

  function renderMarks() {
    document.title = "علاماتي — قرءان.com";
    var m = marks(), keys = Object.keys(m);
    keys.sort(function (x, y) {
      var a1 = x.split(":"), b1 = y.split(":");
      return (+a1[0] - +b1[0]) || (+a1[1] - +b1[1]);
    });
    top.innerHTML = '<button class="backbtn" data-act="home">' + ICON.back + "</button>" +
      '<div class="stitle"><b>علاماتي وملاحظاتي</b><span>' + an(keys.length) + " علامة</span></div><span style=\"width:34px\"></span>";
    if (!keys.length) {
      view.innerHTML = '<div class="empty">مفيش علامات لسه.<br>افتح أي سورة ودوس أيقونة العلامة في الرأس تحط علامة وملاحظة على الآية.</div>';
      return;
    }
    view.innerHTML = '<div class="list">' + keys.map(function (k) {
      var parts = k.split(":"), s = +parts[0], ay = +parts[1], rec = m[k];
      return '<button class="li" data-surah="' + s + '" data-ayah="' + ay + '">' +
        '<span class="num">' + an(s) + ":" + an(ay) + "</span>" +
        '<span class="t"><b>' + esc(cleanName(surahOf(s).name)) + "</b><span>" + esc(rec.n || "بدون ملاحظة") + "</span></span>" +
        '<span class="m" data-delmark="' + k + '">حذف</span></button>';
    }).join("") + "</div>";
  }

  var sf = { q: "" };
  function renderSurahs() {
    document.title = "السور — قرءان.com";
    top.innerHTML = '<button class="backbtn" data-act="home">' + ICON.back + "</button>" +
      '<div class="stitle"><b>السور</b><span>' + an(SURAHS.length) + " سورة</span></div><span style=\"width:34px\"></span>";
    view.innerHTML = '<div class="searchbox">' + ICON.search + '<input id="fq" type="search" placeholder="ابحث باسم السورة أو رقمها…" value="' + esc(sf.q) + '"></div><div class="list" id="slist"></div>';
    drawSurahs();
    var q = el("fq");
    if (q) q.addEventListener("input", function () { sf.q = q.value.trim(); drawSurahs(); });
  }
  function drawSurahs() {
    var g = el("slist");
    if (!g) return;
    var q = norm(sf.q), qn = String(sf.q).replace(/[٠-٩]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩".indexOf(d); });
    var list = SURAHS.filter(function (s) {
      if (!sf.q) return true;
      return norm(s.name).indexOf(q) >= 0 || (qn && String(s.n) === qn);
    });
    if (!list.length) { g.innerHTML = '<div class="empty">مفيش سورة بالاسم ده</div>'; return; }
    g.innerHTML = list.map(function (s) {
      return '<button class="li ' + (s.n === st.surah ? "sel" : "") + '" data-surah="' + s.n + '" data-ayah="1">' +
        '<span class="num">' + an(s.n) + '</span>' +
        '<span class="t"><b>' + esc(s.name) + '</b><span>' + esc(s.type || "") + " · " + an(s.ayahs) + ' آية</span></span></button>';
    }).join("");
  }

  var rf = { q: "" };
  function renderReciters() {
    document.title = "القراء — قرءان.com";
    top.innerHTML = '<button class="backbtn" data-act="home">' + ICON.back + "</button>" +
      '<div class="stitle"><b>اختيار القارئ</b><span>' + an(RECITERS.length) + " قارئاً</span></div><span style=\"width:34px\"></span>";
    view.innerHTML = '<div class="searchbox">' + ICON.search + '<input id="rq" type="search" placeholder="ابحث باسم القارئ…" value="' + esc(rf.q) + '"></div><div class="list" id="rlist"></div>';
    drawReciters();
    var q = el("rq");
    if (q) {
      q.addEventListener("input", function () { rf.q = q.value.trim(); drawReciters(); });
    }
  }
  function drawReciters() {
    var g = el("rlist");
    if (!g) return;
    var list = RECITERS.filter(function (r) { return !rf.q || norm(r.name).indexOf(norm(rf.q)) >= 0; });
    if (!list.length) { g.innerHTML = '<div class="empty">مفيش قارئ بالاسم ده</div>'; return; }
    g.innerHTML = list.map(function (r) {
      return '<button class="li ' + (r.id === st.reciter ? "sel" : "") + '" data-rec="' + r.id + '">' +
        '<span class="num">' + (r.id === st.reciter ? "✓" : "♪") + "</span>" +
        '<span class="t"><b>' + esc(r.name) + "</b><span>تلاوة آية بآية · تظليل مع الصوت</span></span></button>";
    }).join("");
  }

  function renderSearch(q) {
    document.title = "بحث — قرءان.com";
    top.innerHTML = '<button class="backbtn" data-act="home">' + ICON.back + "</button>" +
      '<div class="stitle"><b>البحث في القرآن</b><span>ابحث بكلمة أو جزء من آية</span></div><span style="width:34px"></span>';
    view.innerHTML = '<div class="searchbox">' + ICON.search + '<input id="sq" type="search" placeholder="مثال: الرحمن" value="' + esc(q || "") + '"></div><div id="sres"><div class="empty">اكتب كلمة وادوس Enter</div></div>';
    var inp = el("sq");
    if (inp) {
      inp.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { var v = inp.value.trim(); if (v) go("search?q=" + encodeURIComponent(v)); }
      });
      if (!q) inp.focus();
    }
    if (!q) return;
    var box = el("sres");
    box.innerHTML = '<div class="loading"><div class="spin"></div><span>بيدوّر…</span></div>';
    fetch(API + "/search/" + encodeURIComponent(q) + "/all/quran-simple")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var m = (j.data && j.data.matches) || [];
        if (!m.length) { box.innerHTML = '<div class="empty">مفيش نتائج لـ«' + esc(q) + "»</div>"; return; }
        box.innerHTML = '<div class="sechead"><h3>' + an(j.data.count || m.length) + " نتيجة</h3></div>" +
          '<div class="list">' + m.slice(0, 40).map(function (x) {
            var sn = x.surah ? x.surah.number : 0, sa = x.numberInSurah || 0;
            return '<button class="li" data-goto="' + sn + '" data-ayah="' + sa + '">' +
              '<span class="num">' + an(sn) + ":" + an(sa) + "</span>" +
              '<span class="t"><b>' + esc(x.text.slice(0, 90)) + "</b><span>" + esc(x.surah ? x.surah.name : "") + "</span></span></button>";
          }).join("") + "</div>";
      })
      .catch(function () { box.innerHTML = '<div class="empty">تعذّر البحث دلوقتي — جرّب تاني</div>'; });
  }

  /* ---------- player paint ---------- */
  function paint() {
    var s = surahOf(st.surah), rec = reciterOf(st.reciter);
    var playing = !audio.paused && !audio.ended;
    el("psurah").textContent = cleanName(s.name) + " · " + rec.name;
    el("pmeta").textContent = "الآية " + an(st.ayah) + " من " + an(s.ayahs);
    el("bPlay").innerHTML = playing ? ICON.pause : ICON.play;
    el("bPlay").setAttribute("aria-label", playing ? "إيقاف" : "تشغيل");
    el("bRate").textContent = (st.rate === 1 ? "1" : String(st.rate)) + "×";
    var rb = document.querySelector('[data-act="resume"]');
    if (rb) rb.innerHTML = playing ? ICON.pause : ICON.play;
    document.querySelectorAll('[data-rec]').forEach(function (b) {
      var on = +b.getAttribute("data-rec") === st.reciter;
      b.classList.toggle("sel", on);
      var n = b.querySelector(".num");
      if (n) n.textContent = on ? "✓" : "♪";
    });
  }
  function paintTime() {
    var t = el("ptime");
    if (!t) return;
    var d = audio.duration || 0;
    t.textContent = fmt(audio.currentTime) + " / " + (d ? fmt(d) : "0:00");
  }

  /* ---------- toast ---------- */
  var tt;
  function toast(m) {
    var e = el("toast");
    if (!e) return;
    e.textContent = m;
    e.classList.add("show");
    clearTimeout(tt);
    tt = setTimeout(function () { e.classList.remove("show"); }, 2600);
  }

  /* ---------- settings sheet ---------- */
  function openSheet() {
    var sh = el("sheet");
    sh.hidden = false;
    document.querySelectorAll("#segTheme button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-theme-set") === st.theme);
    });
    document.querySelectorAll("#segSize button").forEach(function (b) {
      b.classList.toggle("on", b.getAttribute("data-size") === st.size);
    });
  }
  function closeSheet() { el("sheet").hidden = true; }

  function openNote() {
    var s = surahOf(st.surah), k = markKey(st.surah, st.ayah), cur = marks()[k] || {};
    var box = document.createElement("div");
    box.className = "sheet";
    box.id = "notesheet";
    box.innerHTML = '<div class="sheetbox">' +
      '<div class="sheethead"><b>علامة على ' + esc(cleanName(s.name)) + " · الآية " + an(st.ayah) + "</b>" +
      '<button class="iconbtn" data-note-close aria-label="إغلاق">' + ICON.close + "</button></div>" +
      '<textarea id="noteText" placeholder="ملاحظة شخصية (اختياري)…" rows="4"></textarea>' +
      '<div class="noterow"><button class="btn-gold" data-note-save>حفظ العلامة</button>' +
      (cur.k ? '<button class="btn-ghost" data-note-del>مسح العلامة</button>' : "") + "</div></div>";
    document.body.appendChild(box);
    var ta = box.querySelector("#noteText");
    ta.value = cur.n || "";
    ta.focus();
    box.addEventListener("click", function (e) {
      if (e.target === box || e.target.closest("[data-note-close]")) { box.remove(); return; }
      if (e.target.closest("[data-note-save]")) {
        var m = marks();
        m[k] = { n: ta.value.trim(), t: Date.now() };
        saveMarks(m);
        box.remove();
        render();
        toast("العلامة اتحفظت");
        return;
      }
      if (e.target.closest("[data-note-del]")) {
        var m2 = marks();
        delete m2[k];
        saveMarks(m2);
        box.remove();
        render();
        toast("العلامة اتمسحت");
      }
    });
  }

  /* ---------- events ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-act],[data-surah],[data-rec],[data-ayah],[data-goto],[data-theme-set],[data-size],[data-target],[data-jz]");
    if (!t) return;
    var act = t.getAttribute("data-act");
    if (act === "toggle" || act === "resume") {
      if (audio.paused) {
        if (!audio.src || audio.src.indexOf("/" + p3(st.surah)) < 0) playAyah(st.ayah, true);
        else { wantPlay = true; audio.play().catch(function () { wantPlay = false; paint(); }); }
      } else { wantPlay = false; audio.pause(); }
      return;
    }
    if (act === "home") return go("");
    if (act === "surahs") return go("surahs");
    if (act === "reciters") return go("reciters");
    if (act === "search") return go("search");
    if (act === "settings") return openSheet();
    var delEl = e.target.closest("[data-delmark]");
    if (delEl) {
      var mm = marks();
      delete mm[delEl.getAttribute("data-delmark")];
      saveMarks(mm);
      renderMarks();
      toast("العلامة اتمسحت");
      return;
    }
    if (act === "taf") { st.taf = !st.taf; save(); render(); if (st.taf) toast("التفسير الميسر"); return; }
    if (act === "tr") { st.tr = !st.tr; save(); render(); toast(st.tr ? "الترجمة الإنجليزية" : "الترجمة مقفولة"); return; }
    if (act === "share") return shareAyah();
    if (act === "dl") return downloadSurah();
    if (act === "mark") return openNote();
    if (t.hasAttribute && t.hasAttribute("data-target")) {
      st.target = +t.getAttribute("data-target");
      save();
      render();
      toast("وردك اليومي: " + an(st.target) + " آية");
      return;
    }
    if (act === "juz") return go("juz");
    if (t.hasAttribute && t.hasAttribute("data-jz")) { jzTab = t.getAttribute("data-jz"); renderJuz(); return; }
    if (act === "marks") return go("marks");
    if (t.hasAttribute("data-rec")) {
      st.reciter = +t.getAttribute("data-rec");
      save(); paint();
      var was = !audio.paused;
      if (audio.src) { playAyah(st.ayah, was); }
      toast("القارئ: " + reciterOf(st.reciter).name);
      return;
    }
    if (t.hasAttribute("data-surah")) {
      var sn = +t.getAttribute("data-surah"), sa = +(t.getAttribute("data-ayah") || 1);
      st.ayah = sa;
      go("s/" + sn);
      playAyah(sa, true);
      return;
    }
    if (t.hasAttribute("data-goto")) {
      var gs = +t.getAttribute("data-goto"), ga = +t.getAttribute("data-ayah");
      st.ayah = ga;
      go("s/" + gs);
      playAyah(ga, true);
      return;
    }
    if (t.hasAttribute("data-ayah") && t.classList.contains("ayah")) {
      playAyah(+t.getAttribute("data-ayah"), true);
      return;
    }
    if (!t.closest("#sheet")) return;
    if (t.hasAttribute("data-theme-set")) {
      st.theme = t.getAttribute("data-theme-set"); save(); openSheet(); document.body.dataset.theme = st.theme; return;
    }
    if (t.hasAttribute("data-size")) {
      st.size = t.getAttribute("data-size"); save(); openSheet(); document.body.dataset.font = st.size; return;
    }
  });

  el("bPlay").addEventListener("click", function () {
    if (audio.paused) {
      if (!audio.src) playAyah(st.ayah, true);
      else { wantPlay = true; audio.play().catch(function () { wantPlay = false; paint(); }); }
    } else { wantPlay = false; audio.pause(); }
  });
  el("bBack").addEventListener("click", function () {
    if (!audio.src) return playAyah(st.ayah, true);
    audio.currentTime = Math.max(0, audio.currentTime - 10);
  });
  el("bFwd").addEventListener("click", function () {
    if (!audio.src) return playAyah(st.ayah, true);
    if (audio.duration && audio.currentTime + 10 >= audio.duration - 0.3) playAyah(st.ayah + 1, true);
    else audio.currentTime = Math.min((audio.duration || 0) - 0.2, audio.currentTime + 10);
  });
  el("bRate").addEventListener("click", function () {
    var rates = [1, 1.25, 1.5, 0.75];
    var i = rates.indexOf(st.rate);
    st.rate = rates[(i + 1) % rates.length];
    audio.playbackRate = st.rate;
    save(); paint();
  });
  el("pline").addEventListener("click", function (e) {
    var r = el("pline").getBoundingClientRect();
    var frac = 1 - Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    var n = Math.max(1, Math.min(total(), Math.round(frac * total()) || 1));
    playAyah(n, !audio.paused);
  });
  var remInput = el("remTime");
  if (remInput) {
    remInput.value = st.rem || "";
    remInput.addEventListener("change", function () {
      st.rem = remInput.value || "";
      save();
      if (st.rem && "Notification" in window && Notification.permission === "default") {
        Notification.requestPermission().then(function (p) {
          toast(p === "granted" ? "التذكير شغال — هنبّهك وانت فاتح الموقع" : "هينبّهك جوه الموقع بس (الإشعارات مرفوضة)");
        }).catch(function () {});
      } else if (st.rem) {
        toast("التذكير الساعة " + st.rem);
      }
    });
  }
  var bm = el("bMarks");
  if (bm) bm.addEventListener("click", function () { closeSheet(); go("marks"); });
  el("bSheetClose").addEventListener("click", closeSheet);
  el("sheet").addEventListener("click", function (e) { if (e.target === el("sheet")) closeSheet(); });
  el("bPickReciter").addEventListener("click", function () { closeSheet(); go("reciters"); });
  window.addEventListener("hashchange", render);

  /* ---------- init ---------- */
  document.body.dataset.theme = st.theme;
  document.body.dataset.font = st.size;
  setInterval(function () { if (reminderDue()) fireReminder(); }, 60000);
  setTimeout(function () { if (reminderDue()) fireReminder(); }, 4000);
  if (!location.hash) location.hash = "#/";
  render();
})();
