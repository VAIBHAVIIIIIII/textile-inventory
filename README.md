# RollCall roll tracking

Barcode roll tracking for a textile godown. Every roll that comes in gets **our own random code and label**, and every scan after that is saved, so any roll or cut piece can be looked up with its full history (its *kundli*).

- **Our code, not the mill's.** A roll gets a random code like `R7KQ2M4`. The mill's material no., roll no. and batch no. are kept apart, visible only to the owner, and never printed on a label or put in a code. Nothing on the label leads back to them.
- **Children carry the parent's code.** A taga, thaan or cut piece made from that roll gets `R7KQ2M4-01`, with its own label, so it can be followed to dispatch, a return or a rack.
- **Racks are checked by scanning.** Put away: scan the rack, then the roll. Take out: scan the roll, then the rack. A wrong rack is caught, logged and shown to the owner.
- **The owner sees everything.** A daily view of every inward, move, cut, dispatch and return, problems first, and the history of any code.

Built from the plan in the Claude Doc *Barcode roll tracking system plan*. This is a new app; the old RollCall inventory app is untouched.

## Made for the godown floor

Many people using it may not read much, so the floor screens are built around scanning, not typing:

- One big job per screen, with a colour each: blue **Put in rack**, violet **Take out**, amber **Cut**, green **Send**, rose **Return**, teal **Move**, indigo **New rolls**.
- Every scan gives a beep, a buzz on phones, and a large coloured result with a word and an icon (DONE / CHECK / PROBLEM), never colour alone.
- Big buttons and big text; codes in a clear monospaced font; tables with large rows.
- Sign-in by tapping your name and typing a 4 to 6 digit PIN on big number keys. Five wrong PINs lock that login for 5 minutes.
- Buttons and headings in **English, Hindi or Marathi** (switch at the top). The English word stays under the translated one, so supervisors and staff can talk about the same button.
- Typing mistakes are caught: codes use no I, L, O or U, and the last character is a check character, so one wrong or swapped character is refused before anything is saved.

## Screens

