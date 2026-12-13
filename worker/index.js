// Cloudflare Worker: answers /api requests, and hands everything else to the static site.
// If a KV namespace is bound as SALES (see wrangler.jsonc), recorded sales are kept there;
// otherwise they live in memory and reset whenever Cloudflare restarts the Worker.
import { handleApi, kvStore, memoryStore } from '../shared/sales-api.js'

const memory = memoryStore()

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/api/')) return handleApi(request, env.SALES ? kvStore(env.SALES) : memory)
    return env.ASSETS.fetch(request)
  },
}
