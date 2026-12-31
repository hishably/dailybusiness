// Daily Business — keeps the app itself (this website's own files) on the device, so that it opens
// without internet. It never touches the calls to Google or to the server: those go straight out.
// tools/build_web.py writes this file into the website folder and stamps it with the version of the page.
var VERSION = '85b951bfdd02';
var SHELL = 'db-shell-' + VERSION, FONTS = 'db-fonts-1';
var FILES = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icons/icon-32.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
             'about.html', 'privacy.html', 'zxing.min.js'];        // the barcode reader for browsers that have none of their own (kept, so the scanner also works offline)

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return Promise.all(FILES.map(function (u) { return c.add(new Request(u, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('db-shell-') === 0 && k !== SHELL; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function fromDevice(req) {
  return caches.match(req, { ignoreSearch: true }).then(function (hit) {
    return hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined);
  });
}
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.origin === self.location.origin) {
    // The app's own files: from the network while there is one (so a new version arrives by itself),
    // from the device when there is none — or when the network does not answer within a few seconds.
    e.respondWith(new Promise(function (done) {
      var settled = false;
      function give(r) { if (!settled && r) { settled = true; done(r); } }
      var slow = setTimeout(function () { fromDevice(req).then(give); }, 4000);
      fetch(req).then(function (res) {
        clearTimeout(slow);
        if (res && res.ok) { var copy = res.clone(); caches.open(SHELL).then(function (c) { c.put(req, copy); }); give(res); }
        else fromDevice(req).then(function (hit) { give(hit || res); });
      }, function () {
        clearTimeout(slow);
        fromDevice(req).then(function (hit) { give(hit || Response.error()); });
      });
    }));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {      // the Bangla typeface: fetched once, then kept
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        return new Promise(function (done) {                      // (a page must not wait long for a typeface on a line that does not answer)
          var late = setTimeout(function () { done(Response.error()); }, 3000);
          fetch(req).then(function (res) { clearTimeout(late); if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); done(res); },
                          function () { clearTimeout(late); done(Response.error()); });
        });
      });
    }));
  }
});
