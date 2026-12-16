const CACHE_NAME = 'campuspulse-pwa-v2.9.2';
const CORE_ASSETS = [
  './',
  './index.html',
  './terms.html',
  './manifest.webmanifest',
  './styles/app.css',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.png',
  './js/main.js',
  './js/icons.js',
  './js/data/store.js',
  './js/domain/models.js',
  './js/domain/dateUtils.js',
  './js/domain/passwordHasher.js',
  './js/domain/attendanceCalculator.js',
  './js/domain/holidaySyncService.js',
  './js/domain/timetableImporter.js',
  './js/domain/accountBackup.js',
  './js/domain/supabaseClient.js',
  './js/domain/exportUtils.js',
  './js/ui/components.js',
  './js/ui/loginView.js',
  './js/ui/dashboardView.js',
  './js/ui/subjectsView.js',
  './js/ui/subjectDetailView.js',
  './js/ui/calendarView.js',
  './js/ui/timetableImportView.js',
  './js/ui/weeklyTimetableView.js',
  './js/ui/profileView.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) {
    // External holiday sync fetches network-first
    return;
  }
  if (url.pathname.endsWith('/version.json')) {
    return;
  }
  // Network-first for same-origin app assets so reloads pick up updates immediately while offline fallback still works
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
