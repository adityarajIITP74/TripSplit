# TripSplit

Plan a multi-stop group trip, share expenses with the travelers who participated, and settle the final balance.

**[Open the live Rajasthan demo](https://tripsplit-rajasthan.vercel.app)**

![Rajasthan trip overview](docs/overview.jpg)

## Try the demo

Open the app to start a private Rajasthan trip with three travelers. Insert Ajmer between Jaipur and Pushkar. Select **Invite**, open the copied link in a different browser profile, and join as Neha. Add a ₹1,200 scooter rental paid by Karan and split among all four after Neha joins. Close as Aman to see ₹12,600 in total costs. Karan owes Aman ₹2,900, Riya owes Aman ₹1,700, and Neha owes Aman ₹300.

## Features

- Shared route editing with six travel modes, stop times, duration and notes.
- Invite links, admin and member roles, joining and departure timestamps, and automatic refresh.
- Equal or exact expense shares, fixed costs, category and daily charts, running balances and settlement instructions.
- Extras include a split simulator, a personal budget saved on the device, destination suggestions, map directions, ledger search and filters, itemized traveler statements, a printable report, CSV export and copyable payment instructions.

## How splitting works

An expense defaults to travelers whose membership was active at its effective time. An admin may explicitly include an out-of-window participant when recording the expense. Saved shares persist when membership changes. Amounts use integer minor units. Equal splits distribute leftover units in stable participant order. Exact shares must sum to the total.

Each balance is the amount paid minus the person's consumed share. Opposing debts cancel. For up to 12 nonzero balances, subset dynamic programming finds a settlement with the minimum number of transfers. Larger groups use deterministic debtor-creditor matching. Trip revisions guard concurrent writes, and independent new expenses can be merged safely.

## Run and test locally

Install Node.js 24 or later. Run these commands from the repository root.

    npm test
    npm start

Visit http://localhost:3000. The development server stores data in SQLite. PORT is optional and defaults to 3000. No npm dependencies or API keys are required.

## Production stack

The frontend uses browser JavaScript, HTML and CSS. Vercel serves the public directory and the same-origin API adapter under api/. The adapter forwards trip operations to the existing Cloudflare Worker and its D1 database. To deploy an independent backend, use backend/worker.mjs as the Worker entry, bind D1 as DB, and update the service URL in the Vercel adapter. The backend initializes its schema on first use.

The header image is AI-generated. Backend tests use Node’s built-in test runner and SQLite implementation.
