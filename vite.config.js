import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')
  const apiProxyUrl = env.API_PROXY_TARGET ? new URL(env.API_PROXY_TARGET) : null

  return {
    plugins: [react()],
    server: apiProxyUrl
      ? {
          proxy: {
            '/api/admin.php': {
              target: apiProxyUrl.origin,
              changeOrigin: true,
              secure: true,
              rewrite: (path) =>
                path.replace(/^\/api\/admin\.php(?=\?|$)/, apiProxyUrl.pathname),
            },
          },
        }
      : undefined,
  }
})
