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
