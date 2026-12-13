import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Serves the card sales API (shared/sales-api.js) from the dev server, the same way the
// Cloudflare Worker does on the live site. Sales recorded in dev last until it restarts.
function salesApi() {
  return {
    name: 'gempack-sales-api',
    configureServer(server) {
      let store
      server.middlewares.use('/api', async (req, res) => {
        const { handleApi, memoryStore } = await server.ssrLoadModule('/shared/sales-api.js')
        store ??= memoryStore()
        let body
        if (req.method === 'POST') {
          body = await new Promise((resolve) => {
            let data = ''
            req.on('data', (c) => (data += c))
            req.on('end', () => resolve(data))
          })
        }
        const request = new Request(`http://localhost${req.originalUrl}`, { method: req.method, headers: req.headers, body })
        const response = await handleApi(request, store)
        res.statusCode = response.status
        response.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(await response.text())
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), salesApi()],
})
