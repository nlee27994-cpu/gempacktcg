# Gempack TCG — demo storefront

A front-end demo for **Gempack TCG**, a Pokémon trading card marketplace.
Built as a high school business project by **Mason Do, Nicholas Lee and Rachel Lim**.

> **Mission:** Sell cards to Pokémon card enjoyers, direct or through other vendors.

Nothing is hidden: every pack shows its **pull odds**, Gempack's own Series drops publish **every card inside them**,
and every price says where it came from. You get the thrill of the pull and know exactly what you're chasing.

This is a demo. All products are mock data, nothing is stored on a server, and checkout takes no real payment.

## Features

| Page | What it does |
| --- | --- |
| **Home** (`/`) | Hero, featured rare-card drops with live countdowns, upcoming events banner, Gempack Series drops |
| **Shop** (`/shop`) | 29 packs + 88 singles. Search, filter by type / rarity / source / price, sort. Filters live in the URL, so filtered views can be shared |
| **Product** (`/product/:id`) | Card or pack details. Packs show their hit slots and pull odds. Series packs show the drop's full checklist and how many of each card are still sealed |
| **Rip a pack** (`/open/:id`) | Pack-tearing animation and tap-to-flip card reveal weighted by rarity. Pulled cards go to your Vault |
| **Auction House** (`/auctions`) | Live auctions for single cards from Gempack (Official) and verified collectors. Bid, Buy Now, track your bids and wins, or get verified and list your own card |
| **Auction** (`/auctions/:id`) | Countdown, minimum raise, quick bids, Buy Now, bid history, and pay-to-claim when you win |
| **Cart / Checkout** | Cart (saved in the browser), fake checkout form, order confirmation |
| **About** (`/about`) | Mission, team, strategy, and how the odds and checklists work |
| **Vault** (`/vault`) | Every card you've pulled from a pack. Open one to list it on auction, list it in Singles at your own price, or ship it to yourself |
| **Card Lookup** (`/cards`) | Search every card and see which vendors have it, at what price and condition. Each card page has a 3D scan you can turn and the card's last 5 sales |
| **Vendors** (`/vendors`) | Every vendor store and its full inventory. Vendors open a store and list cards, with front and back scans, in the **Vendor portal** (`/vendors/portal`) |
| **Dev Console** (`/admin`) | Staff view: every transaction with a unique number and full data, live inventory, Series drops, auctions, exports and demo resets |

## Getting started

You need [Node.js](https://nodejs.org/) 18 or newer.

```bash
npm install       # install dependencies
npm run dev       # start the dev server at http://localhost:5173
```

Other commands:

```bash
npm run build          # production build into dist/
npm run preview        # serve the production build locally
npm run generate-data  # regenerate the mock catalog in src/data/
npm run sync:pokemon   # pull real Pokémon cards, prices and images, then regenerate (see below)
npm run fetch-images   # download card images for already-synced cards (self-hosting)
npm run fetch-covers   # download official product photos for the sealed packs (+ transparent cut-outs)
npm run cutout-covers  # remake the transparent cut-outs from downloaded photos
```

## Deploying to Cloudflare

Cloudflare can host it for free. `wrangler.jsonc` tells Cloudflare to serve the Vite build in `dist/`, send `/api/*`
to the Worker in `worker/index.js` (the sales API), and send any other address that isn't a file (like `/auctions` or
`/admin`) to the app.

In the Cloudflare dashboard (**Workers & Pages → Create → Import a repository**), pick this repo and use:

- **Build command:** `npm run build`
- **Deploy command:** `npx wrangler deploy`
- **Branch:** the branch holding the code

The Worker's name in the dashboard must match `"name"` in `wrangler.jsonc` (currently `gempacktcg`). Once it's
deployed, add your own domain under the Worker's **Settings → Domains & Routes**. Each push to the branch redeploys.

## Project structure

