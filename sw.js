/* Penguh PWA — service worker.
   Estratégia:
   - HTML e manifesto: network-first (versão nova chega rápido),
     com fallback para o cache quando estiver offline.
   - Ícones e demais arquivos do app: cache-first, atualizando
     em segundo plano (stale-while-revalidate).
   Ao publicar uma versão nova, aumente o número do CACHE_NAME. */
const CACHE_NAME = "penguh-v1";
const APP_SHELL = [
    "./",
    "index.html",
    "stux.html",
    "manifest.webmanifest",
    "icon-192.png",
    "icon-512.png",
    "icon.svg"
];

self.addEventListener("install", (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            // Um arquivo faltando (ex.: ícone ainda não enviado)
            // não pode impedir o service worker de instalar.
            .then((cache) => Promise.allSettled(
                APP_SHELL.map((path) => cache.add(path))
            ))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => key !== CACHE_NAME)
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", (event) => {
    const { request } = event;
    if (request.method !== "GET") return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    const isDocument = request.mode === "navigate" ||
        request.destination === "document" ||
        url.pathname.endsWith(".webmanifest");

    if (isDocument) {
        event.respondWith(
            fetch(request)
                .then((response) => {
                    const copy = response.clone();
                    caches.open(CACHE_NAME)
                        .then((cache) => cache.put(request, copy));
                    return response;
                })
                .catch(async () => {
                    return (await caches.match(request, { ignoreSearch: true })) ||
                        caches.match("index.html");
                })
        );
        return;
    }

    event.respondWith(
        caches.match(request, { ignoreSearch: true }).then((cached) => {
            const network = fetch(request)
                .then((response) => {
                    if (response && response.ok) {
                        const copy = response.clone();
                        caches.open(CACHE_NAME)
                            .then((cache) => cache.put(request, copy));
                    }
                    return response;
                })
                .catch(() => cached);
            return cached || network;
        })
    );
});
