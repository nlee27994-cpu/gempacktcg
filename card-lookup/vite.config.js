import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Serves the API (server/api.js) from the dev server, the same way the Cloudflare Worker does on
// the live site. Data is kept in memory, so it resets when the dev server restarts.
// Emails (password reset, email confirmation) are printed in this terminal instead of being sent.
// The admin page (/admin) uses the key in ADMIN_KEY, or "dev-admin" if it isn't set.
function api() {
  return {
    name: 'card-lookup-api',
    configureServer(server) {
      let kv
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next()
        const { handleApi, memoryKV } = await server.ssrLoadModule('/server/api.js')
        kv ??= memoryKV()
        const body = ['POST', 'PUT'].includes(req.method)
          ? await new Promise((resolve) => {
              const chunks = []
              req.on('data', (c) => chunks.push(c))
              req.on('end', () => resolve(Buffer.concat(chunks)))
            })
          : undefined
        const response = await handleApi(new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body }), kv, {
          DEV_MAIL: true,
          ADMIN_KEY: process.env.ADMIN_KEY ?? 'dev-admin',
        })
        res.statusCode = response.status
        response.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await response.arrayBuffer()))
      })
    },
  }
}

export default defineConfig({ plugins: [react(), api()] })