```
├─ index.html
├─ public/logo.webp, logo.png    # the Gempack TCG emblem (also favicon.png, apple-touch-icon.png)
├─ worker/index.js               # Cloudflare Worker: serves /api, hands the rest to the static site
├─ shared/sales-api.js           # recent-sales API (used by the Worker, the dev server and the browser)
├─ scripts/
│  ├─ generate-vendors.mjs       # partner vendors and their inventory (src/data/vendors.json)
│  ├─ generate-data.mjs          # builds the catalog (seeded, so it's reproducible)
│  ├─ market-prices.mjs          # researched sealed pack prices, with sources
│  ├─ sync-pokemon.mjs           # real Pokémon cards + prices (Pokémon TCG API)
│  ├─ fetch-images.mjs           # downloads card images into public/card-images
│  ├─ pack-covers.mjs            # TCGplayer product ids for the official pack photos
│  ├─ fetch-covers.mjs           # downloads those photos into public/pack-covers
│  ├─ cutout-covers.mjs          # makes transparent versions of those photos
│  └─ sync-utils.mjs             # shared download helpers
└─ src/
   ├─ App.jsx                    # routes
   ├─ main.jsx                   # entry: router + cart, auction and series providers
   ├─ index.css                  # Tailwind + button/panel styles + holo shimmer
   ├─ data/                      # packs, singles, series, auctions, events (generated)
   ├─ lib/
   │  ├─ catalog.js              # loads the JSON, lookups, featured drops
   │  ├─ packEngine.js           # pull odds and pack opening (pure JS)
   │  ├─ packOpening.js          # the engine bound to the app's catalog
   │  ├─ auction.js              # auction rules: bid increments, fees, durations
   │  ├─ series.js               # Gempack Series drop status
   │  ├─ rarity.js               # rarity tiers ↔ gem colors
   │  └─ format.js, useNow.js
   ├─ context/                   # CartContext, AuctionContext, SeriesContext
   ├─ components/                # Navbar, Footer, Logo, CardArt, ProductCard, badges, filters…
   └─ pages/                     # Home, Shop, Product, OpenPack, AuctionHouse, AuctionDetail, Cart, …
```

## Real Pokémon card data

The Pokémon side of the catalog can use real cards from the free [Pokémon TCG API](https://pokemontcg.io):
real names, card numbers, official rarities, card images and TCGplayer market prices.

```bash
npm run sync:pokemon
```

This downloads the 11 Scarlet & Violet sets the shop uses. It keeps 8 cards per set (2 Secret Rare tier, 2 Ultra
Rare, 2 Rare, 1 Uncommon, 1 Common), picked across the price range, and saves them to `src/data/pokemon-api.json`.
Then it rebuilds the catalog, so packs, drops and auctions all use the real cards and prices. Commit
`pokemon-api.json` so teammates get the same cards without syncing.

- **Official rarities map to the site's gem tiers.** Special Illustration Rare and Hyper Rare become Secret Rare.
  Illustration Rare and Ultra Rare become Ultra Rare. Double Rare and ACE SPEC become Rare.
- **Prices** use each card's TCGplayer market price. Product pages show the official rarity, when the price was
  updated, and a link to TCGplayer.
- **Rate limits:** the API works without a key. For higher limits, get a free key at pokemontcg.io and run
  `POKEMONTCG_API_KEY=your-key npm run sync:pokemon`. The script retries when the API is busy.
- Run it again any time to refresh prices. If too few cards come back (no internet, say), the existing data is left
  alone. Delete `src/data/pokemon-api.json` and run `npm run generate-data` to go back to the built-in card list.
- **Card images are self-hosted.** The sync also downloads each card's picture into `public/card-images/`, so the
  site serves them from your own domain instead of the API's image server (which can be slow, down, or blocked on
  some networks). Already-downloaded images are skipped. For cards synced before this existed, run
  `npm run fetch-images`. Commit `public/card-images/` along with `src/data` so the live site gets them. Cards
  without a downloaded image still load from the API's server, and fall back to the drawn art if that fails.
- Card images are © The Pokémon Company. That's fine for a class demo, but a real store would need permission.

## Official pack covers