| Screen | Who | What it does |
|---|---|---|
| Home | All | Scan box and the job tiles. Supervisors see today's count and problems. |
| Scan | All | One box for any label. A roll or piece shows where it is, meters left, and only the next jobs that make sense. A rack shows what's in it. |
| New rolls | All | A delivery: merchant, invoice, date, one row per roll (material no., mill roll no., batch, category A–J, count, construction, finish, remark, mill meters). Import the mill's packing list (XLS, XLSX, CSV) to fill the rows. The 0.4 m trim comes off every roll. Saves, gives each roll a code, and opens the labels. |
| Put in rack | All | Scan the rack, then any number of rolls. Each goes into that rack until a different rack is scanned. A roll already in another rack is moved and the move is logged. |
| Take out | All | Scan the roll, then the rack it came from. If they don't match: "R7KQ2M4 is listed in K-A01-3, you scanned K-B04-1", logged, and two choices: put it back and look again, or record where it was really found. |
| Cut | All | Scan the roll, or type the mill's material no. to list every roll of it with meters left and rack. Choose taga, thaan or cut piece, type the meters, choose where it's going if known. Refuses a cut longer than what's left. Prints the child label. Then: back to a rack, or keep at the table. |
| Send | All | Scan one or many pieces, choose dispatch, retail, online (Meesho, Amazon, Flipkart), sample, Vadgaon or other, and write the reference (bill no., order no., person). "Storage" goes to Put in rack. |
| Return | All | Scan the piece, choose why it came back and its condition: good, damaged (kept apart) or short (type the meters that came back; the shortage is logged). |
| Move | All | Put in rack for a roll that's already racked: scan the new rack and the roll. |
| Kundli | All | Now (status, rack or destination, meters left of usable), birth details, family tree with every child and where it is, meter check (usable = left + in pieces + found short), and every event with who and when. Mill numbers only for the owner. Supervisors can mark damaged; the owner can correct meters after a re-measure. |
| Find stock | All | Search by our code or the mill's material no., filter by status, kind, category, rack and meters. Excel export for owner and supervisor (mill numbers only for the owner, only with `?mill=1`). |
| Racks | All | Every rack with pieces and meters, main godown and Vadgaon. Supervisors add racks and print rack labels. |
| Daily view | Owner, supervisor | Day totals (rolls received, meters cut, pieces sent by destination, returns, wrong rack scans), problems first (wrong racks, short and damaged returns, reprinted labels, corrections, samples out longer than the alert days), then every entry with filters. Any date or range, Excel export. |
| Labels | Owner, supervisor | Reprint a label by scanning or typing the old code; the reprint is logged. Recent labels. |
| Settings | Owner | People, roles and PINs; trim, alert days, categories, online sites, return reasons; destinations (name, what to write down, whether it's required, whether to flag when out long, whether suiting can go); merchants. |

## Codes

| Code | What it is |
|---|---|
| `R7KQ2M4` | Roll: R, 5 random characters, 1 check character. About 33 million codes; a draw that already exists is thrown away. |
| `S4HD9W2` | Suiting book fold (arrives already folded, so it starts at book fold). |
| `R7KQ2M4-01` | First piece made from that roll (taga, thaan or cut piece). Up to 99 per roll. |
| `R7KQ2M4-01-02` | Second piece made from that taga. Three levels at most (roll → taga → thaan). |
| `K-A01-3` | Rack A01, shelf 3. |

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

## Assumptions (the plan's open questions, with the defaults used)

Easy to change once the client answers:

1. **Fold steps:** any child from any parent, up to three levels (roll → taga → thaan). A thaan can be cut straight from a roll.
2. **Mill label:** covered by our label. The app doesn't need it either way; if it stays visible, buyers can read it.
3. **Material lookup when cutting:** staff scan or type the mill's **material no.** (or the mill's barcode text) to list matching rolls. They see our codes and meters, not the mill numbers.
4. **Trim on suiting:** no (a setting).
5. **Vadgaon:** a second godown with its own racks (`K-V01-1` …). Sending to Vadgaon marks pieces as in transit; scanning a Vadgaon rack there puts them away.
6. **Storage:** means back into a rack, so it goes to Put in rack.
7. **References:** dispatch needs customer and bill no.; online needs the site and order no.; samples need the person; other needs where and why; retail and Vadgaon are optional. All editable in Settings.
8. **Returns:** whoever scans it records the condition; damaged pieces are kept apart and can be cleared by a supervisor after a check. Damaged pieces can't be cut or sent until cleared.
9. **Staff and devices:** up to about 5 people scanning at once, with signal across the godown. Two people scanning the same roll at the same moment is handled safely (the second gets a clear message).
10. **Mill numbers:** only the owner sees them.
11. **Count:** the yarn count, a whole number, copied from a roll to its pieces.
12. **Existing stock:** enter it as deliveries (one per invoice, or one "opening stock" invoice per merchant) and print labels in batches.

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

**Demo logins** (tap the name, type the PIN): Rajesh Patil, owner, `1111` · Sunita Jadhav, supervisor, `2222` · Ganesh More and Imran Shaikh, staff, `3333`. All demo data is made up.

For the godown: `npm run build && npm start` on a PC or small server on the godown's network, then open it in Chrome on the phones and desk PCs. Before real use, run `npx prisma migrate deploy` on an empty database without the seed, set `DEMO_MODE="0"` and a long random `AUTH_SECRET`, make the first owner login with `npm run create-owner -- "Owner name" 4821`, then add the real people and racks in Settings and Racks and print the rack labels.

### Tests

```bash
npm test            # codes and check character, meters, packing list reading (no database)
npm run test:db     # a roll's whole life against PostgreSQL: put DATABASE_URL for a throwaway database
                    # whose name contains "test" in .env.test (the test empties its tables first)
npm run lint        # type check
```
