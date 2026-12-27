const CACHE_PREFIX = "sketch-to-projector-";
const CACHE_NAME = `${CACHE_PREFIX}__BUILD_REVISION__`;
const APP_SHELL = /* __APP_SHELL__ */ [];
const SCOPE = new URL(self.registration.scope);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(
          APP_SHELL.map((url) => new Request(url, { cache: "reload" })),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== SCOPE.origin) return;

  // All studio navigation uses the same shell, including the mock query.
  const asset =
    request.mode === "navigate" && url.pathname === SCOPE.pathname
      ? new URL("index.html", SCOPE)
      : request;
  event.respondWith(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => (await cache.match(asset)) ?? fetch(request)),
  );
});