The real sealed products use their official product photos. `scripts/pack-covers.mjs` lists each product's TCGplayer
product id (the number in its tcgplayer.com URL). Run this on a computer with normal internet:

```bash
npm run fetch-covers
```

It downloads each photo into `public/pack-covers/`, skipping ones it already has, then makes transparent versions
and rebuilds the catalog. Commit `public/pack-covers/` so the live site gets them.

- **Transparent cut-outs** (`npm run cutout-covers`, which runs automatically after a fetch): the white background
  around a product is removed, along with see-through holes like a sleeve's hang hole, and saved as `<id>.png`. Only
  white touching the photo's edge (or large enclosed white patches) is removed, so white printed on the pack stays.
  Clear plastic at the edge becomes see-through. Photos with no real background (booster packs and blisters are
  cropped to the product) keep their smaller JPG.
- **The photo sits on the original pack design** (coloured gradient, crimped seals) rather than a white box.
  Products without a downloaded photo keep the drawn cover, and Gempack's own drop packs keep their custom covers.

The catalog only sells products that exist. Special sets (Prismatic Evolutions, 151, Paldean Fates) come only as
booster packs, and Shrouded Fable has no sleeved booster. Two ids weren't found: the plain Stellar Crown booster
(it uses the sleeved pack's photo, which has the same art) and the single Obsidian Flames 3-pack blister (it keeps
the drawn cover). Add an id to `pack-covers.mjs` to fix either.

## Where prices come from

Every product page says where its price comes from:

- **Market price, live:** singles, once synced. These are TCGplayer market prices from the Pokémon TCG API.
- **Market price, researched:** sealed packs. They were looked up
  from public price trackers on 2026-10-22, and `scripts/market-prices.mjs` lists each one with its source link and
  date. Sealed prices move fast, so re-check them before relying on them. Some are low-confidence and say so.
- **Gempack product:** Series drops are priced from the market value of the cards inside them.
- **Estimate:** anything without a source, labelled on the page. This covers the built-in cards until you run the
  sync. Pack types with no market price of their own also follow a stated rule: a 3-pack blister is 3 boosters + $2.

Other rules:

- Singles are listed at market value for their condition. Lightly Played is 85% of Near Mint and Moderately Played
  is 65%. There are no random markups.
- The catalog only lists raw (ungraded) cards, because graded prices vary too much from card to card to estimate.
  Sellers can still list PSA cards in the Auction House, where the value shown is marked as a rough estimate.
- Every pack type is a real product, except the clearly labelled Gempack ones.


## Data model

Every product has `name`, `game`, `set`, `rarity`, `condition`, `price` and `source`
(`Direct`, `Vendor` or `Collector`), plus a `seller`. `Collector` listings are fixed-price cards from verified collectors.

- **Singles** add `marketPrice` (near-mint raw value), a card `number` and a `priceSource`.
- **Packs** add `cardsPerPack` and `hitSlots`. For packs, `rarity` is the *guaranteed hit*,
  for example "Rare or better".

To change the catalog, edit `scripts/generate-data.mjs` and run `npm run generate-data`.

## How the pack math works

The pack engine (`src/lib/packEngine.js`) works out store packs' odds and simulates their openings:

1. **Odds.** Filler slots are Common or Uncommon. Hit slots are calibrated so the average pull matches what real packs
   return: about **30% of the price** for store packs. Price trackers put real packs at 17–27%. For example,
   PackMagik (mid-2026) has Destined Rivals at $3.09 of card value on an $11.50 pack. Within a rarity tier, expensive chase cards are rarer, and cards from the pack's own set come up more often.
2. **Result.** Store packs pay back about 30–40% of their price, which is realistic. That's the point of the pitch:
   Gempack's own Series drops (90%, and at least 50% in every pack) are the fair way to rip.

## Gempack Series drops

The Gempack-built packs (Emerald, Amethyst and Gold) work differently. They are finite **drops**, with
the data in `src/data/series.json`:

