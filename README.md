# RollCall

Stock, billing, money and marketplace management for a textile shop that sells by the meter at the counter and by the piece on Amazon, Flipkart and Meesho.

Every meter is tracked per article and per rack. Counter sales, purchases, marketplace orders, cancellations, returns and transfers are all stock movements, so the stock on any rack is always the sum of what came in and went out, and you can trace each meter back to the bill or order that moved it.

## What it does

**Welcome page**
- Signed-out visitors land on `/welcome`, a dark scroll page drawn in 3D with three.js. One strip of shiny black silk, printed in gold with sample mill bills, winds over chrome and green rollers, straightens across the screen ("Bills in."), runs under a 3D reader that reads each roll (lot, grade, meters, rack), sits behind the month's cash book, feeds a box that sends stock to Amazon, Flipkart, Meesho, returns, customer queries and Tally, and ends back on the rollers. Scroll is smoothed every frame and each scene glides into the next; the rollers, reader and box have real lighting, reflections and shadows. All data on it is made up. It follows the reduced-motion setting. The code is in `src/components/welcome/` (`silk-engine.js` draws the scene, `silk-markup.ts` holds the words). The app screens behind the sign-in keep the light theme.

**Articles and stock**
- Articles with article no., name, material type, blend, mill design ref, colour, width, sale and purchase rate per meter, HSN code and GST rate.
- Stock in meters on each rack, with optional lot numbers. Low-stock warnings against a minimum per article.
- Move cloth between racks, owner-only stock corrections and damage write-offs. Full movement history per article and per rack.

**Rolls**
- Every roll from a mill is kept as a record: roll no., design, lot, grade, meters, net and gross weight, pieces (e.g. a 17+16 roll) and the rack it sits on.
- Mark a roll as cut or finished, and move a full roll to another rack. The Rolls page searches by roll, lot or design and filters by rack, grade and status. Article, rack and bill pages show their rolls.

**Racks**
- Rack grid with meters, articles and fill level per rack. Each rack page lists what is on it, by lot, and its recent activity.

**Customers, suppliers and invoices**
- Sale bills with automatic GST: CGST + SGST inside the shop's state, IGST across states, rounded to the rupee. Numbering `INV/2026-27/0001`, restarting each financial year. Printable tax invoice with amount in words.
- Purchase bills from suppliers (duplicate bill numbers are caught). Purchases add meters to the rack you choose.
- Rates per supplier and grade: each supplier's last rate for an article is remembered, per grade when grades were priced apart, and fills in the next bill from that supplier.
- Hand-written bills can list their rolls under each line (roll no., meters, grade, weight). The line's meters become the rolls' total.
- Mill bill details: PO no., transporter, LR no., e-way bill no., packages and weights, and freight/insurance, which is added to the taxable value and taxed at the bill's GST rate, as mills do.
- Import a mill packing list (XLS, XLSX or CSV) to enter all its bills and rolls at once. See "Importing mill packing lists" below.
- A sale can't take more meters from a rack than are on it.
- Payments in and out, with a running ledger and balance per party (who owes whom).

**Marketplace orders (Amazon, Flipkart, Meesho)**
- Import the orders report and the returns report you download from each seller panel (CSV, TSV/TXT or XLSX). Columns are detected automatically and can be changed before importing. Importing the same report again only updates orders, so nothing is counted twice.
- SKU mapping: each listing is linked to the article it is cut from and how many meters one unit uses. Order lines then take that many meters off the channel's dispatch rack. Lines for SKUs that aren't mapped yet wait, and catch up as soon as you map the SKU.
- Cancelled orders put their meters back. An older report can't move a returned order back to delivered.
- Returns: customer returns and courier returns (RTO) are listed for checking. Good cloth goes back to a rack you pick; damaged cloth is written off. Returns by article show which materials keep coming back and why.
- API sync for Amazon (SP-API Orders) and Flipkart (Seller API) is built in and switches on when the keys are added to `.env`. See "Marketplace API sync" below.

