// The card database behind the Card Lookup: one entry per real card, and every vendor
// listing for it (partner vendors in src/data/vendors.json, plus Gempack's own shop singles).
import vendorData from '../data/vendors.json'
import { registerVendorListing, singles } from './catalog'

// One entry per card, taken from the shop's synced singles (they carry the self-hosted image)
export const cards = [...new Map(singles.filter((s) => s.apiId).map((s) => [s.apiId, s])).values()].map((s) => ({
  apiId: s.apiId,
  name: s.name,
  set: s.set,
  number: s.number,
  rarity: s.rarity,
  officialRarity: s.officialRarity,
  marketPrice: s.marketPrice,
  image: s.image,
  imageLarge: s.imageLarge ?? s.image,
  priceSource: s.priceSource,
}))
const byApiId = new Map(cards.map((c) => [c.apiId, c]))
export const getCard = (apiId) => byApiId.get(apiId)

export const SETS = [...new Set(cards.map((c) => c.set))]

export const partnerVendors = vendorData.vendors
const vendorBySlug = new Map(partnerVendors.map((v) => [v.slug, v]))
export const getVendor = (slug) => vendorBySlug.get(slug)

export const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'vendor'

// A vendor listing as a shop product, so it can go in the cart and through checkout
export function listingProduct(listing, vendorName) {
  const card = getCard(listing.apiId)
  return {
    ...card,
    id: listing.id,
    type: 'single',
    game: 'Pokémon',
    condition: listing.condition,
    price: listing.price,
    stock: listing.qty,
    source: 'Vendor',
    seller: vendorName,
    vendorSlug: listing.vendor,
    listingId: listing.id,
    featured: false,
    priceSource: { label: `Price set by ${vendorName}`, gempack: true },
  }
}

export const seedListings = vendorData.listings.map((l) => ({ ...l, vendorName: getVendor(l.vendor).name }))
seedListings.forEach((l) => registerVendorListing(listingProduct(l, l.vendorName)))

// Gempack's own shop singles, shown in the same "where to buy" list
export const shopListingsFor = (apiId) =>
  singles
    .filter((s) => s.apiId === apiId)
    .map((s) => ({
      id: s.id,
      apiId,
      vendor: s.source === 'Direct' ? 'gempack' : null,
      vendorName: s.seller,
      condition: s.condition,
      price: s.price,
      qty: s.stock,
      shop: true,
      source: s.source,
    }))