- Each drop has a fixed print run: 60 Emerald, 30 Amethyst or 20 Gold packs.
- The generator writes a **checklist** for each drop. Its total card value is 90% of what the whole drop sells for.
- Every checklist copy is sealed into exactly one pack. **Open every pack and you get every card.**
- **Every pack holds at least 50% of its price in cards.** The builder first fills each pack up to that minimum with
  everyday hits (as close to the minimum as it can), then spends the rest of the 90% budget on chase cards. Chase
  cards (worth more than the pack) are scarce; everyday hits can repeat. The generator refuses to write a drop that
  breaks either rule, so Gempack always keeps about 10% of a drop's sales.
- **Pick your pack.** Opening a drop shows a revolving wheel of its sealed packs, numbered #1 to #60 (Emerald),
  #30 (Amethyst) or #20 (Gold). Turn it with the arrows, arrow keys, mouse wheel or a swipe, jump to a number, or hit
  "Spin the wheel" to land on a random one. Tap the front pack (or "Rip pack #N") to open that exact pack. Each number
  always holds the same cards, and opened packs leave the wheel. The product page shows what's still sealed
  ("2 of 3 left") and the live chance that the next pack has a Secret Rare. Progress is saved in your browser, and
  each drop has a "Reset this drop" button for demos.
- **Covers** show the Gempack TCG logo, the pack's title, and the drop's chase card (its most valuable card). The cover
  is the same on every pack in a drop, so it never gives away which pack holds what.
- **Sellers:** only Gempack staff (**Official** badge) and **verified** collectors can list. Visitors get verified on the
  Sell tab, with a simulated ID check and an agreement to ship sold cards to Gempack for authentication.
- **Listings** have a starting price, an optional **Buy Now** price and a duration, from 5 minutes (for demos) to 3 days.
  Sellers pay a **5% fee** on the sale, and the form shows the payout before you list.
- **Bidding:** each bid must beat the current one by a minimum raise that grows with the price ($0.50 under $10, up
  to $25 over $1,000). You can't bid on your own listing or outbid yourself, and a bid at or above Buy Now buys the
  card outright.
- **Rival bidders are simulated.** They often answer your bid within a few seconds, bid in the background (mostly on
  auctions ending soon and on your listings), and stop around what a card is worth. You get a notice when you're
  outbid, win, or sell.
- **Winning:** a won card goes to the cart at the winning price and is marked paid after checkout.
- The rules are in `src/lib/auction.js`, the live state is in `src/context/AuctionContext.jsx`, and the 36 starting
  listings are generated into `src/data/auctions.json`. State is saved in your browser, and the Auction House starts
  fresh once every listing has ended. My activity has a reset button for demos.

## Vault

Every card you pull from a pack, store pack or Gempack drop, goes into your **Vault** (`/vault`). The menu shows
how many cards you're holding. The Vault keeps each card's value, the pack it came from (and the pack number for
drops) and when you pulled it. Filter by status, sort by value, rarity or date, and open a card to:

- **List on auction.** This creates an Auction House listing (you need to be a verified seller). The Vault follows
  it: "On auction", then "Sold" with the price and your payout after the 5% fee, or back in the Vault if nobody bid.
- **List in Singles.** The card appears in the shop as a Collector listing from you at your price, with its own
  product page. Remove the listing any time to put it back in the Vault.
- **Ship to me.** Enter an address and the card is marked shipped with a tracking number (nothing is really sent).

Listings and shipments are recorded in the Dev Console. The Vault lives in `src/context/VaultContext.jsx` and is
saved in your browser.

## Card Lookup and vendors

The Card Lookup is a card database for buyers: search by name, set or number, then open a card to see **who has it**.

