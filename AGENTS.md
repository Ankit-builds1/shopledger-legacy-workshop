# ShopLedger

ShopLedger is a wholesale and retail point-of-sale app for inventory, GST invoicing, and Khata (customer credit).

## Stack

Node.js with CommonJS, Express 4, and body-parser 1. The browser UI uses plain HTML, CSS, and JavaScript. The app stores its state in the tracked JSON file `data/db.json`.

## Module map

- `server.js` serves the browser UI in `public/`, mounts the API routers under `/api`, and serves printable invoices.
- `routes/products.js` exposes the catalog and coupons. `routes/orders.js` handles order placement, history, and cancellation. `routes/customers.js` handles Khata accounts and settlements. `routes/reports.js` serves dashboard totals, GST reconciliation, cart previews, and the admin export.
- `lib/pricing.js`, `lib/coupons.js`, and `lib/tax.js` calculate checkout totals. `lib/inventory.js` handles stock. `lib/orders.js`, `lib/dates.js`, and `lib/ledger.js` handle order records, date handling, and Khata balances.
- `lib/invoice.js` calculates and renders printable invoices. `lib/reports.js` computes summaries and reconciliation. `lib/store.js` reads and writes `data/db.json`. `config.js` holds the port, shop details, GST slabs, coupon definitions, and inventory defaults.

## Commands

Run these from the ShopLedger repository root.

| Command | Current behaviour |
| --- | --- |
| `npm install` | Installs the dependencies declared in `package.json`. |
| `npm start` | Runs `node server.js`. The default URL is `http://localhost:3000`. Set `PORT` to override the port. |
| `npm test` | Runs a placeholder script that exits with code 1. The repo has no checked-in test suite. |
| `node --test` | Runs characterization tests written with Node's built-in test runner once those tests exist. |

## Rules for changes

1. Write characterization tests that capture current behaviour before changing it.
2. Change only the module the ticket is about.
3. Tests must never read or write `data/db.json`. Use in-memory fixtures or separate test files.
4. Add no dependencies.
