<div align="center">
  <img src="docs/images/logo.svg" width="104" alt="Phone and wrench logo" />
  <h1>Mobile Repair Shop Manager</h1>
  <p>Free, open source app to run your mobile repair and accessories shop: repair jobs, billing, stock and staff, all from your phone.</p>
  <p>
    <a href="#try-the-demo"><img src="docs/images/button-demo.svg" alt="Live Demo" width="168" /></a>
    <a href="#features"><img src="docs/images/button-features.svg" alt="Features" width="168" /></a>
    <a href="docs/SETUP.md"><img src="docs/images/button-setup.svg" alt="Setup Guide" width="168" /></a>
    <a href="#screenshots"><img src="docs/images/button-screenshots.svg" alt="Screenshots" width="168" /></a>
  </p>

[![CI](https://github.com/SunilBB07/mobile-repair-shop/actions/workflows/ci.yml/badge.svg)](https://github.com/SunilBB07/mobile-repair-shop/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

  <img src="docs/images/hero.png" alt="Dashboard showing fictional repair jobs and daily shop totals" width="100%" />
</div>

## What is this?

A simple place to manage your mobile shop.<br />
Keep repairs, bills, stock and customer records together.<br />
Open it on a phone, tablet or computer.

## Contents

[Who is it for?](#who-is-it-for) · [Why use it](#why-use-it) · [Features](#features) · [Screenshots](#screenshots) · [How it works](#how-it-works) · [Try the demo](#try-the-demo) · [Deploy your own](#deploy-your-own) · [Setup guide](docs/SETUP.md) · [User guide](docs/USER_GUIDE.md) · [FAQ](#faq) · [Contributing](#contributing) · [License](#license)

## Who is it for?

- Mobile repair shops.
- Accessory shops.
- Small mobile stores in India.

Each installation is for **one shop**. It is not a multi-shop service.

## Why use it

<table>
  <tr><td width="50%"><b>Track every repair</b><br />Know which phones are waiting, being repaired or ready.</td><td><b>Fast billing and POS</b><br />Make repair bills and counter sales.</td></tr>
  <tr><td><b>Smart stock with compatible models</b><br />Find parts by model, brand and quality.</td><td><b>Staff roles</b><br />Give each person the access they need.</td></tr>
  <tr><td><b>Customer tracking link</b><br />Share repair updates without giving staff access.</td><td><b>Install on phone like an app</b><br />Open it from your Android home screen.</td></tr>
</table>

## Features

### Repairs
- Job sheets with device details, condition, accessories, estimate and advance.
- Repair status history, technician assignment and expected delivery.
- Photos, signatures, device lock details and printable job cards.
- Customer tracking links, QR codes and WhatsApp messages.

### Sales
- Repair invoices and counter-sale POS.
- Cash, UPI, card, bank and due payments.
- Payment collection, returns and invoice cancellation controls.
- GST settings, discounts and printable invoices.

### Stock
- Spare parts, accessories, tools and other items.
- Compatible phone models, brand, quality, rack and barcode fields.
- Supplier records, purchases, stock movements and low-stock lists.

### Business reports
- Sales, repair, expense, stock, purchase and customer-due reports.
- Daily collection and cash check with Day Close.
- Customer records, expenses, audit log and backup screens.
- Optional scheduled backups with a separately configured Worker secret.

### Staff and Security
- Owner and staff access, plus database permission controls.
- Staff invitations through a protected Supabase Edge Function.
- Supabase authentication, database access policies and private storage.
- Your own backend. No shared customer database managed by this repository.

> These are connected-app features. The local demo intentionally supports only part of the app. Review [SECURITY.md](SECURITY.md) before production use.

## Screenshots

Original captures of this app using fictional demo records. No real customer data.

<table>
  <tr><th>Dashboard</th><th>Repair jobs</th><th>Job detail</th></tr>
  <tr><td><img src="docs/images/screenshots/dashboard.png" width="230" alt="Phone dashboard" /></td><td><img src="docs/images/screenshots/jobs.png" width="230" alt="Phone repair job list" /></td><td><img src="docs/images/screenshots/job-detail.png" width="230" alt="Phone repair details" /></td></tr>
  <tr><th>Stock</th><th>Customers</th><th>Shop settings</th></tr>
  <tr><td><img src="docs/images/screenshots/stock.png" width="230" alt="Stock on phone" /></td><td><img src="docs/images/screenshots/customers.png" width="230" alt="Customer list on phone" /></td><td><img src="docs/images/screenshots/settings.png" width="230" alt="Shop settings on phone" /></td></tr>
</table>

More screens and daily instructions: [User Guide](docs/USER_GUIDE.md).

## How it works

```mermaid
flowchart LR
    A[Customer brings phone] --> B[Job sheet created]
    B --> C[Repair status updates]
    C --> D[Bill and delivery]
```

## Get started in 15 minutes

Allow about 15 minutes if your accounts are ready. First-time setup or email delivery may take longer.

1. Create your own free Supabase project.
2. Run the database files and set up the owner account.
3. Deploy the staff invitation function.
4. Connect your GitHub copy to Cloudflare Workers and add public environment variables.
5. Sign in, enter your shop details and add your first repair.

**Follow the [click-by-click Setup Guide](docs/SETUP.md).** No source-code editing is needed for everyday work. Setup needs a computer and some copy-and-paste steps. Ask a developer if needed.

## Try the demo

**Run it on your computer. No Supabase account, API key or `.env` file is needed.** The Live Demo button leads to these instructions; there is no hosted public demo yet.

Install Node.js 22 LTS, download and extract this repo (or clone it), and open a terminal inside the project folder. Run this one command:

```sh
npm install && npm run demo
```

Open **http://localhost:5173** (or the address printed in the terminal).

| Demo account | Email | Login |
| --- | --- | --- |
| Owner | `owner@example.com` | **Send OTP** → enter `123456` → **Sign In** |
| Staff | `staff@example.com` | **Send OTP** → enter `123456` → **Sign In** |

You can also choose **Email + Password** and enter either demo email with any password of at least 6 characters. No email is sent and these accounts cannot log in to a real shop database.

### What you can explore

- **10 repair jobs** across all nine statuses and **10 fictional customers**.
- **5 sample invoices** with Cash, UPI and Card payments, plus an outstanding balance.
- **15 stock items** across spare parts, accessories and tools, with brands and compatible models.
- **3 suppliers** and **2 expenses**.
- A populated dashboard, sales report, invoice details and daily cash summary. Totals come from the sample records, not decorative numbers.

Data stays in your browser's local storage. Clear this site's data to reset it. Built-in sample records refresh each day and when first upgraded; your own added records are preserved. Figures are examples, not financial advice.

Demo checkout/payment writes, returns, live customer tracking, staff invitations, account administration and backups still require Supabase. Some other demo reports remain limited. **Demo mode is development-only**: production builds never enable mock authentication, even with `--mode demo`. Do not use the development server for real shop data.

## Deploy your own

Want a private installation for your shop? Use your own Supabase and Cloudflare accounts. No credentials for the author's services are included.

[![Deploy to Cloudflare Workers](docs/images/button-deploy.svg)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2FSunilBB07%2Fmobile-repair-shop)

1. **Create the database.** Follow [Setup Part A](docs/SETUP.md#part-a--create-your-supabase-database) to run the migrations and create your owner login.
2. **Prepare staff invitations.** Follow [Setup Part B](docs/SETUP.md#part-b--deploy-the-invite-staff-edge-function). The GitHub deployment workflow is manual and optional.
3. **Deploy the app.** The button opens Cloudflare's repository deployment flow. Configure the build and public environment variables using [Setup Part C](docs/SETUP.md#part-c--deploy-on-cloudflare-workers). If the button is not available for your account, use the dashboard's **Workers & Pages → Import a repository** flow instead.
4. **Finish configuration.** Add your final app URL to Supabase redirects and the function's allowed origin. Sign in and save your shop profile.

The button does **not** provision Supabase, create users, or configure secrets for you. Complete the setup guide before using real customer data. Hosting providers have their own limits and charges.

## For developers

```sh
npm ci
cp .env.example .env.local
# Fill in your own public Supabase values and site URL.
npm run dev
npm run build
npm run preview
```

Node.js 22 is used in CI. Production assets are written to `dist/`. Cloudflare serves them through `src/worker/index.ts`. See [Setup](docs/SETUP.md) for deployment and optional backups.

Shop name, phone, address and logo are managed in **Settings → Shop Profile**. Optional `VITE_SHOP_*` values supply defaults when a setting does not exist. These build-time values are public. Never put secrets in them.

## Hindi mein samjhein

यह ऐप आपकी मोबाइल दुकान का काम आसान करता है।<br />
हर रिपेयर की पर्ची और स्थिति एक जगह रखें।<br />
बिल बनाएं और सामान का स्टॉक देखें।<br />
स्टाफ को उनके काम के हिसाब से अनुमति दें।<br />
फोन की होम स्क्रीन पर लगाएं और रोज़ इस्तेमाल करें।

## FAQ

**Is it free?** Yes. The code is free under the MIT License. Supabase, Cloudflare, email and domain providers have their own limits and charges. Check their plans before use.

**Do I need coding?** Not for daily shop work. Initial setup includes database SQL and deployment steps. A developer can help you do this once.

**Where is my data stored?** In your own Supabase project and its storage buckets. The local demo stores fictional data only in your browser.

**Does it work offline?** The installed app caches its interface after an online visit. Real shop records and changes need internet. It does not offer a reliable offline transaction queue or automatic offline sync.

**Can staff use it?** Yes. An owner can add staff and set permissions. Each staff member uses their own login. Invitations need the Edge Function.

## Tech stack

![React 18](https://img.shields.io/badge/React-18-149eca?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06b6d4?logo=tailwindcss)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e?logo=supabase)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare)
![PWA](https://img.shields.io/badge/PWA-Installable-5a0fc8)

## Roadmap

Ideas, not delivery promises:

- [ ] Automated database and role-permission integration tests.
- [ ] Extend demo checkout, returns and reporting workflows.
- [ ] Better offline workflows with safe conflict handling.
- [ ] More language choices and accessibility testing.
- [ ] Easier first-owner onboarding and deployment checks.

## Contributing

Bug reports, documentation fixes and translations are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md). Report sensitive issues privately using [SECURITY.md](SECURITY.md), not a public issue.

## License

[MIT](LICENSE) · Copyright 2026 Sunil.

## Author

**Sunil · Gujarat, India** · [GitHub](https://github.com/SunilBB07)
