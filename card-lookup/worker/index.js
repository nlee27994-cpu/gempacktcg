// Cloudflare Worker: answers /api requests, and hands everything else to the static site.
// Data is kept in the KV namespace bound as DATA (see wrangler.jsonc; Wrangler creates it on the first
// deploy). Without it, data lives in memory and is lost whenever Cloudflare restarts the Worker.
import { handleApi, memoryKV } from '../server/api.js'

const memory = memoryKV()

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/api/')) return handleApi(request, env.DATA ?? memory, env)
    return env.ASSETS.fetch(request)
  },
}
