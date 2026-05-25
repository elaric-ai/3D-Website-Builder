import { cloudflareDevProxyVitePlugin as remixCloudflareDevProxy, vitePlugin as remixVitePlugin } from '@remix-run/dev';
import UnoCSS from 'unocss/vite';
import { defineConfig, type ViteDevServer } from 'vite';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
import { optimizeCssModules } from 'vite-plugin-optimize-css-modules';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig((config) => {
  return {
    optimizeDeps: {
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
    },
    build: {
      target: 'esnext',
      rollupOptions: {
        external: [
          'stream', 'util', 'crypto', 'istextorbinary',
          'fs', 'path', 'zlib', 'os', 'events', 'http', 'https', 'net', 'tls', 'child_process',
          'tar', 'path-scurry', 'glob',
          'puppeteer', 'sharp',
          // node: prefixed variants
          /^node:/,
        ],
      },
    },
    resolve: {
      alias: {
        crypto: 'crypto-browserify',
        events: 'events',
        path: 'path-browserify',
      },
    },
    server: {
      // Increase header size limit for development
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin',
      },
      // Increase max header size
      hmr: {
        clientPort: 5173,
      },
      // Allow E2B and other remote hosts
      allowedHosts: [
        'localhost',
        '127.0.0.1',
        '0.0.0.0',
        '169.254.0.21',
        '.e2b.app',
        '.webcontainer-api.io',
        '.local-corp.webcontainer-api.io',
      ],
      // IMPORTANT: Configure static file serving for public/ folder
      // This ensures files uploaded to public/ are served correctly
      fs: {
        allow: ['public', '.'],
      },
      // Watch public folder for changes
      watch: {
        ignored: ['**/node_modules/**', '**/.git/**'],
      },
    },
    plugins: [
      nodePolyfills({
        protocolImports: false,
        include: ['buffer', 'crypto', 'events', 'path'],
        globals: {
          Buffer: true,
          global: true,
          process: true,
        },
      }),
      config.mode !== 'test' && remixCloudflareDevProxy(),
      remixVitePlugin({
        future: {
          v3_fetcherPersist: true,
          v3_relativeSplatPath: true,
          v3_throwAbortReason: true,
        },
      }),
      UnoCSS(),
      tsconfigPaths(),
      chrome129IssuePlugin(),
      config.mode === 'production' && optimizeCssModules({ apply: 'build' }),
    ],
  };
});

function chrome129IssuePlugin() {
  return {
    name: 'chrome129IssuePlugin',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        const raw = req.headers['user-agent']?.match(/Chrom(e|ium)\/([0-9]+)\./);

        if (raw) {
          const version = parseInt(raw[2], 10);

          if (version === 129) {
            res.setHeader('content-type', 'text/html');
            res.end(
              '<body><h1>Please use Chrome Canary for testing.</h1><p>Chrome 129 has an issue with JavaScript modules & Vite local development, see <a href="https://github.com/stackblitz/bolt.new/issues/86#issuecomment-2395519258">for more information.</a></p><p><b>Note:</b> This only impacts <u>local development</u>. `pnpm run build` and `pnpm run start` will work fine in this browser.</p></body>',
            );

            return;
          }
        }

        next();
      });
    },
  };
}