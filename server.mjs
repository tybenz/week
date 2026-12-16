import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.PORT || 4173);
const files = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/planner.js': ['planner.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'], '/manifest.json': ['manifest.json', 'application/manifest+json'], '/logo.png': ['logo.png', 'image/png'] };
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const file = files[path] || (/^\/fonts\/[A-Za-z0-9-]+\.TTF$/.test(path) ? [path.slice(1), 'font/ttf'] : null);
  if (!file) { res.writeHead(404); res.end(); return; }
  try {
    const body = await readFile(new URL(file[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(500); res.end('Could not load prototype.'); }
}).listen(port, '0.0.0.0', () => console.log(`Weeksheet prototype: http://localhost:${port}`));
