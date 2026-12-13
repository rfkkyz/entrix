import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    // Persiapan PWA untuk modul Scanner Check-in (aktif penuh di Fase 4)
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'ENTRIX Scanner & Platform',
        short_name: 'ENTRIX',
        description: 'Platform Tiket Event Multi-Tenant & Gate Scanner',
        theme_color: '#4F46E5',
        background_color: '#0F172A',
        display: 'standalone',
        start_url: '/scanner',
      },
    }),
  ],
  server: {
    port: 5173,
    host: true,
    // Proxy request /api, /uploads, sitemap.xml, dan robots.txt ke backend Express
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.PORT || 5001}`,
        changeOrigin: false,
      },
      '/uploads': {
        target: `http://localhost:${process.env.PORT || 5001}`,
        changeOrigin: false,
      },
      '/sitemap.xml': {
        target: `http://localhost:${process.env.PORT || 5001}`,
        changeOrigin: false,
      },
      '/robots.txt': {
        target: `http://localhost:${process.env.PORT || 5001}`,
        changeOrigin: false,
      },
    },
  },
});
