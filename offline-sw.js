const scope = new URL(self.registration.scope);
const prefix = 'morven-offline-' + scope.pathname + ':';
const cacheName = prefix + 'v2';
const cdn = 'https://cdn.jsdelivr.net/gh/ray228060-sudo/morven-christmas-shared@main/';
const storyFiles = [
  'index.html', 'tree-scene-gesture.js', 'tree-fallback.js', 'offline-setup.js',
  'altay-aurora.jpg', 'altay-aurora-wide.jpg', 'letter-altay.jpg', 'letter-altay-wide.jpg',
  'signature-brush.png', 'heat-waves.mp3', 'manifest.webmanifest',
  'icon-180.png', 'icon-192.png', 'icon-512.png'
].map(path => new URL(path, scope).href);
const storyURLs = new Set(storyFiles);
const wasmNames = ['vision_wasm_internal', 'vision_wasm_nosimd_internal'];
const gestureURLs = new Set([
  'vision-0.10.3.js', 'hand_landmarker.task',
  ...wasmNames.flatMap(name => [name + '.js', name + '.wasm'])
].map(path => cdn + path));

async function cacheStory() {
  const cache = await caches.open(cacheName);
  await cache.addAll(storyFiles.map(url => new Request(url, {cache: 'reload'})));
}

self.addEventListener('install', event => event.waitUntil(cacheStory().then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)));
  await self.clients.claim();
})()));

async function mediaRange(response, range) {
  const blob = await response.blob();
  const length = blob.size;
  const parsed = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const invalid = () => new Response(null, {
    status: 416, headers: {'Content-Range': 'bytes */' + length, 'Accept-Ranges': 'bytes'}
  });
  if (!parsed || length === 0 || (!parsed[1] && !parsed[2])) return invalid();
  const first = parsed[1] ? Number(parsed[1]) : Math.max(0, length - Number(parsed[2]));
  const last = parsed[1] && parsed[2] ? Math.min(length - 1, Number(parsed[2])) : length - 1;
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first > last || first >= length) {
    return invalid();
  }
  const mediaType = response.headers.get('Content-Type') || 'audio/mpeg';
  return new Response(blob.slice(first, last + 1, mediaType), {
    status: 206,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Type': mediaType,
      'Content-Length': String(last - first + 1),
      'Content-Range': 'bytes ' + first + '-' + last + '/' + length
    }
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const clean = url.origin + url.pathname;
  const navigation = request.mode === 'navigate' &&
    (clean === scope.href || clean === new URL('index.html', scope).href);
  const key = navigation ? new URL('index.html', scope).href : clean;
  if (!storyURLs.has(key) && !gestureURLs.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const hit = await cache.match(key);
    if (hit) {
      const range = request.headers.get('Range');
      if (range && key.endsWith('/heat-waves.mp3')) return mediaRange(hit, range);
      return hit;
    }
    return fetch(request);
  })());
});

self.addEventListener('message', event => {
  const {type, simd} = event.data || {};
  const port = event.ports[0];
  if (!port || !['story-status', 'save-story', 'save-gesture'].includes(type)) return;
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(cacheName);
      if (type === 'save-story') await cacheStory();
      if (type === 'story-status' || type === 'save-story') {
        const available = await Promise.all(storyFiles.map(url => cache.match(url)));
        port.postMessage({ok: available.every(Boolean)});
      } else {
        const wasm = simd === true ? wasmNames[0] : wasmNames[1];
        const paths = ['vision-0.10.3.js', 'hand_landmarker.task', wasm + '.js', wasm + '.wasm'];
        const missing = [];
        for (const path of paths) {
          const url = cdn + path;
          if (!(await cache.match(url))) missing.push(new Request(url, {mode: 'cors', credentials: 'omit'}));
        }
        if (missing.length) await cache.addAll(missing);
        port.postMessage({ok: true});
      }
    } catch {
      port.postMessage({ok: false});
    }
  })());
});
