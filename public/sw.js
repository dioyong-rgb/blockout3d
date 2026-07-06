// 매우 단순한 오프라인 캐시 서비스 워커.
// Vite 빌드 산출물의 JS/CSS 파일명은 해시가 붙어 미리 알 수 없으므로,
// 정적 자산은 "요청이 들어올 때마다 캐시에 저장"하는 런타임 캐싱 방식을 쓴다.
// 별도 PWA 빌드 플러그인 없이 손으로 짠 최소 구현이며, 캐시 무효화 전략 등은 튜닝 대상이다.

const CACHE_NAME = 'blockout3d-cache-v1';
const PRECACHE_URLS = ['/', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // 외부 도메인 요청은 그대로 통과시킨다.

  if (request.mode === 'navigate') {
    // 문서 요청: 네트워크 우선 — 온라인일 땐 항상 최신 페이지, 오프라인일 땐 캐시된 앱 셸로 대체.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('/'))),
    );
    return;
  }

  // 정적 자산(JS/CSS/이미지 등): 캐시가 있으면 즉시 반환하고, 백그라운드로 최신 버전을 받아 캐시를 갱신한다.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    }),
  );
});
