import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Vite가 기본 차단하는 모든 OS 시스템 환경변수를 명시적으로 로드
  const env = loadEnv(mode, process.cwd(), '');

  // 로컬 dev 서버에서 Cloudflare Pages Function(/public-api)과 동일하게 동작하는 미들웨어
  const localPublicApiPlugin = {
    name: 'local-public-api-proxy',
    configureServer(server) {
      server.middlewares.use('/public-api', async (req, res) => {
        try {
          const { onRequestGet } = await import('./functions/public-api.js');
          const fullUrl = `http://localhost:5173/public-api${req.url || ''}`;
          const webReq = new Request(fullUrl, { method: 'GET' });
          const webRes = await onRequestGet({
            request: webReq,
            env: { DATA_GO_KR_API_KEY: env.DATA_GO_KR_API_KEY || '' },
            waitUntil: () => {}
          });
          res.statusCode = webRes.status;
          webRes.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await webRes.text());
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: err?.message || 'Local public-api error' }));
        }
      });
    }
  };

  return {
    plugins: [react(), localPublicApiPlugin],
    define: {
      '__SUPABASE_URL__': JSON.stringify(env.SUPABASE_URL || '__SUPABASE_URL__'),
      '__SUPABASE_KEY__': JSON.stringify(env.SUPABASE_KEY || '__SUPABASE_KEY__'),
      '__SECURITY_KEY__': JSON.stringify(env.SECURITY_KEY || '__SECURITY_KEY__'),
    },
    server: {
      proxy: {
        '/toss-api': {
          target: 'https://openapi.tossinvest.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/toss-api/, ''),
          secure: true
        }
      }
    },
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('scheduler')) {
                return 'vendor-react';
              }
              if (id.includes('chart.js') || id.includes('chartjs-') || id.includes('hammerjs')) {
                return 'vendor-charts';
              }
              if (id.includes('jspdf') || id.includes('html2canvas')) {
                return 'vendor-pdf';
              }
              if (id.includes('@supabase')) {
                return 'vendor-supabase';
              }
              return 'vendor-utils';
            }
            if (id.includes('/src/data/')) {
              return 'app-static-data';
            }
          }
        }
      }
    }
  };
});
