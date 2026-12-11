import { createServer } from 'node:http';
import { readdir, readFile } from 'node:fs/promises';

const port = Number(process.env.PORT ?? '8087');
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('PORT must be between 1024 and 65535.');
const host = '127.0.0.1:' + port;
const assets = new Map();
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript',
  pdf: 'application/pdf', bcmap: 'application/octet-stream', pfb: 'application/octet-stream', ttf: 'font/ttf' };
function register(route, path) { assets.set(route, new URL(path, import.meta.url)); }
for (const name of ['index.html', 'style.css', 'app.js', 'model.js', 'pdf.js']) register('/' + name, './public/' + name);
register('/', './public/index.html');
register('/sample.pdf', './examples/pier-watch.pdf');
for (const name of ['pdf.mjs', 'pdf.worker.mjs', 'pdf.renderer.mjs']) register('/engine/' + name, './node_modules/pdfjs-dist/build/' + name);
for (const [route, directory] of [['fonts', 'standard_fonts'], ['cmaps', 'cmaps']]) {
  const path = './node_modules/pdfjs-dist/' + directory + '/';
  for (const name of await readdir(new URL(path, import.meta.url))) {
    if (/^[a-zA-Z0-9_.-]+\.(ttf|pfb|bcmap)$/.test(name)) register('/engine/' + route + '/' + name, path + name);
  }
}
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; worker-src 'self'; font-src 'self' blob: data:; img-src 'self' blob: data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'";
createServer(async (request, response) => {
  response.setHeader('Content-Security-Policy', policy);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Cache-Control', 'no-store');
  if (request.headers.host !== host) return response.writeHead(421).end();
  if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405, { Allow: 'GET, HEAD' }).end();
  const file = assets.get(request.url?.split('?')[0]);
  if (!file) return response.writeHead(404).end();
  try {
    const bytes = await readFile(file);
    const extension = file.pathname.split('.').at(-1);
    response.writeHead(200, { 'Content-Type': types[extension], 'Content-Length': bytes.length });
    response.end(request.method === 'HEAD' ? undefined : bytes);
  } catch { response.writeHead(404).end(); }
}).listen(port, '127.0.0.1', () => console.log('Readstile listens at http://' + host));
