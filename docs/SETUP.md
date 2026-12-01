# Setup Guide

This guide sets up **one shop**. Use a computer for setup. After setup, daily work can be done on a phone.

You need a GitHub account, a Supabase account, a Cloudflare account and an email address you control. Free plans have limits. Check the providers' current prices and quotas. Account creation and email delivery may take longer than 15 minutes.

**Keep customer data out of GitHub.** Never upload database exports, device photos, passwords or `.env.local` files. All example emails and phones in this repo are placeholders. Replace them privately, not in your public fork.

## Before you start

1. On this repository's GitHub page, click **Fork → Create fork**. Keep your copy on GitHub.
2. Install **Node.js 22 LTS** from the official Node.js website if you will use the terminal steps.
3. Click your fork's **Code → Download ZIP**. Extract the ZIP. For developers, cloning the fork is also fine.
4. Open the extracted folder in a terminal. On Windows you can right-click inside the folder and choose **Open in Terminal**.
5. Run `npm ci`. Wait until it finishes. Keep this terminal open.
6. To look around without setting anything up, run `npm run demo`. Stop it with **Ctrl+C** before deploying. Demo data is not a production database.

## Part A — Create your Supabase database

### A1. Create the project

1. Open [Supabase](https://supabase.com) and click **Start your project**.
2. Sign in and create an organization if asked.
3. Click **New project**. Choose your organization.
4. Enter a project name, such as `my-repair-shop`.
5. Make a strong database password. Store it in your password manager. Do not put it in this repository.
6. Pick a nearby region that meets your data requirements. Click **Create new project**.
7. Wait for the project to be ready.

### A2. Run the SQL files, one at a time

SQL is the text that creates the tables and access rules. Use a **new project**, not an unrelated database.

1. Open **SQL Editor → New query** in Supabase.
2. In your local folder, open the first file below in a plain text editor.
3. Copy its **entire contents** into the SQL Editor. Click **Run**.
4. Wait for success. If there is an error, stop and fix it before continuing.
5. Start a new query for each next file, in exactly this order:

| Order | File |
| --- | --- |
| 1 | `supabase/migrations/0001_init.sql` |
| 2 | `supabase/migrations/0003_tracking.sql` |
| 3 | `supabase/migrations/0004_inventory.sql` |
| 4 | `supabase/migrations/0005_billing.sql` |
| 5 | `supabase/migrations/0006_fixes.sql` |
| 6 | `supabase/migrations/0007_phase5.sql` |
| 7 | `supabase/migrations/0008_phase6.sql` |
| 8 | `supabase/migrations/0009_bugfixes.sql` |
| 9 | `supabase/migrations/0010_staff_manage.sql` |
| 10 | `supabase/migrations/0011_inventory_navigation.sql` |

There is no `0002` in the migration folder. `supabase/fixes/0002_fix_broken_auth_users.sql` is a **manual repair tool**, not a migration. Do not run it during normal setup. Do not run `supabase/seed/seed.sql` on a real shop database. It contains test data only.

New installs generate a random lock-encryption key inside the database. Existing installs are not changed by editing this repository. Read [Security](../SECURITY.md) before upgrading an existing shop.

### A3. Register yourself as the owner

The migration adds `owner@example.com` as an **example staff row**. It is not a real login and has no default password.

1. Open **Table Editor → staff**.
2. Find the row with email `owner@example.com`.
3. Change its email to **your own email**, in lowercase. Enter your name and phone privately.
4. Keep `role` as `owner`, `active` as `true` and `can_login` as `true`. Save the row.
5. Go to **Authentication → Users → Add user → Create new user**.
6. Enter the **same email** and a strong, unique password. Choose **Auto Confirm User** if the dashboard offers it.
7. Save. You will use **Email + Password** for the first login.

The app does not let strangers sign up. Both the Auth user and the matching active staff record are required. Use the dashboard to bootstrap the first owner; the staff invitation function needs an owner to exist first.

### A4. Copy the public project values

1. Open the project **Connect** dialog or **Project Settings → API / API Keys** (labels can change).
2. Copy the **Project URL**, such as `https://YOUR-PROJECT-REF.supabase.co`.
3. Copy the **legacy anon key** for the frontend. A publishable key may be used if supported by your project's API configuration; the legacy anon key is the compatible option for this code and function gateway.
4. Store these two values for Part C. They are public browser configuration, not administrator credentials.
5. Never use a **service_role**, **secret**, database password or personal access token as `VITE_SUPABASE_ANON_KEY`.

### A5. Storage and email

1. Open **Storage → New bucket**.
2. Create private buckets named `job-photos`, `signatures`, `item-photos`, `bill-photos` and `backups` for the features you use. Keep **Public bucket off**.
3. Bucket creation alone does **not** grant uploads. In **Storage → Policies**, have your developer configure authenticated read/write policies that follow this app's staff permissions. Never grant anonymous access to repair photos or signatures.
4. Test upload and download using both owner and staff accounts before real work. The migration files do not fully provision Storage policies for you.
5. In **Authentication → Email / SMTP settings**, configure email delivery if you need invitations or email-code login. Built-in email sending may be restricted or rate-limited. Password login does not depend on an OTP email.

## Part B — Deploy the invite-staff Edge Function

This small backend function securely creates staff accounts. It must stay on Supabase, not in the browser.

### B1. Deploy from your computer

In the terminal opened in your project folder, run each line separately:

```sh
npx supabase login
npx supabase functions deploy invite-staff --project-ref YOUR-PROJECT-REF
```

- The first command opens a browser sign-in. Follow its instructions. Never paste the access token into an issue or chat.
- Replace `YOUR-PROJECT-REF` with the identifier in **Supabase → Project Settings → General**. It is the part before `.supabase.co` in the project URL.
- The deploy command uploads `supabase/functions/invite-staff/index.ts`.

### B2. Set the allowed app address

After Part C gives you an app URL, run this command with **your exact HTTPS origin, without a trailing slash or path**:

```sh
npx supabase secrets set APP_ORIGIN=https://YOUR-APP.workers.dev --project-ref YOUR-PROJECT-REF
```

You can also set `APP_ORIGIN` through **Supabase → Edge Functions → Secrets**. This value controls invitation redirects and allowed browser requests. The function allows local development on ports 5173 and 3000 too. Keep production origins explicit; do not use a wildcard.

Supabase injects `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` into the function automatically. Do not put the service-role key in frontend environment variables.

### Optional GitHub deployment workflow (manual only)

The optional workflow `.github/workflows/deploy-invite-staff.yml` **never runs on a push or pull request**. Public copies need no Supabase secrets for CI. To enable function deployment for your own shop:

1. Sign in to Supabase. Open your **account settings → Access Tokens** and create a personal access token. Keep it private. This is not your project's anon key or service-role key.
2. Open **your GitHub fork → Settings → Secrets and variables → Actions → Secrets**.
3. Click **New repository secret**. Name it `SUPABASE_ACCESS_TOKEN`, paste the token as its value, and click **Add secret**.
4. Switch to the **Variables** tab and click **New repository variable**.
5. Name it `SUPABASE_PROJECT_REF`. Enter your own project's reference ID from **Supabase → Project Settings → General**. It is the identifier before `.supabase.co` in your project URL. Click **Add variable**.
6. Open your fork's **Actions → Deploy invite-staff Edge Function → Run workflow**. Select the branch containing your function and click **Run workflow**.
7. Read the workflow summary. If either setting is missing, it finishes successfully with **Deployment skipped** and instructions. It does not install the CLI or attempt deployment. Once both are set, run it again.
8. Set `APP_ORIGIN` separately in Supabase as described in B2. Test an invitation in your own test project.

Never paste the access token into source files, issues, screenshots, build variables beginning with `VITE_`, or public chat. No values from the author's account are required.

## Part C — Deploy on Cloudflare Workers

### C1. Connect your GitHub fork

1. Sign in to [Cloudflare](https://dash.cloudflare.com).
2. Open **Workers & Pages → Create → Import a repository** (sometimes shown as **Connect to Git**).
3. Choose GitHub. Authorize access to your fork. Select `mobile-repair-shop`.
4. Set the production branch to your fork's main branch.
5. Use these build settings:

| Setting | Value |
| --- | --- |
| Root directory | Repository root (`/`) |
| Build command | `npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build output / assets directory, if asked | `dist` |
| Node.js build version | `22` |

The repo's `wrangler.jsonc` points to the Worker and `dist` assets. It includes an `ASSETS` binding and SPA fallback, so direct links such as `/jobs` can open.

### C2. Add build environment variables

In the Worker's **Settings → Builds → Variables and secrets** (or the import screen's advanced settings), add:

| Name | Value to enter |
| --- | --- |
| `VITE_SUPABASE_URL` | Your project URL from A4 |
| `VITE_SUPABASE_ANON_KEY` | Your public anon key from A4 |
| `VITE_SITE_URL` | Your final HTTPS app origin |
| `NODE_VERSION` | `22` |
| `VITE_SHOP_NAME` | Optional fallback shop name |
| `VITE_SHOP_PHONE` | Optional fallback phone |
| `VITE_SHOP_ADDRESS` | Optional fallback address |
| `VITE_SHOP_LOGO` | Optional public logo URL or `/icon.svg` |

`VITE_` variables are compiled into the browser app. They are not Worker runtime secrets. Changing them requires a **new build and deployment**. Do not set demo mode on a production deployment.

Click **Deploy**. If the final app URL was not known before the first deployment, copy it now, set `VITE_SITE_URL`, and trigger **Retry build / Redeploy**.

The existing Settings table values take priority over `VITE_SHOP_*` defaults. A fresh database already has generic settings. Set your actual profile through the app after login.

### C3. Allow login redirects

1. In **Supabase → Authentication → URL Configuration**, set **Site URL** to your exact app origin.
2. Add these redirect URLs using your own hostname:
   - `https://YOUR-APP.workers.dev/auth/callback`
   - `https://YOUR-APP.workers.dev/auth/reset`
3. Save. If you add a custom domain later, update these URLs, `VITE_SITE_URL` and the function's `APP_ORIGIN` together.
4. Finish B2 with this same origin.
5. Google login is optional. It also needs a configured Google provider and its OAuth callback in Supabase. Start with password login first.

### Optional: automatic backups

Manual exports are available in the app. The Worker also includes a scheduled backup task. To enable it, a developer should:

1. Change Worker runtime variable `SUPABASE_URL` in `wrangler.jsonc` to the shop's project URL (or set the equivalent runtime binding in Cloudflare).
2. Add runtime **secret** `SUPABASE_SERVICE_KEY` in **Cloudflare → Worker → Settings → Variables and Secrets**. Use **Secret**, never plain text in the repo. Redeploy as instructed by Cloudflare.
3. Verify the private `backups` bucket exists, then check scheduled events and logs. The configured cron is `15 2 * * *`: **02:15 UTC / 07:45 IST** daily.
4. Confirm the backup object and database record were actually created. Test a restore in a separate project. Do not assume a successful deployment proves backups work.

The service-role key bypasses database access policies. Give it only to trusted server code. The app can run without scheduled backups, but backup jobs will fail until these runtime values are configured.

## Part D — Your first day

### D1. First login

1. Open your Cloudflare app URL.
2. Choose **Email + Password**. Enter the owner email and password created in A3.
3. Open **More → Settings**.
4. Under **Shop profile**, enter shop name, address, phone and WhatsApp number.
5. Enter a **Shop logo URL**. Use `/icon.svg` for the included green phone-and-wrench logo. A custom logo must be at a stable public HTTPS URL and must not contain private data.
6. Click **Save Profile**. Reload the dashboard to check it.
7. Review numbering, warranty, invoice terms, GST settings and WhatsApp templates. Confirm tax settings with your accountant.

### D2. Add staff

1. Open **More → Staff & Roles**.
2. Enter the person's email, name and phone. Pick the least-privileged suitable role.
3. Click **Invite**. The person opens the invitation email and follows the sign-in flow.
4. Review the permissions below the staff list. Test their login in a separate browser.
5. Do not share the owner password. Disable login when someone leaves.

### D3. Add your first item

1. Open **More → Stock / Items** and choose the add-item action.
2. Choose the item type: spare part, accessory, tool or other.
3. Enter its name, category, brand, compatible models, quality and rack.
4. Enter purchase cost, selling price and opening stock. Set the low-stock level.
5. Save. Check the stock list. Use purchases for later supplier deliveries instead of repeatedly changing opening stock.

### D4. Add your first repair

1. Open **Jobs → New Job** (some screens use **Naya Job**).
2. Search for a customer or enter their name and mobile number.
3. Enter brand, model, fault, device condition and accessories received.
4. Enter estimate, advance, expected date and technician as needed.
5. Save the job. Print the job sheet or share the tracking link with the customer.
6. Update the status during repair. Create the bill, record the balance payment and mark delivery when collected.

See the [daily User Guide](USER_GUIDE.md) for all screens.

## Part E — Install on Android

1. Open the **HTTPS app URL in Chrome** on the Android phone.
2. Sign in and let the page load while online.
3. Tap Chrome's **⋮ menu → Add to Home screen → Install**. Some Chrome versions say **Install app**.
4. Confirm. Open the new home-screen icon.
5. Keep internet on for real records, payments and updates. Installing the app does not make the database offline.

## Troubleshooting

| Problem | What to check / do |
| --- | --- |
| “Setup incomplete” | Add both public Supabase build variables, then rebuild. Runtime-only variables will not configure Vite. |
| Edge Function not deployed / staff invite fails | Complete B1. Verify `invite-staff` appears in Supabase Edge Functions. Check logs without sharing tokens. Set `APP_ORIGIN`. |
| Redirect URL error / email link opens wrong site | Make `VITE_SITE_URL`, Supabase Site URL, redirect allowlist and `APP_ORIGIN` match. Rebuild after changing Vite values. Request a fresh invitation. |
| Login blocked / no access | Check that Auth user email matches `staff.email`, in lowercase. Confirm `active=true`, `can_login=true` and an allowed role. Do not disable access policies as a workaround. |
| OTP email never arrives | Check spam, SMTP setup, provider restrictions and rate limits. Use your owner password login while checking delivery. |
| Function returns 401 / Invalid JWT | Sign in again. Verify frontend and function belong to the same Supabase project and use compatible anon-key/JWT gateway settings. Check function logs. Do not remove the function's caller/permission checks. |
| CORS / network error on invite | Set the function secret `APP_ORIGIN` to the exact browser origin. A custom domain and a workers.dev address are different origins. |
| Relation or function does not exist | A migration was missed or failed. Check A2 in order. Do not run the manual auth repair file blindly. |
| Photos fail with Storage / RLS error | Check exact private bucket names and Storage policies. Bucket creation does not create the required policies automatically. |
| Logo does not appear | Use `/icon.svg` or a working HTTPS image URL. Save Profile and reload. |
| New version not visible | Close and reopen the installed app, use its update banner, or clear its cached site data after confirming no demo data needs saving. |
| Backups fail | Configure server-only values, check private Storage, cron logs and actual backup objects. Backups are not enabled by public Vite variables. |
| Blank reports or unsupported action in demo | This is expected for incomplete mock features. Connect a test Supabase project for end-to-end billing, reporting and staff tests. |

## Before using real customer data

- [ ] Owner and staff logins tested separately.
- [ ] Shop profile and tax/print settings checked.
- [ ] Private Storage policies and database role access reviewed by a developer.
- [ ] Repair intake, tracking privacy, bill, payment, return and delivery tested in a test project.
- [ ] Backups and a restore tested.
- [ ] [SECURITY.md](../SECURITY.md) reviewed, especially for existing installations.

This guide does not claim that a live Supabase migration or Cloudflare deployment has been tested for your account. Test in a new project before production.
