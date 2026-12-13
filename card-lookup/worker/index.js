// Cloudflare Worker: answers /api requests, and hands everything else to the static site.
// Data is kept in the KV namespace bound as DATA (see wrangler.jsonc). Without it, data lives in
// memory and is lost whenever Cloudflare restarts the Worker, which is only good for a quick try.
import { handleApi, memoryKV } from '../server/api.js'

const memory = memoryKV()

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url)
    if (pathname.startsWith('/api/')) return handleApi(request, env.DATA ?? memory)
    return env.ASSETS.fetch(request)
  },
}
