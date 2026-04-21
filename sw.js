const CACHE_NAME = "offline-arcade-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./test.html",
  "./manifest.webmanifest",
  "./README.md",
  "./css/styles.css",
  "./js/core.js",
  "./js/storage.js",
  "./js/audio.js",
  "./js/ui.js",
  "./js/app.js",
  "./js/tests.js",
  "./js/games/snake.js",
  "./js/games/chess.js",
  "./js/games/checkers.js",
  "./js/games/racing.js",
  "./js/games/blockstacker.js",
  "./js/games/pong.js",
  "./js/games/breakout.js",
  "./js/games/minesweeper.js",
  "./js/games/connectfour.js",
  "./js/games/reversi.js",
  "./assets/icon-192.png",
  "./assets/icon-512.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) {
          return caches.delete(key);
        }
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") {
    return;
  }
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then(function (response) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(event.request, clone);
        });
        return response;
      }).catch(function () {
        return caches.match("./index.html");
      });
    })
  );
});
