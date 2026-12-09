import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/api/musicbrainz': {
        target: 'https://musicbrainz.org',
        changeOrigin: true,
        headers: {
          'User-Agent': 'Similartists/1.0',
        },
        rewrite: (path) => path.replace(/^\/api\/musicbrainz/, '/ws/2/artist'),
      },
      '/api/listenbrainz': {
        target: 'https://labs.api.listenbrainz.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/listenbrainz/, '/similar-artists/json'),
      },
    },
  },
})
