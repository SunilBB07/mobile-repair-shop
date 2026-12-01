# Public project preparation — final check

Date: 2026-12-01. Work stays on the assigned working branch. No live database, deployed app, GitHub About settings, release or repository secrets were changed.

## Folder check

All requested folders existed at the start. Nothing was missing:

- `src/`
- `supabase/migrations/`
- `supabase/functions/`
- `supabase/seed/`
- `public/`
- `.github/`
- `templates/`

## Scope

Shop-specific configuration and public contact literals were replaced with generic defaults or placeholders. Production repair, sales, inventory and authorization rules were not redesigned. Settings/environment branding, invite origin, development-only demo adapters and a WhatsApp invalid-destination guard were the targeted runtime changes.

- Settings supply shop name, phone, address and logo; optional public environment values supply missing defaults.
- Printed invoices and job sheets use configured branding. Project/PWA icons stay generic.
- Site URL falls back to the current origin rather than a particular shop deployment.
- The invite-staff function reads `APP_ORIGIN` from server environment configuration.
- Worker configuration no longer suggests storing a service key as a plain-text repo variable; its asset binding and duplicate compatibility date were cleaned up.
- The production auth/data paths remain Supabase-backed. Demo-only branches make the existing mock data usable in jobs, customer and item lists and navigation.
- Demo billing writes, live tracking, account administration, staff invites and most reports remain limited; the README documents this.

## Privacy and key scan

`python scripts/check-privacy.py` passes on the tracked and non-ignored project working tree:

- No non-placeholder email literals found. Example-domain addresses remain intentionally.
- No phone-like literals found outside the two explicitly synthetic Luhn regression fixtures. The phone-format comment was also sanitized.
- No recognized credential/token/private-key patterns found.
- No legacy shop-name matches found.
- The dependency lockfile's upstream deprecation notice contained a third-party contact email. That contact was removed without changing the dependency version, URL or integrity hash.
- The original three raster mockups were replaced with new app captures. The new artwork and screenshots use fictional records. Binary images are not OCR-scanned by the script.
- `.env.example` contains public placeholders only. Environment files, caches, dependencies and build output are ignored.

**Important:** A fixed lock-encryption key existed in the old initial migration. New installs now generate a random database key. Existing deployed databases and Git history were not changed. Treat the historical key as exposed. Do not rotate a running database blindly; saved device locks need a tested re-encryption plan. `SECURITY.md` also flags existing Settings/key-helper grants for security review. This is a working-tree cleanup, not proof that history, deployments or all application permissions are safe.

## Checks performed

| Check | Result |
| --- | --- |
| `npm ci` with the committed lockfile | Pass |
| `npm run build` (`tsc -b && vite build`) | Pass, zero errors |
| Owner demo email-code login | Pass |
| Staff demo password login | Pass |
| Fictional seed data and More-menu navigation | Pass |
| Shop profile save and persistence after reload | Pass |
| Browser requests during owner demo flow | No Supabase requests |
| Browser smoke/screenshot runtime errors | None observed |
| Eight screen capture routes | Pass |
| Production mock-auth/fixture exclusion | Pass |
| Production build using `--mode demo` | Mock auth and fixtures still excluded |
| Relative documentation links and SVG parsing | Pass |
| Open Graph image | PNG, exactly 1200 × 630 |
| `git diff --check` | Pass |
| Live Supabase migration / Edge Function deployment | Not run |
| Live Cloudflare deployment / backup restore | Not run |

The build retains a non-fatal Vite warning about a module imported both statically and dynamically. `npm ci` reports a deprecated transitive glob package. `npm audit` reports **6 moderate**, **0 high**, **0 critical** dependency findings at this check; **2 moderate** are in the production dependency graph. Affected package entries include react-router, react-router-dom, glob, minimatch, vite-plugin-pwa and workbox-build. No forced major-version upgrade was applied during this no-business-logic-change task. Review these separately before production use.

