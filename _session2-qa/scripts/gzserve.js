// Scratchpad-only static server with gzip, to mimic a typical static host (e.g. GitHub Pages). Not part of the app.
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const ROOT = process.argv[2]; const PORT = Number(process.argv[3] || 8098);
const T = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); }
    const ext = path.extname(f); const h = { 'Content-Type': T[ext] || 'application/octet-stream', 'Cache-Control': 'max-age=600' };
    if (/text|svg|json/.test(h['Content-Type']) && /gzip/.test(req.headers['accept-encoding'] || '')) { h['Content-Encoding'] = 'gzip'; b = zlib.gzipSync(b); }
    res.writeHead(200, h); res.end(b); });
}).listen(PORT, '127.0.0.1');
