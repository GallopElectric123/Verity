import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { icons } from 'lucide';
import { z } from 'zod';
import { agentName } from '../agent/runner.mjs';
import { workflow } from '../agent/workflow.mjs';

function files() {
  const load = file => readFileSync(new URL(file, import.meta.url), 'utf8');
  const script = load('app.js');
  const iconPath = createRequire(import.meta.url).resolve('lucide');
  const license = readFileSync(resolve(dirname(iconPath), '../../LICENSE'), 'utf8');
  const symbols = [...new Set([...script.matchAll(/\b[A-Z][a-zA-Z0-9]*/g)].map(m => m[0]))]
    .filter(n => Object.hasOwn(icons, n))
    .map(n => '<symbol id="' + n + '" viewBox="0 0 24 24">' + icons[n].map(([tag, attrs]) =>
      '<' + tag + ' ' + Object.entries(attrs).map(([k, v]) => k + '="' + v + '"').join(' ') + '/>').join('') + '</symbol>').join('');
  return new Map([
    ['/', ['text/html', load('index.html').replace('<!--icons-->', () => symbols + '<!--\n' + license + '\n-->')]],
    ['/app.js', ['text/javascript', script]],
    ['/style.css', ['text/css', load('style.css')]],
    ['/mark.svg', ['image/svg+xml', load('mark.svg')]],
    ['/layers.svg', ['image/svg+xml', load('layers.svg')]],
  ]);
}

export function createWorkbench(model) {
  const assets = files();
  const dispatch = workflow(model);
  let active = 0;
  return createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort;
    const send = (code, body, type = 'application/json') => {
      res.writeHead(code, {
        'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
      });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    if (req.headers.host !== host) return send(403, { error: '仅允许本机访问' });
    const path = req.url.split('?')[0];
    if (req.method === 'GET' && assets.has(path)) {
      const [type, body] = assets.get(path);
      return send(200, body, type);
    }
    if (req.method === 'GET' && path === '/api/info') return send(200, { agent: agentName });
    if (req.method !== 'POST' || !/^\/api\/(plan|prepare|read|run|repair|approve|verify)$/.test(path)) return send(404, {});
    if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json') return send(403, {});
    if (active >= 4) return send(429, { error: '任务较多，请稍后重试。' });
    active++;
    const cancel = new AbortController();
    res.once('close', () => { if (!res.writableEnded) cancel.abort(); });
    try {
      let bytes = 0;
      const chunks = [];
      for await (const chunk of req) {
        if ((bytes += chunk.length) > 512 * 1024) throw new Error('请求过大，请精简资料。');
        chunks.push(chunk);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const result = await dispatch(path.slice(5), data, cancel.signal);
      send(200, result);
    } catch (err) {
      const detail = err instanceof z.ZodError ? '请检查输入格式或模型返回的字段 ' + err.issues[0].path.join('.')
        : err instanceof SyntaxError || err instanceof TypeError ? '输入不是有效的请求，请检查 JSON。' : err.message;
      if (!res.destroyed) send(400, { error: detail });
    } finally { active--; }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4178);
  createWorkbench().listen(port, '127.0.0.1', () => console.log('Verity  http://127.0.0.1:' + port));
}
