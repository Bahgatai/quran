/* قرءان.com — service worker: قشرة التطبيق + نص السور + الآيات المسموعة */
var V = "quran-v2-1";
var SHELL = ["./", "./index.html", "./app.css", "./app.js", "./data.js", "./ayat.js", "./juz.js", "./hizb.js", "./sources.js", "./icon.svg", "./manifest.webmanifest"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(V).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(new Request(u, { cache: "reload" })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== V; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);

  // نص القرآن والتفسير: الشبكة أولاً ثم الكاش
  if (url.hostname === "api.alquran.cloud") {
    e.respondWith(
      fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(V).then(function (c) { c.put(req, cp); });
        return r;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }

  // التلاوات: الكاش أولاً ثم الشبكة (وتخزين ما يُسمع)
  if (url.hostname === "everyayah.com") {
    e.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (r) {
          if (r.ok && r.status === 200) {
            var cp = r.clone();
            caches.open(V).then(function (c) { c.put(req, cp); });
          }
          return r;
        });
      })
    );
    return;
  }

  // الخطوط: كاش أولاً
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(V).then(function (c) { c.put(req, cp); });
        return r;
      });
    }));
    return;
  }

  // قشرة التطبيق: الشبكة أولاً ثم الكاش (عشان التحديثات توصل)
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req).then(function (r) {
        var cp = r.clone();
        caches.open(V).then(function (c) { c.put(req, cp); });
        return r;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match("./index.html"); });
      })
    );
  }
});
