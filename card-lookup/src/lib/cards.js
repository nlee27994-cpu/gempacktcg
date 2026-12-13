// The card database: every card the site knows, with its official image and market price
import data from '../data/cards.json'

export const cards = data.cards
const byId = new Map(cards.map((c) => [c.id, c]))
export const getCard = (id) => byId.get(id)
export const SETS = [...new Set(cards.map((c) => c.set))]
export const CONDITIONS = ['Near Mint', 'Lightly Played', 'Moderately Played', 'Heavily Played', 'Damaged']
export const CONDITION_VALUE = { 'Near Mint': 1, 'Lightly Played': 0.85, 'Moderately Played': 0.65, 'Heavily Played': 0.45, Damaged: 0.3 }
const HOLO = new Set(['Secret Rare', 'Ultra Rare'])
export const isHolo = (card) => HOLO.has(card.tier)

export const matches = (card, query) => {
  const hay = `${card.name} ${card.set} ${card.number} #${card.number} ${card.rarity}`.toLowerCase()
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}
