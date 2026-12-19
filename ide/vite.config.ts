import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { CROSS_ORIGIN_ISOLATION_HEADERS } from './src/config/securityHeaders';

function missLogAutoExportPlugin(): Plugin {
  return {
    name: 'arche-miss-log-auto-export',
    configureServer(server) {
      server.middlewares.use('/__arche/miss-log', (req, res, next) => {
        if (req.method !== 'POST') return next();
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            const outPath = path.resolve(process.cwd(), 'forgiving-miss-log.json');
            fs.writeFileSync(outPath, JSON.stringify(parsed, null, 2), 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
          }
        });
      });

      server.middlewares.use('/__arche/error-report', (req, res, next) => {
        if (req.method !== 'POST') return next();
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          try {
            const entry = JSON.parse(body);
            const mdPath = path.resolve(process.cwd(), 'miss-report.md');
            const header = fs.existsSync(mdPath) ? '' : '# Error & Miss Report\n\n';
            const block = [
              `## ${entry.timestamp || new Date().toISOString()} — ${entry.signature || 'Unknown'}`,
              `- **Family**: ${entry.family || 'other'}`,
              `- **Reason**: ${entry.reason || 'Error'}`,
              '',
              '```python',
              entry.sanitisedSnippet || '',
              '```',
              '',
            ].join('\n');
            fs.appendFileSync(mdPath, `${header}${block}`, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: true }));
          } catch {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), missLogAutoExportPlugin()],
  server: {
    headers: CROSS_ORIGIN_ISOLATION_HEADERS,
  },
  preview: {
    headers: CROSS_ORIGIN_ISOLATION_HEADERS,
  },
  worker: {
    format: 'es',
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          codemirror: [
            '@codemirror/state',
            '@codemirror/view',
            '@codemirror/commands',
            '@codemirror/language',
            '@lezer/highlight',
          ],
        },
      },
    },
  },
});
