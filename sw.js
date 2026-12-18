/* DISCERE : fonctionnement hors-ligne.
   - La page et ses fichiers : réseau d'abord (toujours la dernière version), copie locale si pas de réseau.
   - Bibliothèques et polices (jsDelivr, Google Fonts) : copie locale d'abord, mise à jour en arrière-plan.
   - Les appels IA, la synchronisation et tout le reste ne passent jamais par le cache. */
/* À chaque publication : change ce numéro (v7 → v8…), c’est lui qui déclenche la bannière de mise à jour. */
const V = 'discere-v12';
const CDN = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
/* Fichiers essentiels : chacun est mis en cache séparément, un fichier absent n'empêche plus l'installation. */
const CORE = ['./revise.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon.ico', './favicon-32.png', './favicon-48.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {}))))
    /* Première installation : on active tout de suite. Mise à jour : on attend le choix de l'utilisateur (bannière). */
    .then(() => self.registration.active ? undefined : self.skipWaiting())
));
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

const keep = (req, res) => {
  if (res && (res.ok || res.type === 'opaque')) {
    const copy = res.clone(); /* avant toute attente : la réponse n'est pas encore lue */
    caches.open(V).then(c => c.put(req, copy)).catch(() => {});
  }
  return res;
};

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === location.origin;
  if (!same && !CDN.includes(u.hostname)) return;
  if (same) {
    e.respondWith(
      fetch(r).then(res => (r.mode === 'navigate' && res.status === 404)
        /* Page de démarrage introuvable (ancien raccourci, mauvaise adresse) : on ouvre l'appli au lieu d'une erreur 404. */
        ? caches.match('./revise.html').then(m => m || res)
        : keep(r, res)).catch(() =>
        caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match(self.registration.scope).then(x => x || caches.match('./revise.html')) : undefined) || Response.error())
      )
    );
  } else {
    e.respondWith(
      caches.match(r).then(m => {
        const net = fetch(r).then(res => keep(r, res)).catch(() => m);
        return m || net;
      })
    );
  }
});
