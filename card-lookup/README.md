# Card Lookup

A website where card shops list their Pokémon singles, and buyers search one place to see **who has the card they
want**. It's separate from the Gempack TCG store and deploys on its own.

- **Find a card** (`/`): search 88 cards by name, set or number. Each result shows how many vendors have it and the
  lowest price.
- **Card page** (`/cards/:cardId`, e.g. `/cards/sv8pt5-161`):
  - **Who has it:** every vendor's copy, cheapest first, with condition, stock, notes and a **Contact** button. It
    opens an email to the vendor about that exact copy, or their website if they hid their email. Buyers deal with the
    vendor directly; the site takes no payments.
  - **3D viewer:** drag to turn the card (it keeps spinning a little when let go), double-click or **Flip** for the
    back, **+ / −** or Ctrl + scroll to zoom, arrow keys / F / R on the keyboard. It shows the vendor's own front and
    back photos of their copy. Cards without photos show the stock image and a plain back.
  - **Last 5 sales**, from the sales API below.
- **Vendors** (`/vendors`, `/vendors/:slug`): every store, with contact details and full inventory.
- **For vendors** (`/sell`): create a store (email + password), then list cards with condition, price, quantity,
  notes and front/back photos (on a phone it opens the camera; photos are cropped to card shape). A live 3D preview
  shows what buyers will see. **Mark sold** takes copies off a listing and adds the sale to the card's public sales
  history. Vendors can edit their store details or close the store (which deletes everything).

Five demo stores with about 180 listings are loaded the first time the site starts with empty storage
(`src/data/seed.json`, made by `npm run seed`). Nobody can sign in as them.

## Running it

You need [Node.js](https://nodejs.org/) 18 or newer. From this folder:

```bash
npm install
npm run dev        # http://localhost:5173, with the API
```

The dev server runs the real API with data kept in memory, so it resets when you restart it.

## Deploying to Cloudflare

It runs as one Cloudflare Worker: the Worker answers `/api/*` and serves the built site for everything else.

1. Create the storage once, and paste the `kv_namespaces` line it prints into `wrangler.jsonc` (there's a commented
   example there):
   ```bash
   npx wrangler kv namespace create DATA
   ```
2. Deploy:
   ```bash
   npm run deploy
   ```

Or connect the repository in the Cloudflare dashboard (**Workers & Pages → Create → Import a repository**) with
**root directory** `card-lookup`, **build command** `npm run build` and **deploy command** `npx wrangler deploy`.
The Worker is named `card-lookup` (`"name"` in `wrangler.jsonc`), so it's separate from the Gempack site.

Without the KV binding the site still runs, but data lives in memory and is lost whenever Cloudflare restarts the Worker.

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/summary` | Per card: vendors, copies in stock, lowest price |
| GET | `/api/cards/:cardId/listings` | Every listing for a card, with vendor contact details and photo URLs |
| GET | `/api/cards/:cardId/sales?limit=5` | The card's last sales (1–20, default 5) |
| GET | `/api/vendors`, `/api/vendors/:slug` | Vendor stores with stats, and one store with its listings |
| GET | `/api/scans/:listingId/front` (or `back`) | A listing's photo |
| POST | `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | Vendor accounts. Returns a token for `Authorization: Bearer …` |
| GET / PUT / DELETE | `/api/me` | The signed-in store's details (DELETE closes the store) |
| GET / POST | `/api/me/listings` | The store's listings / add one |
| PUT / DELETE | `/api/me/listings/:id` | Edit / remove a listing |
| PUT | `/api/me/listings/:id/scans/front` (or `back`) | Upload `{ "image": "data:image/jpeg;base64,…" }`, or `{ "image": null }` to remove |
| POST | `/api/me/listings/:id/sold` | Record a sale `{ "qty": 1, "price": 12.5 }` |

### Where sales come from

Sales are **reported by vendors** when they mark copies sold. Until a card has enough reported sales, the rest of
the list is filled with **sample sales** made from the market price. They are labelled "Sample" on the page and
`"sample": true` in the API, so they're never passed off as real. Sales made elsewhere (eBay, TCGplayer) would need a
paid market-data service; there's no free official API for sold listings.

## Before real use

- Passwords are hashed (PBKDF2) and sessions expire after 30 days, but there's no password reset, email
  verification or limit on login attempts yet.
- Reported sales are trusted. A vendor could report fake sales, so a real site would want moderation or verification.
- Listings are stored as one KV record. That's fine for a few hundred vendors; past that, move them to a database
  such as Cloudflare D1.
- Card images are © The Pokémon Company and come from the Pokémon TCG API. A public site needs permission to use them.

## Files

```
├─ server/api.js           # the API (used by the Worker and the dev server)
├─ worker/index.js         # Cloudflare Worker entry: /api → server/api.js, everything else → the site
├─ wrangler.jsonc          # Cloudflare settings
├─ scripts/generate-seed.mjs
├─ public/card-images/     # self-hosted card images
└─ src/
   ├─ data/cards.json      # the card database (from the Pokémon TCG API)
   ├─ data/seed.json       # demo vendors and listings
   ├─ lib/                 # api client, auth, card lookups, photo resizing
   ├─ components/          # Card3DViewer, RecentSales, Layout
   └─ pages/               # Lookup, CardPage, Vendors, Sell
```