**Customer queries**
- Log WhatsApp, phone, email, marketplace and walk-in queries. Enter a marketplace order ID and the query is linked to the channel, the order and the article automatically.
- Status (open, waiting on customer, closed), category (size, colour, quality, delivery, return, billing), owner and a note thread per query.
- Queries by material and by category, so you can see e.g. that most colour complaints are about one georgette.

**Money (owner only)**
- Profit and loss for this month, last month, this financial year or any dates: counter and marketplace sales without GST, the cost of cloth sold (each article's average purchase cost per meter, freight included), running costs and damaged cloth written off, down to net profit and margin.
- Expenses and money in that aren't bill payments: rent, salaries, electricity, transport, marketplace fees, packing, upkeep, owner drawings, marketplace payouts, other income and owner capital. A payout is money in but not extra profit, since its orders are already counted as sales; owner capital and drawings don't touch profit either.
- Cash book of every payment and entry, with balances per mode (cash, UPI, bank, cheque) at the start and end of the period. Add the opening cash and bank balance once as owner capital.
- Who owes whom: what customers owe the shop and what it owes suppliers, from each party's ledger.
- Money in and out for the last six months, and a money summary on the owner's dashboard.

**Reports (owner only)**
- Stock by article (with stock value at cost), stock by rack, sales and purchase registers with GST split, sales by article (shop and online), marketplace orders. Every report downloads as CSV for Excel, Tally or the accountant.

**Logins**
- Owner and staff roles. Staff can bill, move stock, import reports and handle queries but don't see money totals on the dashboard, reports or the users page. A switched-off login stops working straight away.

## Tech

Next.js 15 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4, Prisma 6 with PostgreSQL. Auth is a signed HTTP-only cookie (jose) with bcrypt passwords. Report parsing uses papaparse and exceljs, plus SheetJS (`xlsx` 0.18.5 from npm) for old `.xls` files. That npm version has a known advisory and gets no more fixes on npm; it only reads files staff upload themselves, and can be swapped for the SheetJS CDN build.

```
prisma/schema.prisma        data model (articles, racks, stock movements, invoices, channels, returns, queries)
prisma/seed.ts              demo data, created through the same services the app uses
src/lib/services/           stock and invoice logic (all stock changes go through here)
src/lib/purchases/          packing list reading and parsing
src/lib/channels/           report parsing, column detection, order/return import, API connectors
src/app/(app)/              pages
src/app/actions/            server actions (form handlers)
samples/                    example marketplace reports and a mill packing list for trying the imports
tests/                      unit tests and a database flow test
```

## Run it locally

You need Node.js 20+ and PostgreSQL 14+.

```bash
# 1. Database
createuser -P textile            # password: textile (or change DATABASE_URL)
createdb -O textile textile_inventory

# 2. Settings
cp .env.example .env             # then set AUTH_SECRET and the shop details

# 3. Install, create the tables, load demo data
npm install
npx prisma migrate deploy
npm run db:seed

# 4. Start
npm run dev                      # http://localhost:3000
```

Demo logins: `owner@demo.in` / `owner123` and `staff@demo.in` / `staff123`.

For production: `npm run build && npm start`. Before using it for the real shop, run `npx prisma migrate deploy` on an empty database without the seed, set `DEMO_MODE="0"`, create the owner login (sign in with a demo owner once, add the real owner on the Users page, then switch the demo logins off), and use a long random `AUTH_SECRET`.

### Tests

```bash
npm test          # report and packing list parsing, column detection, GST and number formatting (no database)
npm run test:db   # stock flow, mill bill freight, packing list import, grade rates and profit and loss against the database in .env (adds test records, use a throwaway DB)
npm run lint      # type check
```

## Importing marketplace reports

1. Go to **Marketplace › Import report**, pick the marketplace and whether it is an orders or a returns report, and choose the file.
2. Check the detected columns and the first rows, change any column that was picked wrong, and import.
3. If the result lists unmapped SKUs, open **SKU mapping** and link each one to its article and meters per unit.

Where to download the reports:

| | Orders | Returns |
|---|---|---|
| Amazon | Seller Central › Reports › Fulfilment › All Orders (or Order Reports for seller-shipped orders) | Seller Central › Reports › Return Reports |
| Flipkart | Seller Dashboard › Reports › Orders report | Seller Dashboard › Returns › Download returns |
| Meesho | Supplier Panel › Orders › Download Order Data | Supplier Panel › Returns / RTO › Download |

Seller panels change their menus and column names from time to time, which is why the import screen always shows the mapping before anything is saved. The files in `samples/` show the layouts the import was built against.

## Importing mill packing lists

Mills send a packing list (delivery note) with each dispatch: one or more bills, each with a roll table of design, lot, roll no., meters, grade, weights and pieces, and total rows.

1. Go to **Purchases › Import packing list** and choose the file. `.xls`, `.xlsx` and `.csv` all work.
2. The preview shows each bill with its roll count and meters, checked against the list's own totals. It warns about duplicate rolls and totals that don't match, and marks bills that were already entered.
3. Pick the supplier (found by GSTIN, or created from the letterhead), match each design to an article or create a new one, enter the purchase rate per meter, and choose the rack for each design. Tick **Rate by grade** when the supplier charges grades differently. Rates start from what that supplier charged last time.
4. Save. Each bill becomes a purchase bill with its rolls on the racks you chose. Saving the same list again skips the bills already entered.

Columns are found by their names (e.g. Design No, Than No, Mtrs, Challan No also work), not by position, so lists from other mills can be read too. `samples/mill-packing-list.csv` is an invented example.

## Marketplace API sync

Report import works for all three marketplaces today. Live sync is scaffolded for the two that offer seller APIs:

- **Amazon SP-API** (`src/lib/channels/api.ts`): pulls seller-fulfilled orders from the Orders API (FBA orders are skipped since Amazon ships those from its own stock). Needs an SP-API developer registration on the seller's Seller Central account, then `AMAZON_SP_CLIENT_ID`, `AMAZON_SP_CLIENT_SECRET` and `AMAZON_SP_REFRESH_TOKEN` in `.env`.
- **Flipkart Seller API**: pulls shipments with the self-access app flow. Needs an app created in the seller's Flipkart Seller API console, then `FLIPKART_APP_ID` and `FLIPKART_APP_SECRET`.
- **Meesho** has no public seller API, so it stays on report uploads.

The API connectors have not been run against live accounts yet, because that needs the seller's own developer access. Once the keys are in `.env`, the **Sync now** button on the Marketplace page switches on, and you can schedule it:

```bash
npm run sync                                                     # from the server, e.g. in cron every 30 minutes
curl -H "Authorization: Bearer $CRON_SECRET" https://your-host/api/cron/sync   # or over HTTP
```

## Demo and client copies

This repository is the demo: everything in it, including the seed data and sample files, is made up. The shop's own copy runs the same code with its own database and settings in `.env`:

- `SHOP_NAME`, `SHOP_ADDRESS`, `SHOP_GSTIN`, `SHOP_STATE` and `SHOP_PHONE` for the bills.
- `DEMO_MODE=0` hides the demo logins on the sign-in page. Create the real owner login, then remove the demo users.
- Marketplace API keys, if the shop sets up live sync.

Nothing from the shop's database, bills or keys goes into this repository.

## Assumptions to confirm with the shop

These were decided to get the first version working and are easy to change:

1. **Marketplace items are cut from rack rolls.** Each listing has a meters-per-unit figure (e.g. a 2.5 m suit piece) and orders take those meters off the rolls. If some items are pre-packed pieces, they can be set up as their own articles.
2. **Stock is kept per article per rack**, with lot numbers optional on purchases, sales and transfers.
3. **The shop ships marketplace orders itself** from one dispatch rack per channel (set on the SKU mapping page). Amazon FBA stock isn't tracked.
4. **Report uploads are enough at the current order volume**, with API sync ready for when it's worth setting up.
5. **GST bills for counter sales are made in this app**, and the sales register exports as CSV for the accountant or Tally. Marketplaces issue their own invoices for online orders.
6. **Profit uses average cost.** Cloth sold is costed at the average purchase rate per meter of all bills for that article, not lot by lot. Marketplace GST is taken out at the article's GST rate.
7. **The seller account owner registers for Amazon and Flipkart API access** when the shop wants live sync; nothing here signs up for anything.
