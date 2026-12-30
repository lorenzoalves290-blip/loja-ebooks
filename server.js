const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.get('/health', (_req, res) => res.json({ ok: true, app: 'Biblioteca Digital' }));
app.get('/api/products', (_req, res) => {
  try {
    const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'products.json'), 'utf8'));
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ products });
  } catch (error) {
    console.error('Catalog error:', error.message);
    res.status(500).json({ error: 'Não foi possível carregar o catálogo.' });
  }
});
app.use(express.static(__dirname, { extensions: ['html'] }));
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.listen(PORT, '0.0.0.0', () => console.log('Biblioteca Digital listening on ' + PORT));
