// VidyaTrack Web Service Worker (Offline Caching + Smart Push Notifications)
const CACHE_NAME = "vidyatrack-web-v2.8.208";
const APP_SHELL_ASSETS = [
  "./",
  "./index.html",
  "./dashBoard.html",
  "./teacherPortal.html",
  "./parentsPortal.html",
  "./attendance.html",
  "./homework.html",
  "./students.html",
  "./money.html",
  "./exams.html",
  "./holidays.html",
  "./manifest.json",
  "./assets/styles.css",
  "./assets/firebase-config.js",
  "./assets/vidyatrack-core.js",
  "./assets/web-smart-alerts.js",
  "./assets/app_logo.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        APP_SHELL_ASSETS.map((url) =>
          fetch(url, { cache: "no-store" })
            .then((res) => (res && res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try {
    url = new URL(req.url);
  } catch (_) {
    return;
  }

  // Never cache Firebase Auth/RTDB or third-party dynamic API responses in SW cache
  if (
    url.origin !== self.location.origin ||
    url.pathname.endsWith(".json") ||
    url.hostname.includes("firebase") ||
    url.hostname.includes("googleapis.com")
  ) {
    return;
  }

  // Network-first for HTML navigation pages so updates arrive immediately while still working offline
  if (req.mode === "navigate" || url.pathname.endsWith(".html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  // Stale-while-revalidate for local static JS/CSS/image assets
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "SHOW_NOTIFICATION" && data.title) {
    event.waitUntil(
      self.registration.showNotification(String(data.title), {
        body: String(data.body || ""),
        icon: "./assets/app_logo.webp",
        badge: "./assets/app_logo.webp",
        tag: String(data.tag || "vidyatrack-smart-alert"),
        renotify: Boolean(data.renotify),
        data: { url: String(data.url || "./index.html") }
      })
    );
  }
});

self.addEventListener("push", (event) => {
  let payload = { title: "VidyaTrack सूचना", body: "नया विद्यालय अपडेट उपलब्ध है।", url: "./index.html", tag: "vt-push" };
  try {
    const parsed = event.data ? event.data.json() : null;
    if (parsed && typeof parsed === "object") {
      payload = { ...payload, ...parsed };
    }
  } catch (_) {
    try {
      const text = event.data ? event.data.text() : "";
      if (text) payload.body = text;
    } catch (_) {}
  }
  event.waitUntil(
    self.registration.showNotification(String(payload.title), {
      body: String(payload.body),
      icon: "./assets/app_logo.webp",
      badge: "./assets/app_logo.webp",
      tag: String(payload.tag || "vt-push"),
      data: { url: String(payload.url || "./index.html") }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = String(event.notification?.data?.url || "./index.html");
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.focus();
          if (client.url !== targetUrl && "navigate" in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
