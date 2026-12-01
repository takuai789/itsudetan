// いつでたん Service Worker
// 自動アップデート対応版。
// - HTML/JS本体（index.html）もキャッシュ優先で、開いた瞬間に表示する（電波待ちのタイムラグをなくす）
//   新しい版は「新SWのインストール時」に取りに行き、更新バナー→タップで切りかわる
// - アイコン等の静的アセットはキャッシュ優先（速さ重視）
// CACHE の数字を上げるたびに「新しいバージョン」として検知される。
// リリース時は index.html の APP_VERSION と必ずセットで上げること。
const CACHE = 'itsudetan-v1-6-0';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
];

self.addEventListener('install', (e) => {
  // skipWaiting はしない。新SWは待機し、ユーザーが「更新」を押したら有効化する。
  // HTTPキャッシュの古い版をつかまないよう、必ずサーバーから取り直す
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ページから「すぐ有効化して」と言われたら待機を解除
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 天気・地域検索のAPIはキャッシュせず、そのまま通信する
  if (url.hostname.endsWith('open-meteo.com')) return;

  // 別オリジン（Google Fonts等）: ネットワーク優先・失敗時キャッシュ
  if (url.origin !== location.origin) {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // HTMLナビゲーション（index.html / ルート）: キャッシュ優先ですぐ出す。無ければ取りに行く
  const isHTML = req.mode === 'navigate'
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('index.html');
  if (isHTML) {
    e.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy));
        return res;
      }))
    );
    return;
  }

  // その他の同一オリジン（アイコン等）: キャッシュ優先・無ければ取得
  e.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(req, copy));
      return res;
    }))
  );
});
