const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const NOT_FOUND_PAGE = path.join(ROOT_DIR, '404.html');

const BLOCKED_PATHS = /^\/(server\.js|package(-lock)?\.json|node_modules(\/|$)|\.)/i;

function createApp() {
  const app = express();

  app.disable('x-powered-by');

  // Prevent exposing server/package files or dotfiles over static HTTP
  app.use((req, res, next) => {
    if (BLOCKED_PATHS.test(req.path)) {
      return sendNotFound(res);
    }
    next();
  });

  // Live Macro Stock Pulse proxy (strictly allowlisted to 4 major market indices)
  const ALLOWED_MACRO_SYMBOLS = new Set(['^GSPC', '^IXIC', '^DJI', '^VIX']);
  app.get('/api/macro-quote', async (req, res) => {
    const symbol = String(req.query.symbol || '').trim();
    if (!ALLOWED_MACRO_SYMBOLS.has(symbol)) {
      return res.status(400).json({ error: 'Unsupported symbol' });
    }
    try {
      const yahooUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`;
      const upstream = await fetch(yahooUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: 'Upstream quote error' });
      }
      const data = await upstream.json();
      res.set('Cache-Control', 'public, max-age=30');
      return res.json(data);
    } catch (_err) {
      return res.status(502).json({ error: 'Failed to fetch quote' });
    }
  });

  // Route alias so /calculators.html and /calculators resolve cleanly to Quantitative Tools
  app.get(['/calculators', '/calculators.html'], (_req, res) => {
    res.sendFile(path.join(ROOT_DIR, 'ev-calculator.html'));
  });

  app.use(
    express.static(ROOT_DIR, {
      extensions: ['html'],
      index: 'index.html',
      dotfiles: 'ignore',
    })
  );

  app.use((_req, res) => {
    sendNotFound(res);
  });

  return app;
}

function sendNotFound(res) {
  if (fs.existsSync(NOT_FOUND_PAGE)) {
    return res.status(404).sendFile(NOT_FOUND_PAGE);
  }
  return res.status(404).send('Not Found');
}

if (require.main === module) {
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

module.exports = { createApp };
