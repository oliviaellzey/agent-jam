// Tiny local server for browser tests: serves site/ and runs the Strava function
// (unconfigured, like a site without Strava keys). Usage: startServer() → { url, close }.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from '../../netlify/functions/strava.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };

export function startServer(port = 0) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/strava/')) {
      const out = await handle(new Request(new URL(url.pathname + url.search, 'http://localhost'), { method: req.method }), { env: {} });
      res.writeHead(out.status, { 'content-type': 'application/json' });
      res.end(await out.text());
      return;
    }
    const file = path.join(ROOT, path.normalize(url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, () => resolve({ url: `http://localhost:${server.address().port}`, close: () => server.close() })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startServer(Number(process.env.PORT) || 8080).then(({ url }) => console.log(`Pulse running at ${url}`));
}
