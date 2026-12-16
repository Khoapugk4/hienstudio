import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './api/index.js';

const PORT = 3000;

async function startServer(): Promise<void> {
  const app = createApiApp();

  // Mount Vite dev middleware or serve production dist/
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HIÊN STUDIO server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
