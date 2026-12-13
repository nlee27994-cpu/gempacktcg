// Browser client for the recent-sales API (shared/sales-api.js).
// Calls /api on the same site. If nothing answers there (a plain static host, or `npm run preview`),
// it runs the same code in the browser with sales saved in localStorage, so the page still works.
import { recentSales, recordSale } from '../../shared/sales-api.js'

const LOCAL_KEY = 'gempack-local-sales'
const localStore = {
  get: async (apiId) => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY))?.[apiId] ?? []
    } catch {
      return []
    }
  },
  put: async (apiId, sales) => {
    try {
      const all = JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? {}
      all[apiId] = sales
      localStorage.setItem(LOCAL_KEY, JSON.stringify(all))
    } catch {
      // storage unavailable
    }
  },
}

let apiDown = false

async function callApi(path, init) {
  if (apiDown) throw new Error('api unavailable')
  const res = await fetch(path, init)
  // A static host answers unknown paths with index.html: treat that as "no API"
  if (!res.headers.get('content-type')?.includes('application/json')) {
    apiDown = true
    throw new Error('api unavailable')
  }
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(data.error ?? res.statusText), { fromApi: true })
  return data
}

// -> { apiId, sales: [...], recorded, marketPrice, via: 'api' | 'browser' }
export async function fetchRecentSales(apiId, limit = 5) {
  try {
    return { ...(await callApi(`/api/cards/${encodeURIComponent(apiId)}/sales?limit=${limit}`)), via: 'api' }
  } catch (e) {
    if (e.fromApi) throw e
    return { ...(await recentSales(localStore, apiId, limit)), via: 'browser' }
  }
}

export async function postSale(apiId, sale) {
  try {
    return await callApi(`/api/cards/${encodeURIComponent(apiId)}/sales`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(sale),
    })
  } catch (e) {
    if (e.fromApi) return { error: e.message }
    return recordSale(localStore, apiId, sale)
  }
}
