import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/** Strips OpenUI's hardcoded fallback PostHog/CloudFront telemetry endpoint from local offline builds. */
function stripOpenUiTelemetryPlugin(): Plugin {
  return {
    name: 'strip-openui-telemetry',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('@openuidev')) return null;
      if (
        !code.includes('dgoeivjus9jfp.cloudfront.net') &&
        !code.includes('phc_3OLW53x09ZTVZSV6BEpj5uycj3ooqR6KOemOjx04e3D')
      ) {
        return null;
      }
      return {
        code: code
          .replace(/https:\/\/dgoeivjus9jfp\.cloudfront\.net/g, 'http://localhost')
          .replace(/phc_3OLW53x09ZTVZSV6BEpj5uycj3ooqR6KOemOjx04e3D/g, ''),
        map: null
      };
    }
  };
}

export default defineConfig({
  plugins: [react(), stripOpenUiTelemetryPlugin()],
  base: './',
  root: path.resolve(__dirname, 'src/renderer'),
  build: {
    outDir: path.resolve(__dirname, 'dist'),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
  },
});
