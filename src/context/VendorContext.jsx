import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { registerVendorListing, unregisterVendorListing } from '../lib/catalog'
import { getCard, listingProduct, partnerVendors, seedListings, shopListingsFor, slugify } from '../lib/cardDb'
import { deleteScan } from '../lib/scanStore'
import { useLedger } from './LedgerContext'

// The visitor's own vendor store: their profile and the cards they list in the Card Lookup.
// Saved in this browser (scans go to IndexedDB, see lib/scanStore.js).
const VendorContext = createContext(null)
const STORAGE_KEY = 'gempack-vendor-v1'

export const scanKey = (listingId, side) => `${listingId}:${side}`
export const newListingId = (slug) => `vl-${slug}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (saved && Array.isArray(saved.listings)) {
      const kept = saved.listings.filter((l) => getCard(l.apiId))
      if (saved.profile) kept.forEach((l) => registerVendorListing(listingProduct(l, saved.profile.name)))
      return { ...saved, listings: kept }
    }
  } catch {
    // start empty
  }
  return { profile: null, listings: [] }
}

export function VendorProvider({ children }) {
  const [state, setState] = useState(load)
  const { record, stockFor } = useLedger()

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // storage unavailable: lasts until refresh
    }
  }, [state])

  const value = useMemo(() => {
    const { profile, listings } = state
    const mine = listings.map((l) => ({ ...l, vendorName: profile?.name, mine: true }))

    return {
      profile,
      listings: mine,

      openStore: ({ name, city, about }) => {
        const clean = name.trim()
        if (clean.length < 3) return { error: 'Store name needs at least 3 characters.' }
        if (partnerVendors.some((v) => v.name.toLowerCase() === clean.toLowerCase())) return { error: 'A partner store already uses that name.' }
        const next = { name: clean, slug: `you-${slugify(clean)}`, city: city.trim(), about: about.trim(), since: new Date().getFullYear() }
        setState((s) => ({ ...s, profile: next }))
        registerAll(listings, next.name)
        record('vendor-opened', { summary: `${clean} opened a vendor store`, actor: clean, data: next })
        return { ok: true }
      },

      updateStore: (changes) => {
        setState((s) => {
          const next = { ...s.profile, ...changes }
          registerAll(s.listings, next.name)
          return { ...s, profile: next }
        })
      },

      closeStore: () => {
        listings.forEach((l) => {
          unregisterVendorListing(l.id)
          deleteScan(scanKey(l.id, 'front'))
          deleteScan(scanKey(l.id, 'back'))
        })
        setState({ profile: null, listings: [] })
      },

      // listing: { apiId, condition, price, qty, notes, scans: { front: bool, back: bool } }
      saveListing: (listing) => {
        if (!profile) return { error: 'Open your vendor store first.' }
        if (!getCard(listing.apiId)) return { error: 'Pick a card from the database.' }
        const price = Math.round(Number(listing.price) * 100) / 100
        const qty = Math.floor(Number(listing.qty))
        if (!(price >= 0.1)) return { error: 'Price must be at least $0.10.' }
        if (!(qty >= 1 && qty <= 99)) return { error: 'Quantity must be 1 to 99.' }
        const id = listing.id ?? newListingId(profile.slug)
        const exists = listings.some((l) => l.id === id)
        const next = {
          id,
          vendor: profile.slug,
          apiId: listing.apiId,
          condition: listing.condition,
          price,
          qty,
          notes: (listing.notes ?? '').trim().slice(0, 280),
          scans: listing.scans ?? {},
          listedAt: listing.listedAt ?? new Date().toISOString().slice(0, 10),
        }
        registerVendorListing(listingProduct(next, profile.name))
        setState((s) => ({ ...s, listings: exists ? s.listings.map((l) => (l.id === id ? next : l)) : [next, ...s.listings] }))
        if (!exists) {
          record('vendor-listed', {
            summary: `${profile.name} listed ${getCard(next.apiId).name} (${next.condition}) ×${qty}`,
            amount: price,
            actor: profile.name,
            data: next,
          })
        }
        return { ok: true, id }
      },

      removeListing: (id) => {
        unregisterVendorListing(id)
        deleteScan(scanKey(id, 'front'))
        deleteScan(scanKey(id, 'back'))
        setState((s) => ({ ...s, listings: s.listings.filter((l) => l.id !== id) }))
      },

      // Every listing for a card: your store, partner vendors and Gempack's shop. Cheapest first.
      listingsFor: (apiId) =>
        [...mine.filter((l) => l.apiId === apiId), ...seedListings.filter((l) => l.apiId === apiId), ...shopListingsFor(apiId)]
          .map((l) => ({ ...l, available: stockFor(l.id) }))
          .sort((a, b) => a.price - b.price),

      allListings: () => [...mine, ...seedListings].map((l) => ({ ...l, available: stockFor(l.id) })),
    }
  }, [state, record, stockFor])

  return <VendorContext.Provider value={value}>{children}</VendorContext.Provider>
}

function registerAll(listings, name) {
  listings.forEach((l) => registerVendorListing(listingProduct(l, name)))
}

export const useVendor = () => useContext(VendorContext)
