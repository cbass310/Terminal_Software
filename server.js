const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = __dirname;
const NOT_FOUND_PAGE = path.join(ROOT_DIR, '404.html');

const BLOCKED_PATHS = /^\/(server\.js|package(-lock)?\.json|node_modules(\/|$)|\.)/i;

const EARLY_EXT_GUARD_SCRIPT =
  '<script data-terminal-ext-guard="1">(function(){if(window.__terminalExtErrorGuardAttached)return;window.__terminalExtErrorGuardAttached=true;function isExt(e){if(!e)return false;var r=e.reason||e.error||e;var m=String((r&&typeof r===\'object\'?r.message:r)||e.message||\'\');var s=String((r&&typeof r===\'object\'?r.stack:\'\')||\'\');var f=String(e.filename||\'\');var c=f+\'\\n\'+m+\'\\n\'+s;return /(?:chrome-extension|moz-extension|safari-extension|safari-web-extension):\\/\\//i.test(c)||/failed to connect to metamask/i.test(c);}function guard(e){if(isExt(e)){if(e.preventDefault)e.preventDefault();if(e.stopImmediatePropagation)e.stopImmediatePropagation();}}window.addEventListener(\'unhandledrejection\',guard,true);window.addEventListener(\'error\',guard,true);})();</script>';

function injectEarlyExtensionGuard(html) {
  if (typeof html !== 'string' || html.includes('data-terminal-ext-guard="1"')) {
    return html;
  }
  return html.replace(/<head(\s[^>]*)?>/i, (match) => `${match}\n    ${EARLY_EXT_GUARD_SCRIPT}`);
}

function resolveServedHtmlFile(reqPath) {
  if (!reqPath || /^\/greenbar(\/|$)/i.test(reqPath)) return null;
  let cleanPath;
  try {
    cleanPath = decodeURIComponent(reqPath);
  } catch (_e) {
    return null;
  }
  if (cleanPath.includes('\0')) return null;

  const candidates = [];
  if (cleanPath === '/' || cleanPath.endsWith('/')) {
    candidates.push(path.join(ROOT_DIR, cleanPath, 'index.html'));
  } else if (/\.html$/i.test(cleanPath)) {
    candidates.push(path.join(ROOT_DIR, cleanPath));
  } else if (!path.extname(cleanPath)) {
    candidates.push(path.join(ROOT_DIR, `${cleanPath}.html`));
    candidates.push(path.join(ROOT_DIR, cleanPath, 'index.html'));
  }

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    if (!resolved.startsWith(ROOT_DIR + path.sep)) continue;
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    } catch (_e) {}
  }
  return null;
}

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

  // Route alias so /calculators resolves cleanly to Quantitative Tools
  app.get(['/calculators', '/calculators.html'], (_req, res) => {
    const html = fs.readFileSync(path.join(ROOT_DIR, 'calculators.html'), 'utf8');
    res.type('html').send(injectEarlyExtensionGuard(html));
  });

  // Inject early <head> guard on served HTML pages so third-party browser extension
  // errors (e.g., MetaMask inpage.js) are suppressed before external scripts load
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const htmlFile = resolveServedHtmlFile(req.path);
    if (!htmlFile) return next();
    try {
      const html = fs.readFileSync(htmlFile, 'utf8');
      res.type('html').send(injectEarlyExtensionGuard(html));
    } catch (_err) {
      next();
    }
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

module.exports = { createApp, injectEarlyExtensionGuard, resolveServedHtmlFile };