- **Card page** (`/cards/:cardId`, e.g. `/cards/sv8pt5-161`): every listing for the card, cheapest first (partner vendors,
  your own store, and Gempack's shop singles), the market price, a **3D viewer** and the **last 5 sales**.
- **3D viewer** (`src/components/Card3DViewer.jsx`): drag to turn the card (it keeps spinning a little when you let
  go), double-click or **Flip** for the back, **+ / −** or Ctrl + scroll to zoom, arrow keys / F / R from the keyboard.
  It shows the vendor's own front and back scans of their copy when they uploaded them ("Vendor scan"), otherwise the
  stock image and a plain Gempack back. Built with CSS 3D transforms, so it needs no extra library.
- **Vendor portal** (`/vendors/portal`): open a store, pick a card from the database, set condition, price and
  quantity, and upload a photo of the front and back (on a phone it opens the camera). Photos are cropped to card shape
  and shrunk before saving. A live 3D preview shows what buyers will see. Listings can be edited or removed, and sold
  copies count down as buyers check out. Like the rest of the demo, your store is saved in this browser (scans in
  IndexedDB), so other people don't see it.
- **Partner vendors**: five demo stores with about 180 listings, in `src/data/vendors.json`. Edit
  `scripts/generate-vendors.mjs` and run `npm run generate-vendors` to change them.

### Recent sales API

```
GET  /api/cards/:cardId/sales            -> the last 5 sales (add ?limit=1..20 for more)
POST /api/cards/:cardId/sales            -> record a sale: { "price": 12.5, "condition": "Near Mint", "vendor": "..." }
```

The code is in `shared/sales-api.js`. On the live site the Cloudflare Worker (`worker/index.js`) serves it, and
`npm run dev` serves it too. If no API answers (e.g. `npm run preview`), the page runs the same code in the browser.

- **Every checkout records a sale** for each single bought (one per copy), so cards bought on the site show up as
  "Sold here".
- **Until a card has 5 real sales, the rest of the list is sample sales** made from the market price. They're clearly
  labelled "Sample" on the page and `"sample": true` in the API.
- **Keeping sales between deploys:** without storage, the Worker keeps sales in memory, which resets now and then. Run
  `npx wrangler kv namespace create SALES` and add the binding it prints to `wrangler.jsonc` (there's a commented
  example).
- **Before real use:** anyone can POST a sale. A real store should record sales only from its own checkout on the
  server, and would need a paid market-data source (eBay sold listings, TCGplayer) for sales made elsewhere.

## Dev Console

`/admin` (linked in the footer as "Dev console (staff)") is the staff view of the store.

- **Transactions:** every event gets a unique transaction number such as `TX-20261022-000042` (date + counter). The
  counter never repeats, even after the ledger is cleared. Recorded events:
  - orders, with items, customer and totals
  - pack rips and drop openings, with every card pulled and its value
  - bids, from you and the simulated rivals
  - Buy Nows and finished auctions, with the winner, price and Gempack's revenue
  - new listings, seller verifications and claimed auction wins

  Click a row for the full record as JSON. You can search across all data, filter by type or by who did it, and export
  as CSV or JSON.
- **Inventory:** every product with its starting stock, units sold and units available. Purchases now reduce stock
  across the whole site. There are also tabs for Series drop progress and all auctions.
- **Overview:** gross sales, units sold, packs ripped, card value pulled, auction sales and revenue, low stock and
  inventory value.
- **Tools:** download the full ledger, clear it, reset the Auction House, refill all drops.

The ledger is in `src/context/LedgerContext.jsx`. It's saved in the browser (newest 2,000 transactions), so each
browser has its own history. A real store would put this behind a staff login and write transactions to a database.

## Branding

- **Colors:** deep navy base, with gem accents that also mark rarity:
  Common = quartz (slate), Uncommon = emerald, Rare = sapphire, Ultra Rare = amethyst, Secret Rare = gold.
- **Logo:** a faceted crystal "G" ringed by sparkles (`public/logo.webp`, used by `src/components/Logo.jsx`).
- **Type:** Space Grotesk for headings, Inter for body text.

## Tech

React 18, Vite 5, Tailwind CSS 3, React Router 6. The only backend is the small sales API (a Cloudflare Worker); all
other data is in local JSON files and the browser. Card art is drawn with
CSS gradients and inline SVG, so no licensed images are used.
