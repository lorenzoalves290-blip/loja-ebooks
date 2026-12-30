const express = require('express');
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'apis.json');
const ADMIN_TOKEN = process.env.API_ADMIN_TOKEN || '';
app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));

const DEFAULT_APIS = [
  { id: 'api-openlib', name: 'Open Library', type: 'books', method: 'GET', endpoint: 'https://openlibrary.org/search.json?q={query}&limit=5', header: '', apiKey: '', param: '', active: true },
  { id: 'api-google', name: 'Google Books', type: 'books', method: 'GET', endpoint: 'https://www.googleapis.com/books/v1/volumes?q={query}&maxResults=5', header: '', apiKey: '', param: 'key', active: true }
];
function ensureStore() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_APIS, null, 2), { mode: 0o600 });
}
function readStore() { ensureStore(); return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
function writeStore(items) {
  ensureStore();
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DATA_FILE);
}
function publicApi(a) { const { apiKey, ...safe } = a; return { ...safe, hasKey: Boolean(apiKey) }; }
function safeEqual(a, b) {
  const aa = Buffer.from(String(a || '')), bb = Buffer.from(String(b || ''));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
}
function requireAdmin(req, res, next) {
  if (!ADMIN_TOKEN) return res.status(503).json({ error: 'Configure API_ADMIN_TOKEN nas variáveis de ambiente do servidor.' });
  if (!safeEqual(req.get('x-admin-token'), ADMIN_TOKEN)) return res.status(401).json({ error: 'Token administrativo inválido.' });
  next();
}
function validApi(input) {
  if (!input || typeof input !== 'object') return 'Dados inválidos.';
  if (!String(input.name || '').trim() || String(input.name).length > 100) return 'Informe um nome de até 100 caracteres.';
  if (!['GET', 'POST'].includes(input.method)) return 'Método permitido: GET ou POST.';
  if (!['books', 'payment', 'ai', 'custom'].includes(input.type)) return 'Categoria inválida.';
  try { const u = new URL(input.endpoint); if (u.protocol !== 'https:' || u.username || u.password) return 'Use endpoint HTTPS sem credenciais na URL.'; }
  catch { return 'URL do endpoint inválida.'; }
  if (input.header && !/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,80}$/.test(input.header)) return 'Nome de header inválido.';
  if (input.param && !/^[A-Za-z0-9_.-]{1,80}$/.test(input.param)) return 'Nome do parâmetro inválido.';
  if (String(input.apiKey || '').length > 4096) return 'A chave é muito longa.';
  return null;
}
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const p = ip.split('.').map(Number);
    return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || p[0] >= 224;
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase();
    return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80:');
  }
  return true;
}
async function publicHttps(raw) {
  const u = new URL(raw);
  if (u.protocol !== 'https:' || u.username || u.password) throw Error('Use endpoint HTTPS sem credenciais na URL.');
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) throw Error('Host local bloqueado.');
  if (net.isIP(host)) { if (privateIp(host)) throw Error('Endereço privado bloqueado.'); }
  else {
    const addresses = await dns.lookup(host, { all: true, verbatim: true });
    if (!addresses.length || addresses.some(x => privateIp(x.address))) throw Error('Domínio resolve para endereço privado.');
  }
  return u;
}

app.get('/health', (_req, res) => res.json({ ok: true, service: 'Biblioteca Digital', timestamp: new Date().toISOString() }));
app.get('/api/products', (_req, res) => {
  try {
    const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ products });
  } catch (e) { console.error(e.message); res.status(500).json({ error: 'Não foi possível carregar o catálogo.' }); }
});

app.get('/api/integrations', requireAdmin, (_req, res) => res.json({ integrations: readStore().map(publicApi) }));
app.post('/api/integrations', requireAdmin, (req, res) => {
  const err = validApi(req.body); if (err) return res.status(400).json({ error: err });
  const items = readStore();
  const item = { id: crypto.randomUUID(), name: String(req.body.name).trim(), type: req.body.type, method: req.body.method, endpoint: String(req.body.endpoint).trim(), header: String(req.body.header || '').trim(), apiKey: String(req.body.apiKey || ''), param: String(req.body.param || '').trim(), active: true, createdAt: new Date().toISOString() };
  items.unshift(item); writeStore(items); res.status(201).json({ integration: publicApi(item) });
});
app.put('/api/integrations/:id', requireAdmin, (req, res) => {
  const items = readStore(), i = items.findIndex(x => x.id === req.params.id);
  if (i < 0) return res.status(404).json({ error: 'Integração não encontrada.' });
  const err = validApi(req.body); if (err) return res.status(400).json({ error: err });
  const old = items[i];
  items[i] = { ...old, name: String(req.body.name).trim(), type: req.body.type, method: req.body.method, endpoint: String(req.body.endpoint).trim(), header: String(req.body.header || '').trim(), param: String(req.body.param || '').trim(), apiKey: req.body.apiKey ? String(req.body.apiKey) : old.apiKey };
  writeStore(items); res.json({ integration: publicApi(items[i]) });
});
app.patch('/api/integrations/:id', requireAdmin, (req, res) => {
  const items = readStore(), item = items.find(x => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Integração não encontrada.' });
  item.active = Boolean(req.body.active); writeStore(items); res.json({ integration: publicApi(item) });
});
app.delete('/api/integrations/:id', requireAdmin, (req, res) => {
  const items = readStore(), next = items.filter(x => x.id !== req.params.id);
  if (next.length === items.length) return res.status(404).json({ error: 'Integração não encontrada.' });
  writeStore(next); res.json({ ok: true });
});
app.post('/api/integrations/:id/test', requireAdmin, async (req, res) => {
  const item = readStore().find(x => x.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Integração não encontrada.' });
  if (!item.active) return res.status(409).json({ error: 'Integração desativada.' });
  const query = String(req.body.query || 'tecnologia').slice(0, 200);
  try {
    const url = await publicHttps(item.endpoint.replaceAll('{query}', encodeURIComponent(query)));
    if (item.param && item.apiKey) url.searchParams.set(item.param, item.apiKey);
    const headers = { Accept: 'application/json' };
    if (item.header && item.apiKey) headers[item.header] = item.apiKey;
    const options = { method: item.method, headers, redirect: 'manual', signal: AbortSignal.timeout(15000) };
    if (item.method === 'POST') { headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(req.body.body && typeof req.body.body === 'object' ? req.body.body : { query }); }
    const started = Date.now(), response = await fetch(url, options);
    if (response.status >= 300 && response.status < 400) return res.status(400).json({ error: 'Redirecionamento bloqueado. Use a URL HTTPS final.' });
    const raw = await response.text(); let data;
    try { data = JSON.parse(raw); } catch { data = raw.slice(0, 12000); }
    res.json({ ok: response.ok, status: response.status, statusText: response.statusText, durationMs: Date.now() - started, data });
  } catch (e) { res.status(400).json({ error: e.name === 'TimeoutError' ? 'Tempo limite de 15 segundos excedido.' : e.message || 'Falha ao testar API.' }); }
});

// Impede que arquivos internos e segredos sejam servidos como conteúdo estático.
app.use((req, res, next) => {
  if (/^\/(?:server\.js|package\.json|README\.md|\.env|data)(?:\/|$)/i.test(req.path)) return res.sendStatus(404);
  next();
});
app.use(express.static(__dirname, { extensions: ['html'] }));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.listen(PORT, '0.0.0.0', () => console.log('Biblioteca Digital ativa na porta ' + PORT));
