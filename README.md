# RollCall roll tracking

Barcode roll tracking for a textile godown. Every roll that comes in gets **our own random code and label**, and every scan after that is saved, so any roll or cut piece can be looked up with its full history (its *kundli*).

- **Our code, not the mill's.** A roll gets a random code like `R7KQ2M4`. The mill's material no., roll no. and batch no. are kept apart, visible only to the owner and partners (owner logins), and never printed on a label or put in a code. Nothing on the label leads back to them.
- **Children carry the parent's code.** A taga, thaan or cut piece made from that roll gets `R7KQ2M4-01`, with its own label, so it can be followed to dispatch, a return or a rack.
- **Racks are checked by scanning.** Put away: scan the rack, then the roll. Take out: scan the roll, then the rack. A wrong rack is caught, logged and shown to the owner.
- **The owner sees everything.** A daily view of every inward, move, cut, dispatch and return, problems first, and the history of any code.

Built from the plan in the Claude Doc *Barcode roll tracking system plan*. This is a new app; the old RollCall inventory app is untouched.

## Made for the godown floor

Many people using it may not read much, so the floor screens are built around scanning, not typing:

- One big job per screen, with a colour each: blue **Put in rack**, violet **Take out**, amber **Cut**, green **Send**, rose **Return**, teal **Move**, indigo **New rolls**.
- Every scan gives a beep, a buzz on phones, and a large coloured result with a word and an icon (DONE / CHECK / PROBLEM), never colour alone.
- Big buttons and big text; codes in a clear monospaced font; tables with large rows.
- Sign-in by tapping your name and typing a 4-digit PIN on big number keys. Five wrong PINs lock that login for 5 minutes.
- Buttons and headings in **English, Hindi or Marathi** (switch at the top). The English word stays under the translated one, so supervisors and staff can talk about the same button.
- Typing mistakes are caught: codes use no I, L, O or U, and the last character is a check character, so one wrong or swapped character is refused before anything is saved.

## Client notes, Jan 1

- **A delivery ends at the delivery no.** It no longer asks for an invoice no., because the invoice is made after the delivery (and cash sales have none). "Delivery made" takes the pieces out of stock.
- **Comments on a delivery**, at any time, even after it is made or cancelled: invoice no., challan no., "delivery cancelled". Each keeps who wrote it and when, shows on the packing list and its Excel file, and can be searched in the sales report. Invoice nos. typed before this change became the delivery's first comment.
- **Customers** are known by name and/or customer code. A new customer gets the code typed, or the next one (C-0001). The phone is optional and only the owner sees it.

## Putting it on Vercel

1. In Vercel, link the project to `VAIBHAVIIIIIII/textile-inventory`, branch `main` (Settings > Git).
2. Under Settings > Environment Variables, set `DATABASE_URL` to the demo's Postgres database, and `AUTH_SECRET` (any long random text). If the host gives a pooled and a direct address, use the direct one for `DATABASE_URL`, because migrations don't run through a pooler.
3. Every deploy runs `vercel-build`: `prisma generate`, then `prisma migrate deploy` (brings the database up to date and never deletes data), then `next build`. Local `npm run build` is unchanged.
4. Once, on an empty database, add the made-up demo data from your laptop: `DATABASE_URL="<the same address>" npm run db:seed`. Sign in as Rajesh Patil, PIN 1111.

## Second round, Dec 27

