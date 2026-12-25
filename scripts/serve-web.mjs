// Serves the exported web build in dist/. Every unknown path gets index.html, like a real host would.
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  process.env.WEB_DIR ?? 'dist',
);
const port = Number(process.env.PORT ?? 8090);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};

if (!existsSync(path.join(root, 'index.html'))) {
  console.error('There is no web build yet. Run "npm run build:demo" first.');
  process.exit(1);
}

// This only serves tests. In a real database they would create people and swipe for them.
const usesRealDatabase = readdirSync(root, { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .some((name) =>
    /https:\/\/[a-z]{20}\.supabase\.co/.test(readFileSync(path.join(root, name), 'utf8')),
  );
if (usesRealDatabase) {
  console.error('This build uses a real database. Run "npm run build:demo" first.');
  process.exit(1);
}

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  const file = path.normalize(path.join(root, decodeURIComponent(pathname)));
  const isFile = file.startsWith(root) && existsSync(file) && statSync(file).isFile();
  if (!isFile && path.extname(pathname)) {
    response.writeHead(404).end();
    return;
  }
  const target = isFile ? file : path.join(root, 'index.html');
  response.writeHead(200, {
    'content-type': TYPES[path.extname(target)] ?? 'application/octet-stream',
  });
  createReadStream(target).pipe(response);
}).listen(port, () => console.log(`Buildify is on http://localhost:${port}`));