Optional browser scripts use Playwright and server Chromium installed without saving them as app dependencies. CI intentionally requires only `npm ci` and `npm run build`.

## GitHub About suggestions

**Description:** Free, open source mobile repair and accessories shop manager. Track repairs, billing, stock and staff from your phone.

**Website:** Until there is a verified public app deployment, use https://github.com/SunilBB07/mobile-repair-shop#readme. Replace it with the actual public Cloudflare app URL after deployment. The README Live Demo button currently opens local-demo instructions rather than an unverified old shop URL.

**Eight topics:** `mobile-repair`, `shop-management`, `pos`, `inventory-management`, `pwa`, `react`, `typescript`, `supabase`.

## Every changed or added file

82 files, including this report:

- `.env.example`
- `.github/ISSUE_TEMPLATE/bug_report.md`
- `.github/ISSUE_TEMPLATE/feature_request.md`
- `.github/pull_request_template.md`
- `.github/workflows/ci.yml`
- `.github/workflows/deploy-invite-staff.yml`
- `.gitignore`
- `CHANGELOG.md`
- `CODE_OF_CONDUCT.md`
- `CONTRIBUTING.md`
- `LICENSE`
- `README.md`
- `SECURITY.md`
- `docs/PROJECT_CHECK.md`
- `docs/SETUP.md`
- `docs/USER_GUIDE.md`
- `docs/images/button-demo.svg`
- `docs/images/button-features.svg`
- `docs/images/button-screenshots.svg`
- `docs/images/button-setup.svg`
- `docs/images/hero.png`
- `docs/images/logo-dark.svg`
- `docs/images/logo.svg`
- `docs/images/screenshots/customers.png`
- `docs/images/screenshots/dashboard.png`
- `docs/images/screenshots/job-detail.png`
- `docs/images/screenshots/jobs.png`
- `docs/images/screenshots/pos.png`
- `docs/images/screenshots/reports.png`
- `docs/images/screenshots/settings.png`
- `docs/images/screenshots/stock.png`
- `index.html`
- `mockups/dashboard-390.png`
- `mockups/job-detail-390.png`
- `mockups/jobs-list-390.png`
- `package-lock.json`
- `package.json`
- `public/favicon.svg`
- `public/icon-maskable.svg`
- `public/icon.svg`
- `public/og-image.png`
- `scripts/capture-screenshots.mjs`
- `scripts/check-privacy.py`
- `scripts/create-branding.py`
- `scripts/smoke-demo.mjs`
- `src/App.tsx`
- `src/components/PrintJobCard.tsx`
- `src/lib/auth.tsx`
- `src/lib/data.ts`
- `src/lib/format.ts`
- `src/lib/shop-defaults.ts`
- `src/lib/shop.ts`
- `src/lib/strings.ts`
- `src/lib/supabase.ts`
- `src/lib/track.ts`
- `src/lib/whatsapp.ts`
- `src/pages/Backup.tsx`
- `src/pages/CustomerDetail.tsx`
- `src/pages/Customers.tsx`
- `src/pages/Dashboard.tsx`
- `src/pages/DayClose.tsx`
- `src/pages/Dues.tsx`
- `src/pages/Inventory.tsx`
- `src/pages/InvoiceDetail.tsx`
- `src/pages/Items.tsx`
- `src/pages/JobDetail.tsx`
- `src/pages/JobNew.tsx`
- `src/pages/Jobs.tsx`
- `src/pages/Pos.tsx`
- `src/pages/Print.tsx`
- `src/pages/Settings.tsx`
- `src/pages/Suppliers.tsx`
- `src/pages/Track.tsx`
- `src/worker/index.ts`
- `supabase/functions/invite-staff/index.ts`
- `supabase/migrations/0001_init.sql`
- `supabase/migrations/0003_tracking.sql`
- `supabase/migrations/0008_phase6.sql`
- `supabase/migrations/0009_bugfixes.sql`
- `supabase/seed/seed.sql`
- `vite.config.ts`
- `wrangler.jsonc`
