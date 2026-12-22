/* DISCERE : fonctionnement hors-ligne.
   - La page, les bibliothèques (lib/) et les polices (fonts/) sont hébergées avec l'appli : réseau d'abord
     (toujours la dernière version), copie locale si pas de réseau. Plus aucun service tiers n'est contacté pour l'affichage.
   - Les appels IA, la synchronisation et tout le reste ne passent jamais par le cache.
   - Rappels de révision : lecture d'un petit état enregistré par la page (cache « discere-meta »). */
/* À chaque publication : change ce numéro (v7 → v8…), c’est lui qui déclenche la bannière de mise à jour. */
const V = 'discere-v1.10';
const META = 'discere-meta';
/* Fichiers essentiels : chacun est mis en cache séparément, un fichier absent n'empêche plus l'installation. */
const LIBS = ['lib/peerjs.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'lib/lucide.min.js', 'lib/katex/katex.min.js', 'lib/katex/auto-render.min.js', 'lib/katex/katex.min.css'];
const KATEX_FONTS = ['AMS-Regular', 'Caligraphic-Bold', 'Caligraphic-Regular', 'Fraktur-Bold', 'Fraktur-Regular', 'Main-Bold', 'Main-BoldItalic', 'Main-Italic', 'Main-Regular', 'Math-BoldItalic', 'Math-Italic', 'SansSerif-Bold', 'SansSerif-Italic', 'SansSerif-Regular', 'Script-Regular', 'Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular', 'Typewriter-Regular'].map(n => 'lib/katex/fonts/KaTeX_' + n + '.woff2');
const FONTS = ['fonts/fonts.css', 'fonts/atkinson-hyperlegible-latin-400-normal.woff2', 'fonts/atkinson-hyperlegible-latin-700-normal.woff2', 'fonts/bricolage-grotesque-latin-400-normal.woff2', 'fonts/bricolage-grotesque-latin-600-normal.woff2', 'fonts/bricolage-grotesque-latin-800-normal.woff2', 'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-600-normal.woff2', 'fonts/inter-latin-700-normal.woff2', 'fonts/inter-latin-800-normal.woff2', 'fonts/lexend-latin-400-normal.woff2', 'fonts/lexend-latin-600-normal.woff2', 'fonts/lexend-latin-700-normal.woff2', 'fonts/lexend-latin-800-normal.woff2', 'fonts/nunito-latin-400-normal.woff2', 'fonts/nunito-latin-600-normal.woff2', 'fonts/nunito-latin-700-normal.woff2', 'fonts/nunito-latin-800-normal.woff2', 'fonts/playfair-display-latin-400-normal.woff2', 'fonts/source-serif-4-latin-400-normal.woff2', 'fonts/source-serif-4-latin-600-normal.woff2', 'fonts/source-serif-4-latin-700-normal.woff2', 'fonts/source-serif-4-latin-800-normal.woff2'];
const CORE = ['./revise.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon.ico', './favicon-32.png', './favicon-48.png', ...LIBS, ...KATEX_FONTS, ...FONTS].map(u => u.startsWith('./') ? u : './' + u);

self.addEventListener('install', e => e.waitUntil(
  caches.open(V).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => caches.match(u).then(m => m && c.put(u, m)).catch(() => {})))))
    /* Première installation : on active tout de suite. Mise à jour : on attend le choix de l'utilisateur (bannière). */
    .then(() => self.registration.active ? undefined : self.skipWaiting())
));
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('discere-') && k !== V && k !== META).map(k => caches.delete(k)))).then(() => self.clients.claim())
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
  if (!same) return;
  const net = fetch(r).then(res => (r.mode === 'navigate' && res.status === 404)
    /* Page de démarrage introuvable (ancien raccourci, mauvaise adresse) : on ouvre l'appli au lieu d'une erreur 404. */
    ? caches.match('./revise.html').then(m => m || res)
    : keep(r, res));
  const local = () => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match(self.registration.scope).then(x => x || caches.match('./revise.html')) : undefined));
  /* Réseau très lent : après 4 s, on sert la copie locale s'il y en a une. */
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(local).then(m => m || net);
  e.waitUntil(net.then(() => {}, () => {}));
  e.respondWith(Promise.race([net, slow]).catch(() => local().then(m => m || Response.error())));
});

/* ---- Rappel de révision (Chrome, appli installée : synchronisation périodique en arrière-plan) ---- */
const p2 = n => String(n).padStart(2, '0');
async function rappel() {
  const c = await caches.open(META), r = await c.match('./__rappel');
  if (!r) return;
  const m = await r.json(), d = new Date();
  const today = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  if (!m.on || m.last === today || (p2(d.getHours()) + ':' + p2(d.getMinutes())) < m.t) return;
  if (!(m.n > 0 || (m.next && m.next <= Date.now()))) return;
  const w = await self.clients.matchAll({ type: 'window' });
  if (w.some(x => x.visibilityState === 'visible')) return; /* déjà dans l'appli */
  await self.registration.showNotification('DISCERE', { body: 'Des cartes t\u2019attendent : une petite session ?', icon: 'icon-192.png', badge: 'favicon-48.png', tag: 'discere-rappel', lang: 'fr' });
  m.last = today;
  await c.put('./__rappel', new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } }));
}
self.addEventListener('periodicsync', e => { if (e.tag === 'discere-rappel') e.waitUntil(rappel().catch(() => {})); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cl => {
    const w = cl.find(x => x.url.startsWith(self.registration.scope) && 'focus' in x); /* pas une autre appli du même site */
    return w ? w.focus() : self.clients.openWindow(self.registration.scope);
  }));
});
