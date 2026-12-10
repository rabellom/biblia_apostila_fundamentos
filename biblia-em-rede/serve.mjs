import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./dist/', import.meta.url));
const privateRoot = fileURLToPath(new URL('../biblia-fontes/local-editions/', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.ttf': 'font/ttf' };
const port = Number(process.argv[2] || 4173);

createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const localData = pathname.match(/^\/data\/((?:(?:index|search)\/(?:ara|arc|naa)|(?:alignment|ara|arc|naa)\/[1-3]?[A-Za-z]+)\.json)$/);
    const base = localData ? privateRoot : root;
    const path = localData ? resolve(base, localData[1]) : resolve(base, `.${pathname === '/' ? '/index.html' : pathname}`);
    const withinRoot = relative(base, path);
    if (!withinRoot || withinRoot === '..' || withinRoot.startsWith(`..${sep}`) || !types[extname(path)]) {
      response.writeHead(404).end();
      return;
    }
    const file = await stat(path);
    if (!file.isFile()) { response.writeHead(404).end(); return; }
    response.writeHead(200, { 'Content-Type': types[extname(path)], 'Content-Length': file.size });
    if (request.method === 'HEAD') response.end();
    else createReadStream(path).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Local: http://127.0.0.1:${port}/`));
