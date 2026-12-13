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
- **Admin** (`/admin`): for the site owner, to remove stores and fake sales.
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

The dev server runs the real API with data kept in memory, so it resets when you restart it. Emails (password
reset, email confirmation) are printed in the terminal instead of being sent, and the admin page (`/admin`) opens
with the key `dev-admin`.

## Putting it online (Cloudflare, free)

1. In the Cloudflare dashboard, go to **Workers & Pages → Create → Import a repository** and pick this repository.
2. Set **Root directory** to `card-lookup`, **Build command** to `npm run build`, **Deploy command** to
   `npx wrangler deploy`, and pick the branch.
3. Deploy. On the first deploy Wrangler **creates the storage (a KV namespace) by itself** and connects it, so
   there's nothing else to set up. Every push to the branch redeploys.

Then, under the Worker's **Settings → Variables and Secrets** (optional, but recommended):

| Name | Type | What it turns on |
| --- | --- | --- |
| `ADMIN_KEY` | Secret | The admin page at `/admin`, where you can remove stores and fake sales. Use a long random password. |
| `RESEND_API_KEY` | Secret | Sending emails, through [Resend](https://resend.com) (free for 3,000 emails a month). |
| `MAIL_FROM` | Text | Who emails come from, e.g. `Card Lookup <hello@yourdomain.com>`. The domain must be verified in Resend. |

**With email set up:** new stores must confirm their email before buyers can see them, and vendors can reset a
forgotten password. **Without it:** stores are public straight away, and "Forgot your password?" tells vendors to
contact you. You can then reset a store by removing it on the admin page.

From a terminal instead: `npx wrangler login`, then `npm run deploy` (secrets: `npx wrangler secret put ADMIN_KEY`).

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/summary` | Per card: vendors, copies in stock, lowest price |
| GET | `/api/cards/:cardId/listings` | Every listing for a card, with vendor contact details and photo URLs |
| GET | `/api/cards/:cardId/sales?limit=5` | The card's last sales (1–20, default 5) |
| GET | `/api/vendors`, `/api/vendors/:slug` | Vendor stores with stats, and one store with its listings |
| GET | `/api/scans/:listingId/front` (or `back`) | A listing's photo |
| GET | `/api/config` | Whether email and the admin page are turned on |
| POST | `/api/auth/forgot`, `/api/auth/reset`, `/api/auth/verify` | Password reset and email confirmation (links sent by email) |
| PUT | `/api/me/password` | Change password `{ "current": "…", "password": "…" }` |
| POST | `/api/me/resend-verification` | Send the confirmation email again |
| GET / DELETE | `/api/admin/overview`, `/api/admin/vendors/:slug`, `/api/admin/sales/:cardId/:saleId` | Admin, with header `x-admin-key` |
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

## Safety and moderation

- **Passwords** are hashed (PBKDF2, 100,000 rounds). Sessions last 30 days. Changing or resetting a password signs
  the store out everywhere else.
- **Rate limits:** 10 wrong passwords per account (and 30 per network) in 15 minutes, 5 new stores per network per
  hour, 3 reset emails per account per hour. A password reset ends a lockout.
- **Email confirmation** (when email is set up): a store stays hidden from buyers, and can't report sales, until its
  owner clicks the link in the confirmation email.
- **Reported sales** must be between 25% and 400% of the card's market price for that condition, so typos and obvious
  fakes are refused. A store can report at most 100 sales a day. Anything that slips through can be removed on the
  admin page, which also lists every store with its sign-in email.
- Vendors' website links must be http(s), so they can't run code in buyers' browsers.

**Still to know:**

- Sales made outside the site (eBay, TCGplayer) aren't included. There's no free official API for them; services
  such as PriceCharting or eBay's Marketplace Insights (approval needed) charge for this data.
- Card images are © The Pokémon Company and come from the Pokémon TCG API. A public site needs permission to use them.
- Listings are stored as one KV record. That's fine for a few hundred vendors; past that, move them to a database
  such as Cloudflare D1.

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
   └─ pages/               # Lookup, CardPage, Vendors, Sell, Account (reset/confirm), Admin
```