- **Our roll no.:** each roll gets our own roll number. The owner can type it on New rolls, or leave it empty for the next number. Pieces cut from roll 1042 get 1042-01, 1042-02. Typing a roll no. anywhere a code is asked finds the piece. It is printed on the label.
- **New rolls:** one form for shirting and suiting (chosen roll by roll; S codes for suiting). The merchant is typed; a name already used is matched. Every detail is on the form. The category list has "+ Add category". Excel template and a sample CSV with the same columns. No trim at inward: a sample is cut like any other piece.
- **Roll, Lump, Book fold:** asked when a piece is put in a location and at every cut (for the new piece and for what's left). A cut piece can be a roll, lump, book fold or small length.
- **In and out:** roll first, then the location. After take-out: Cut, Shift or More. After a cut: new label, location or send.
- **Returns:** the person returning chooses where it goes: an open area (default), a rack, or Discard.
- **Dispatch:** a delivery has a delivery no. (D-0001), the customer (with their own customer no., C-0001, found by name or phone), invoice no., dispatch type and a packing list (print or Excel). Pieces wait in the open area; a piece taken off before dispatch stays in stock under its own code and roll no.
- **Current stock, sales reports and a merchant meter check:** what's in stock now; what went out on Dispatch, Online and Retail in any dates; and which merchant's written meters are often wrong (from re-measures, which can now be made any time, even after cutting).
- **Manage:** racks numbered K-01 to K-39 plus open areas, categories and godowns (Godown 2 and more), added, renamed or removed in one place.
- **Find stock:** unique no., roll no., meters and location by default, more columns by choice, list or cards, the search pane stays at the top, and Download for everyone (mill numbers only for the owner).
- **Smaller screens:** everything is about 75% of the old size.

### Label printer on Wi-Fi

A browser can't talk to a printer by itself, so the app server does it: on Manage, the owner types the printer's IP address (port 9100). Print labels then shows a **Wi-Fi printer** button that sends the labels as ZPL. This works with Zebra printers, and TSC or Xprinter models set to ZPL, when the computer running the app is on the same Wi-Fi as the printer. Without that, print from the browser after adding the printer to the computer or phone.

### Updating an existing database

After `git pull`, run `npx prisma migrate deploy` (adds roll no., customers and deliveries; nothing is deleted), then `npm run dev`. Old rolls have no roll no. until one is typed; new rolls get the next number.

## Client review, Dec 26

The client's words are used on screen: **Location** (not rack), **Book fold** (not thaan), **Small piece** (not cut piece), **Rebook** (came back), **Finished** (used up). Codes and the database keep their old names.

- **New rolls:** Save is always on and lists what is missing. The 0.4 m sample cut is ticked roll by roll (off by default). Rolls can come from a fixed Excel template (download it on the New rolls page, one row per roll).
- **Typing beside every scan:** every scan box has an OK button for a typed code, and location steps have a pick list.
- **One window after a scan:** cut, add to or move location, remove from location, and send to Dispatch, Retail, Online or a warehouse, without leaving the page.
- **Warehouses:** Warehouse 1 (Vadgaon), Warehouse 2 and Warehouse 3, with no locations inside; Settings can rename them and add more. Pieces there stay in stock.
- **Find stock:** the client's status list (All locations, In warehouse, Open location, Online, Retail sale, each warehouse, Dispatch, Rebook, Finished, more), shirting (R codes) or suiting (S codes), "At least (m)", `*` for all stock, choose columns, Excel download with the header frozen, and a picture to share on WhatsApp.
- **Locations page:** search, and boxes or a list.

### Shared phones on Wi-Fi

Phones without a SIM work as scanners on the same Wi-Fi as the computer that runs the app. Open `http://<computer's IP>:3000` in Chrome; each worker taps their name, types their PIN and signs out after. Typing a code always works. The phone camera needs HTTPS, so on plain `http://` over Wi-Fi use a Bluetooth barcode scanner paired to the phone (it types like a keyboard), or serve the app over HTTPS.

## Screens

| Screen | Who | What it does |
|---|---|---|
| Home | All | Scan box and the job tiles. Supervisors see today's count and problems. |
| Scan | All | One box for any label. A roll or piece shows where it is, meters left, and only the next jobs that make sense. A rack shows what's in it. |
| New rolls | All | A delivery: merchant, invoice, date, one row per roll (material no., mill roll no., batch, category A–J, count, construction, finish, remark, mill meters). Import the mill's packing list (XLS, XLSX, CSV) to fill the rows. The 0.4 m trim comes off every roll. Saves, gives each roll a code, and opens the labels. |
| Put in rack | All | Scan the rack, then any number of rolls. Each goes into that rack until a different rack is scanned. A roll already in another rack is moved and the move is logged. |
| Take out | All | Scan the roll, then the rack it came from. If they don't match: "R7KQ2M4 is listed in K-A01-3, you scanned K-B04-1", logged, and two choices: put it back and look again, or record where it was really found. |
| Cut | All | Scan the roll, or scan a rack or spot to list every roll and piece in it with meters left. The owner can also type the mill's material no. Choose taga, thaan or cut piece, type the meters, choose where it's going if known. Refuses a cut longer than what's left. Prints the child label. Then: back to a rack, or keep at the table. |
| Send | All | Scan one or many pieces, choose dispatch, retail, online (Meesho, Amazon, Flipkart), sample, Vadgaon or other, and write the reference (bill no., order no., person). Dispatch also asks the dispatch type (transport, courier, hand delivery, customer pickup; editable). Sending to Vadgaon keeps the pieces in stock there. "Storage" goes to Put in rack (a rack or a spot). |
| Return | All | Scan the piece, choose why it came back and its condition: good, damaged (kept apart) or short (type the meters that came back; the shortage is logged). |
| Move | All | Put in rack for a roll that's already racked: scan the new rack and the roll. |
| Kundli | All | Now (status, rack or destination, meters left of usable), birth details, family tree with every child and where it is, meter check (usable = left + in pieces + found short), and every event with who and when. Mill numbers only for the owner. Supervisors can mark damaged; the owner can correct meters after a re-measure. |
| Find stock | All | Search by our code (the owner can also search by the mill's material no.), filter by status, kind, category, rack and meters. Excel export for owner and supervisor (mill roll and material numbers only for the owner). |
| Racks | All | Every rack and spot (open area, under the table) with pieces and meters, and what is at Vadgaon. Supervisors add racks and spots and print their labels. |
| Daily view | Owner, supervisor | Day totals (rolls received, meters cut, pieces sent by destination, returns, wrong rack scans), problems first (wrong racks, short and damaged returns, reprinted labels, corrections, samples out longer than the alert days), then every entry with filters. Any date or range, Excel export. |
| Labels | Owner, supervisor | Reprint a label by scanning or typing the old code; the reprint is logged. Recent labels. |
| Settings | Owner | People, roles and PINs; trim, alert days, categories, online sites, return reasons; destinations (name, what to write down, whether it's required, whether to flag when out long, whether suiting can go); merchants. |

## Codes

| Code | What it is |
|---|---|
| `R7KQ2M4` | Roll: R, 5 random characters, 1 check character. About 33 million codes; a draw that already exists is thrown away. |
| `S4HD9W2` | Suiting book fold (arrives already folded, so it starts at book fold). |
| `R7KQ2M4-01` | First piece made from that roll (taga, thaan or cut piece). Up to 99 per roll. |
| `R7KQ2M4-01-02` | Second piece cut from that piece. |
| `R7KQ2M4-01-02-03` | A piece cut from that one, for example after it came back. Four levels at most. |
| `K-A01-3` | Rack A01, shelf 3. |
| `K-OPEN-1` | A spot that isn't a rack, like the open area (its name is on the label). |

Random codes are used instead of a running number so the codes say nothing about how many rolls came in or when. The kind (taga, thaan, cut piece) is saved with the code and printed on the label, not built into it.

## Labels and hardware

- **Scanner:** a wireless handheld 2D scanner in keyboard (HID) mode. It types the code and presses Enter into whatever box is open, so no driver is needed. The app also catches a scan when the focus is on a button. Phone camera scanning is the backup (the Camera button on every scan box; Chrome on Android reads barcodes itself, other browsers use ZXing).
- **Printer:** a 4-inch thermal printer, 203 dpi, thermal transfer with a wax-resin ribbon so labels last on stored rolls.
- **Labels:** roll and rack labels 75 × 50 mm, piece labels 50 × 25 mm. Each has one Code 128 barcode with our code, the code in large type, and a few plain facts: roll labels show kind, category, count, usable meters, inward date and rack; piece labels show kind, meters, date made and destination. Never the mill's name or numbers.
- **Printing:** the Print button opens the browser's print window with each label sized to its own page; choose the label printer there (install the printer's driver with the label sizes). For Zebra-language printers there is also a **ZPL file** button that gives the same labels as ZPL at 203 dpi.

Try the printer with a test label before going live, since label stock and printer drivers differ.

## Data

- One `Item` table holds rolls, suiting, tagas, thaans and cut pieces, each pointing to its parent.
- `MillRef` holds the mill's numbers, owner-only, kept apart so staff screens and exports never read it.
- `Event` is append-only: every inward, label, put-away, take-out, wrong rack, cut, piece made, send, return, move, damage mark and correction, with who, when, racks, meters, destination and reference. Nothing is edited or deleted; a correction is a new event. Each item's status and rack change in the same database transaction as its event.
- Meters are stored as whole centimetres (99.6 m is 9960), so sums never drift.

## Client answers (Dec 2026)

The plan's open questions, as the client answered them:

1. **Fold steps:** rolls are cut straight into thaans (book folds) or cut pieces. Taga stays available. A piece can be cut up to four levels deep (`R7KQ2M4-01-02-03`), so a piece that comes back can be cut again.
2. **Mill label:** covered by our label.
3. **Finding rolls when cutting:** staff use our code and the rack no. Scanning a rack on the Cut screen lists every roll and piece in it. Only the owner can search by the mill's material no. (on Cut and Find stock).
4. **Trim:** 0.4 m comes off every roll, suiting too (a setting).
5. **Vadgaon:** a second godown run like a stock keeper, with no rack checks. Sending to Vadgaon marks pieces **At Vadgaon**: still in stock, can be cut, sent on, or brought back to a main rack by Put in rack. A piece cut at Vadgaon stays at Vadgaon.
6. **Storage:** a rack or a spot in the godown, like the open area or under the cutting table. Spots are added on the Racks page (short code `OPEN` makes `K-OPEN-1`), get a label, and are scanned like racks.
7. **References:** dispatch needs the dispatch type, the customer and the bill no.; online needs the site and order no.; samples need the person; other needs where and why. All editable in Settings.
8. **Returns:** a damaged piece is noted on return (it shows on the daily view), kept in a spot like the open area, then racked and sold or cut again under its own code, which differs from its roll's. A supervisor can still put a piece on hold with Mark damaged.
9. **Staff and devices:** 3 to 5 people at once, on Wi-Fi with mobile data as backup. The app works the same on either.
10. **Mill numbers:** only the owner and the owner's partners. Give each partner an "Owner or partner" login in Settings.
11. **Count:** still to confirm. For now it is the yarn count, a whole number, copied from a roll to its pieces.
12. **Existing stock:** about 400 rolls. Enter them as deliveries (one per invoice, or one "opening stock" invoice per merchant), using the packing list import where the mill's file is at hand, and print labels in batches from the New rolls screen.

Also assumed: samples (and "other") are flagged on the daily view when out longer than 7 days (a setting); a roll whose last meters are cut is marked **used up** and taken off its rack.

## Tech

Next.js 15 (App Router, server actions), React 19, TypeScript, Tailwind CSS 4, Prisma 6 with PostgreSQL. Sign-in is a signed HTTP-only cookie (jose) with bcrypt-hashed PINs. Barcodes are drawn by bwip-js; the camera backup uses the browser's BarcodeDetector or ZXing. The mill packing list import (XLS, XLSX, CSV) is reused from RollCall.

```
prisma/schema.prisma        data model (Item, MillRef, Event, Inward, Merchant, Rack, Label, User, Setting)
prisma/seed.ts              demo data with ten days of history, made through the same services the app uses
src/lib/codes.ts            our codes, check character, reading a scan
src/lib/services/tracking.ts  every floor action (inward, put-away, take-out, cut, send, return, fixes, kundli)
src/lib/i18n.ts             English, Hindi and Marathi button words
src/components/flows/       the floor screens (scan, put away, take out, cut, send, return, new rolls)
src/app/(app)/              pages
src/app/api/                labels as ZPL, Excel (CSV) exports
tests/                      code, meter and packing list tests, and a full database flow test
```

## Run it

You need Node.js 20+ and PostgreSQL 14+.

```bash
# 1. Database
createuser -P rolls                 # password: rolls (or change DATABASE_URL)
createdb -O rolls roll_tracking

# 2. Settings
cp .env.example .env                # then set AUTH_SECRET and SHOP_NAME

# 3. Install, create the tables, load the demo
npm install
npx prisma migrate deploy
npm run db:seed

# 4. Start
npm run dev                         # http://localhost:3000
```

**Moving from the old RollCall app in the same folder?** Its database has different tables. Check with `grep DATABASE_URL .env`: if it ends in `textile_inventory`, that is RollCall's. Make a new database (step 1), point `DATABASE_URL` in `.env` at it, then run step 3 again. If the sign-in screen shows names like Rakesh Agarwal, the app is still reading RollCall's database. `npm run dev` now refreshes the Prisma client by itself, so an old client can't be left behind.

**Demo logins** (tap the name, type the PIN): Rajesh Patil, owner, `1111` · Sunita Jadhav, supervisor, `2222` · Ganesh More and Imran Shaikh, staff, `3333`. All demo data is made up.

For the godown: `npm run build && npm start` on a PC or small server on the godown's network, then open it in Chrome on the phones and desk PCs. Before real use, run `npx prisma migrate deploy` on an empty database without the seed, set `DEMO_MODE="0"` and a long random `AUTH_SECRET`, make the first owner login with `npm run create-owner -- "Owner name" 4821`, then add the real people and racks in Settings and Racks and print the rack labels.

### Tests

```bash
npm test            # codes and check character, meters, packing list reading (no database)
npm run test:db     # a roll's whole life against PostgreSQL: put DATABASE_URL for a throwaway database
                    # whose name contains "test" in .env.test (the test empties its tables first)
npm run lint        # type check
```
