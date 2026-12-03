const V='rx-v6';
const FILES=["./", "NotoSansArabic.ttf", "app.js", "ara.traineddata.gz", "eng.traineddata.gz", "icon-192.png", "icon-512.png", "index.html", "manifest.webmanifest", "pdf.min.js", "pdf.worker.min.js", "receipt.js", "style.css", "tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract.min.js", "worker.min.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)))});
