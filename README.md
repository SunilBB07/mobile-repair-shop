# 🛠 OdhavMobs Shop Manager

Apne mobile repair shop ka management app — job sheet, status tracking, billing, inventory aur customers ke liye.
**Sirf aapke shop ke liye** (single shop, multi-tenant nahi). Website the shop website se alag project hai — alag repo, alag Supabase project, alag database.

## 📦 Tech stack

- **Frontend**: React + Vite + TypeScript + Tailwind CSS — installable PWA (app shell ka cache, customer data kabhi nahi)
- **Backend**: Supabase (Postgres + Auth + private Storage) — sab tables mein Row Level Security
- **Hosting**: Cloudflare Pages

## 🚀 Local setup

1. **Dependencies install karein**
   ```bash
   npm install
   ```

2. **Env vars dalein** — `.env.example` ko copy kar `.env.local` banayein:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   VITE_SITE_URL=https://your-production-domain
   ```
   > Env vars sirf environment mein rahenge — code mein kabhi nahi.

3. **Dev server chalu karein**
   ```bash
   npm run dev
   ```
   Browser mein `http://localhost:5173` pe khule.

4. **Build**
   ```bash
   npm run build   # dist/ folder taiyaar hogi
   ```

## ☁️ Supabase project banayein (ek baar)

1. Supabase.com par **new project** banayein (alag project — website ke Supabase ka use nahi karna).
2. **SQL editor** mein `supabase/migrations/0001_init.sql` ka poora content paste karein aur **Run** karein.
   Ya CLI se: `supabase db push` (project link karke).
3. **Google login ke liye client ID/secret banayein** (ek baar, Google Cloud Console mein):
   - [console.cloud.google.com](https://console.cloud.google.com) → **Create project** (ya existing project)
   - **APIs & Services → Credentials → Create Credentials → OAuth client ID**
   - Application type: **Web application**
   - **Authorized redirect URI** mein dalein: `https://<your-supabase-ref>.supabase.co/auth/v1/callback`
     (jaise `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`)
   - Client ID + Client Secret copy karein
4. **Authentication → Providers** mein:
   - **Email** enable karein (OTP login ke liye)
   - **Google** enable karein → Google Cloud se **Client ID** aur **Client Secret** paste karein, save karein
5. **Storage** mein do **private** buckets banayein (**Dashboard → Storage → New bucket** se — SQL se nahi, dashboard se hi default RLS policies auto-lagti hain):
   - `job-photos` (device photos)
   - `signatures` (customer signature)
   - Bucket banane mein **"Public" ka button off** rakhein (private).
6. **Lock encryption key** — **automatic** set ho gaya hai: migration mein `public.settings` ke `lock_key` key mein strong random key daal diya hai. `get_lock_key()` function usse read karti hai — dashboard Config mein aap chahe toh `app.lock_key` bhi dal sakte hain (fallback), lekin zroorat nahi hai. Key change karna hai toh: `update public.settings set value = '<new_key>' where key = 'lock_key';`

## 🌐 URL Configuration (ek baar, Supabase Dashboard mein)

**Supabase → Authentication → URL Configuration** mein:
- **Site URL**: `https://odhavshopmanager.sunil-1f6.workers.dev`
- **Redirect URLs** mein dalein (invite emails + OTP + magic link + password reset isi par depend karte hain):
  - `https://odhavshopmanager.sunil-1f6.workers.dev/**`
  - `https://odhavshopmanager.sunil-1f6.workers.dev/auth/callback`
  - `https://odhavshopmanager.sunil-1f6.workers.dev/auth/reset`

**Google Cloud OAuth client** (Google Cloud Console → APIs & Services → Credentials):
- **Authorized JavaScript origins** mein dalein:
  - `https://odhavshopmanager.sunil-1f6.workers.dev`
- **Authorized redirect URI**: **Supabase → Authentication → Providers → Google** par diya hua **Callback URL** copy karein (`https://<project-ref>.supabase.co/auth/v1/callback`)
- **Audience**: **External and Published**

**Cloudflare build variables** (Cloudflare → project settings):
- `VITE_SUPABASE_URL` = `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY` = publishable/anon key
- `VITE_SITE_URL` = `https://odhavshopmanager.sunil-1f6.workers.dev`

### Ek hi live app rakhein

Do deployments ho sakte hain — **ek hi rakhein, doosre delete karein**:
- **Workers (`odhavshopmanager.sunil-1f6.workers.dev`) rakhein** — yeh production URL hai.
- **Pages (`odhavshopmanager.pages.dev`) delete karein**: Cloudflare dashboard → **Workers & Pages** → Pages project → **Settings → Delete project**.
- Jitna bhi delete karein, jo rakhna hai uska DNS/custom domain theek rakhein.

## 👤 Owner / staff account banayein

Migration mein **sirf ek owner account** insert hota hai:

- `owner@example.com` — Owner (shop owner) — sab dekh/manage kar sakta hai, delete kar sakta hai

**Important: Supabase Auth settings mein signups BAND karein** —  
`Authentication → Providers → Email → "Allow new users to sign up"` **OFF** rakhein.  
Login sirf staff table mein hone wale emails se ho sakti hai (frontend `can_login()` check karti hai, aur `shouldCreateUser: false` se bina allowlist ke accounts banaye nahi jate).

Is owner email par **OTP login** karein ya Google se sign-in karein. Login ke liye email staff table mein honi chahiye — anya emails block hogi.

**Naya staff add karna (Owner ke liye):** App mein **⚙️ Settings → Staff** screen se add karein. Ye **Edge Function `invite-staff`** call karti hai — auth account + staff row dono ban jata hai.

### invite-staff Edge Function deploy karna

Repo mein `supabase/functions/invite-staff/index.ts` hai. Ise Supabase project `YOUR-PROJECT-REF` par deploy karein (website project `zyqnlqcnjvqvjpdumjwp` ko chhodein). Function SUPABASE_URL aur SUPABASE_SERVICE_ROLE_KEY ko Deno.env.get se read karti hai — ye dono Supabase se automatically injected hote hain, inko manual set nahi karna.

**Do options:**

**Option A — Supabase Dashboard (editor se):**
1. Supabase Dashboard → **Edge Functions** kholein.
2. **Deploy a new function** par click karein.
3. Name mein `invite-staff` likhin.
4. Editor mein `supabase/functions/invite-staff/index.ts` ka poora code paste karein.
5. **Deploy** karein.

**Option B — CLI (Windows PC se):**
1. Supabase CLI install karein (ek baar): `npm i -g supabase`
2. Login karein:
   ```bash
   npx supabase login
   ```
3. Function deploy karein (exact command, project ref `YOUR-PROJECT-REF`):
   ```bash
   npx supabase functions deploy invite-staff --project-ref YOUR-PROJECT-REF
   ```

**Automatic deploy (GitHub Actions):** Repo mein `.github/workflows/deploy-invite-staff.yml` hai — jab `supabase/functions/invite-staff/**` main par change ho, toh woh automatic deploy kar dega. Iske liye GitHub repo Secrets mein ek secret add karein:
- **Name**: `SUPABASE_ACCESS_TOKEN`
- **Value**: Supabase personal access token (Supabase → **Account → Tokens** se generate karein)
- Service role key **kabhi GitHub mein nahi** — sirf Supabase Edge Functions automatically inject karte hain.

Agar Edge Function deploy nahi hai toh Staff page aapko batati hai — uske anusar manual steps follow karein.

## 🌐 Cloudflare Pages se publish karein

1. Cloudflare Pages mein **New project** → GitHub se `odhavmobs-shop-manager` repo connect karein.
2. Build settings:
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
3. **Environment variables** mein dale:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy karein — live ho jayega. Custom domain set kar sakte hain.

## 📱 Demo mode (sirf local testing)

Demo mode **sirf local development** ke liye hai: `VITE_USE_MOCK=true` set karke aur **localhost** pe chalane par chalegi — data browser localStorage mein rahegi.  
**Production mein demo mode kabhi nahi chalegi** — agar `VITE_SUPABASE_URL` ya `VITE_SUPABASE_ANON_KEY` missing hai toh app full-screen "Setup adhoora hai" message dikhti hai, login show nahi hoti.

## 🗂 Folder structure

```
├── src/
│   ├── lib/          supabase client, types, auth, data layer, whatsapp, validation
│   ├── components/   UI kit, job form parts, scanner, signature, lock, print card
│   ├── pages/        Login, AuthCallback, Track (public), Jobs, JobNew, JobDetail, Print, Settings
│   │                 Phase 4: BillNew, Invoices, InvoiceDetail, Pos, Dues, DayClose
│   └── index.css     Tailwind + print CSS (A4 / 58mm / 80mm)
├── supabase/
│   ├── migrations/   0001_init.sql — tables, RLS, security-definer functions, triggers, seed
│   │                  0003_tracking.sql — public tracking functions + rate limiting (safe to run twice)
│   │                  0004_inventory.sql — items, suppliers, purchases, stock movements
│   │                  0005_billing.sql — billing, POS, payments, dues, returns, day close (safe to re-run)
│   ├── functions/    invite-staff — Edge Function, naya staff ka auth account + row banati hai
│   ├── fixes/        0002_fix_broken_auth_users.sql — kharab auth.users rows hataane ke liye (ek baar manual)
│   └── seed/         test/demo data — ⚠️ production mein kabhi nahi chalayein
├── wrangler.jsonc    Cloudflare Workers assets config (SPA fallback)
└── public/          PWA assets (icon, favicon)
```

## 🧾 Phase 4 — Billing, Counter Sale aur Dues

### SQL run karna

Phase 4 ka poora SQL hai `supabase/migrations/0005_billing.sql` — **dobara run karne safe** hai (`create table if not exists` / `create or replace function`). Supabase dashboard → **SQL editor** mein poora file paste karein aur **Run** karein, ya CLI se `supabase db push`.

Ismein banne wale tables: `invoices`, `invoice_lines`, `payments`, `returns`, `return_lines`, `invoice_profits` — sab mein RLS, audit triggers aur `authenticated` role ke rights set hain.

**Note**: Pehle ke 0001, 0003, 0004 run ho chuke hone chahiye. `0005_billing.sql` ka dependency hai `0004_inventory.sql` (stock movement function).

### GST settings (Settings screen se)

**⚙️ Settings → GST / Billing settings** mein:

- **GST enable karo** — OFF rakhne par bill **Bill of Supply** banega (GST nahi lagega)
- **Shop GSTIN** — GST enable hai toh GSTIN darj karein (nahi hai toh bill par "Bill of Supply" likha jayega)
- **GST rate %** — default 18 (Gujarat ke liye CGST+SGST dono isi rate se)
- **Tax inclusive** — ON = total mein GST shamil (rate divide karke), OFF = GST alag dikhega
- **Staff discount limit ₹** — staff ka bill discount isse upar nahi jayega (0 = unlimited, owner ke liye)
- **Staff rate edit allowed** — staff sell price edit kar sake (owner default allowed hai)

In settings DB ke `public.settings` table mein rahti hain — seed values default **GST off** hain.

### Billing ka system

- **Bill number series** — financial year April–March ke liye: `INV/26-27/0001` (job bills), `RC-0001` (payment receipts), `CN-0001` (returns/credits)
- **Job bill** — JobDetail screen se **🧾 Bill banao** pe click karein. Parts, labour aur other lines daalein, discount/round-off set karein. Bill save hone par **stock automatic kam** hoga (`used_in_job` movement ke through). Ek hi job ka **ek hi final bill** ho sakta hai.
- **Counter sale (POS)** — **🛒 POS** screen. Item search, barcode scan (📷), qty +/-, walk-in customer optional. Bill bante hi stock `sale` movement se kam hoga.
- **Payments** — Cash / UPI / Card / Bank / Due. Split payments allowed hain. Receipt number `RC-0001` series mein auto milta hai.
- **Dues (Bakaye)** — **💰 Dues** screen. Oldest-first list, WhatsApp reminder button (prefilled message).
- **Return / Cancel** — Return: stock wapas aata hai (`return_in` movement), credit note `CN-0001`. Cancel (owner only): stock + payments reverse hote hain, bill **Cancelled** dikhta hai — **kabhi hard delete nahi** hota.
- **Day close** — **📊 Close** screen. Ajj ki sales/collection mode ke hisaab se, cash count verification, WhatsApp report.
- **Role limits (DB level enforced)** — Staff: discount limit se upar nahi, rate edit (agar allowed nahi), no cancel/return, profit/buy price nahi dekh sakta. Owner: sab kuch + per-invoice profit.

### GST test karna

1. Settings mein **GST enable** karein → GSTIN dalein → rate 18 rakhein
2. Job bill ya POS sale banayein — bill par GST amount dikhega
3. **Tax inclusive** ON karke total check karein (GST total mein shamil hoga)
4. GST OFF karke bill banayein — Bill of Supply dikhega, koi GST nahi

### Phase 4 test checklist (Hinglish)

1. **Job bill — part + labour**: JobDetail → Bill banao → 1 part + 1 labour line daalo → Bill save karo
2. **Stock kam ho**: Item detail mein stock kam hua dikhega (`used_in_job` movement)
3. **Split payment**: Bill detail → Payment len → Cash ₹500 + UPI ₹1000 → paid/balance theek dikhein
4. **Due + baad mein payment**: Bacha payment kar do → Dues screen mein dikhega → baad mein bacha payment kar do
5. **Counter sale barcode**: POS → 📷 scan → item cart mein aaye → bill karo → stock `sale` se kam ho
6. **GST ON/OFF**: Settings se GST toggle karke bill check karo (Bill of Supply vs GST bill)
7. **Thermal/A4 print**: Bill detail → 🖨 Print bill → print dialog se A4 ya thermal size select karo
8. **WhatsApp bill**: Bill detail → 📩 WhatsApp bill → customer ke phone pe message baje
9. **Return**: Owner → Bill detail → Return → reason dalo → stock wapas aaye, CN-0001 ban
10. **Cancel**: Owner → Bill detail → Cancel → reason dalo → bill Cancelled dikhega (visible rahega)
11. **Day close**: 📊 Close → ajj ki collection, cash count, difference check, WA report
12. **Staff limits**: Staff account se discount limit se upar discount dekhein (block ho), rate edit (allowed nahi toh block), cancel/return (owner hi kaam kare)

## 🔒 Security notes

- Sirf authenticated users — anon access band
- Role check **database level** (RLS + security-definer functions) — UI par nahi bharosa
- Staff: jobs create/update; **owner hi delete** kar sakta hai, settings/reports owner ke liye
- **Phase 4 billing limits DB level**: staff discount limit, rate edit restriction, cancel/return sirf owner, profit/buy price sirf owner
- Har create/edit/delete ka **audit log** rakhta hai (billing tables par bhi triggers hain)
- Lock pattern encrypted rakha gaya hai (pgcrypto) — masked, sirf logged-in users dekh sake
- IMEI database level validate hota hai (15 digit + Luhn check)
- Bills kabhi hard-delete nahi hote — cancel marked raheta hai
- Customer tracking page (`/track`) — public, rate-limited (DB level), noindex, sirf safe fields

## 🧪 Phase 2 — Public Repair Tracking

Customer bina login ke apne repair ka status dekh sake — job card ka QR, WhatsApp link, ya Job No + mobile last 4 se.

**SQL daalna (ek baar):** Supabase → SQL editor → `supabase/migrations/0003_tracking.sql` ka poora content paste karein aur **Run** karein (safe to re-run).

Ye migration banati hai:
- `track_attempts` table — wrong last-4 rate limiting (5 wrong tries / 1 hour → job 1 hour block; 7 din purana attempts auto-clean)
- `track_by_token(p_token)` — QR/WhatsApp link se direct entry (24 hex token)
- `track_by_job(p_job_no, p_last4)` — Job No (OM-1234) + mobile last 4 se entry
- `regen_tracking_token(p_job_id)` — owner ka link badalne ke liye (purana QR band ho jayega)

**Tracking page:** `https://<site>/track?token=<tracking_token>` ya `/track` pe Job No + last 4 dalein. Page pe sirf safe details dikhti hain — customer name/mobile/IMEI/lock/photos kabhi nahi. `noindex, nofollow` set hai, 60 second mein auto-refresh hota hai.

**Test karna:**
1. **QR scan:** Job Detail → Job card print → QR scan phone se → tracking page khule
2. **Job no + last 4:** /track pe OM-xxxx + mobile last 4 dalein → status dikhega
3. **Wrong digits 5 times:** galat last 4 5 baar dalein → 6th try pe "Job nahi mila" block hoga (1 ghanta)
4. **WhatsApp link:** Job Detail → "WhatsApp par tracking link bhejo" → customer ke phone se wa.me se khule
5. **Delivered job 30 din baad:** tracking band ho jayega — "Ye job band ho chuka hai, dukaan se sampark karein"
6. **Link regenerate:** Job Detail → owner → "Link badlo" → naya token, purana QR/link band

## 🧪 Phases

1. **Phase 1**: project setup, Supabase schema, login + roles, Job Sheet, status flow, job card print, WhatsApp buttons
2. **Phase 2** (upar): public /track tracking page + QR + WhatsApp tracking link
3. **Phase 3** (niche): Inventory + purchases + suppliers — Item master, stock ledger, suppliers, purchase entry, low-stock alerts
4. Phase 4: Billing + counter sale + dues
5. Phase 5: Customers + Dashboard + Reports + expenses
6. Phase 6: Settings, backup, PWA polish, security review


## 🧪 Phase 3 — Inventory, Purchases & Suppliers

Pahle Phase 1 + Phase 2 ke migrations chal rahe hone chahiye (`0001_init.sql`, `0003_tracking.sql`).

### SQL run karna (Supabase → SQL editor)

Migration file: `supabase/migrations/0004_inventory.sql` — **safe to re-run** (idempotent):

```sql
-- Ye ek hi baar run karein (ya dobara bhi chale ga — duplication nahi hogi)
include supabase/migrations/0004_inventory.sql;
```

Ye create karegi:
- `items` — spare parts / accessories (item_code auto `P-0001`, type, category, brand, compatible_models, quality, barcode/SKU, rack, buy/sell/MRP price, stock_qty, low-stock level, photo)
- `stock_movements` — stock ledger (opening, purchase, sale, used_in_job, return_in, return_to_supplier, adjustment, damaged)
- `suppliers` — name, shop, mobile, WhatsApp, city, GSTIN
- `purchases` + `purchase_items` — purchase bills (auto `PU-0001`, supplier, bill no, total, paid, due)
- `supplier_payments` — payments (Cash/UPI/Bank)

**Stock ke liye ek hi rasta**: `items.stock_qty` tab badalti hai jab `apply_stock_movement()` chalti hai — direct UPDATE allow nahi hai. Negative stock Settings mein `allow_negative_stock` on karke allow ki ja sakti hai.

### Staff role safety (database-enforced)

Staff ko **buy price, supplier dues, stock value, purchases** dikhein ge nahi — ye UI hiding nahi hai, **database functions** se enforce hota hai:
- Staff `list_items_staff` / `get_item_staff` se item dekhta hai — buy_price columns hi return hoti nahi
- `purchases`, `supplier_payments`, `dashboard_stats` owner-only functions hain
- Stock adjustment owner-only hai, reason mandatory hai

### App routes

- `/inventory` — dashboard: low-stock count, stock value (owner), supplier dues (owner)
- `/items` — item list: search (name/model/barcode), filters (low-stock / out-of-stock / category)
- `/items/:id` — item detail + stock ledger + owner stock adjustment
- `/purchases` — purchase list (owner)
- `/purchases/new` — purchase entry: item search/scan, qty, buy price, sell price update, extra charges, discount, paid/due
- `/purchases/:id` — purchase detail + cancel (stock reverse hogi)
- `/suppliers` — supplier list + per-supplier summary + payments + WhatsApp low-stock order (owner)

### CSV import / export

Template download: `templates/items-template.csv` (repo mein hai). Columns:

```
name,type,category,brand,compatible_models,quality,colour,barcode,rack,buy_price,sell_price,mrp,stock_qty,unit,low_stock_level,notes
```

- `compatible_models` — comma-separated (`Vivo Y91, Y93, Y95`)
- `type` — Spare part / Accessory / Tool / Other
- `quality` — Original / OG / Copy / A-grade
- `stock_qty` — opening stock (ledger mein `opening` movement banega)

Import: Items page → owner. Preview + validate hogi, duplicates skip hogi.

### Storage buckets (private)

- `item-photos` — item photos (owner)
- `bill-photos` — purchase bill photos (owner)

### Test checklist (Hinglish)

1. **Naya item banayein** — Items page → "＋ Naya item" → naam, type, category, compatible models, buy/sell price → save
2. **Item code auto** — item `P-0001`, `P-0002`... banega (manual entry nahi)
3. **Barcode scan** — Items page search barcode scan karein ya manual type karein
4. **Model search** — "is model ka display hai?" → compatible_models match hogi
5. **Purchase entry** — Purchases → naya purchase → supplier, item add, qty, buy price → save
6. **Stock up** — item detail mein stock badhega, ledger mein `purchase` movement dikhega
7. **Sell price update** — purchase mein sell price dalne par item ka sell price update hoga
8. **Supplier due** — supplier detail mein due dikhegi, payment add karenge to paid/due update hoga
9. **Payment add** — supplier detail → payment amount, mode, date → save
10. **Low-stock alert** — item ka stock low-stock level se kam ho to dashboard/items pe flag dikhega
11. **Staff cannot see buy price** — staff login karke item dekhe → buy price dikhe nahi, purchase/supplier pages lock dikhein ge
12. **Stock adjustment** — owner item detail → "Stock adjust karein" → qty + reason → ledger update hoga
13. **Purchase cancel** — purchase detail → cancel → stock reverse hogi (return_to_supplier)
14. **CSV import** — template use karke items import karein → opening stock ledger mein dikhega
15. **WhatsApp low-stock** — inventory dashboard → supplier ke saamne WhatsApp button → low-stock list bhejega

## 💾 Phase 6 — Staff roles, Settings, Backup, PWA, Security

Phase 6 ka migration: `supabase/migrations/0008_phase6.sql` — **safe to re-run** (idempotent, `create or replace` / `if not exists`).

> **Note:** Migration numbering mein `0002` hai missing — repo mein ek manual fix file ke roop mein hai (Phase 1 ke baad, auth.users ke kharab rows hataane ke liye). Isliye numbering `0001, 0003–0008` hai. Naye project mein 0001 se start karein, phir 0003 se lekar 0008 tak — 0002 skip karenge (kabhi bhi manual steps ke liye dekhein).

### Staff roles & permissions

Roles: **owner / manager / technician / counter**. Permissions `role_permissions` table mein rahti hain — owner Settings/Staff page se toggle kar sakta hai. Enforcement **RLS + SECURITY DEFINER RPCs** par hoti hai, sirf UI hiding par nahi.

- **Owner** — sab (delete_anything, profit_view, buy_price_view, audit log)
- **Manager** — jobs create/edit/assign/status, discount, rates, billing, payment, returns, inventory, purchases, expenses, reports, profit, buy price
- **Technician** — sirf apne assign kiye jobs, status/notes/parts update
- **Counter** — jobs create/edit/status, discount, billing, POS, payment, returns/cancel — **profit/buy price/inventory/expenses nahin**

Deactivated staff (`active = false` ya `can_login = false`) login kar nahi sakta — `can_login_staff` RPC block karta hai.

### New pages

- `/staff` — staff add (invite-staff Edge Function), edit, deactivate, permission matrix
- `/audit` — audit log (owner, user/action/date filter)
- `/backup` — full backup download + nightly backups list

### Backup & restore

**Nightly automatic backup** — Cloudflare Worker cron (02:15 IST) sab tables ka JSON dump Supabase private Storage bucket `backups` mein rakhta hai, `backups` table mein record dalta hai, last 30 backups rakhta hai. Cost: Storage ~$0.02/GB-month + negligible cron/worker (free tier mein kaam karega).

**Manual backup** — Settings → Backup page se abhi ek full JSON dump download ho sakta hai.

**Restore (app mein nahi)** — dono tareeke:

1. **Manual dump restore:** Supabase SQL editor mein — kisi khaas table ko重置 karein:
   ```sql
   -- ek table ka example (purani data nikaal kar nayi daalein)
   delete from public.jobs;
   insert into public.jobs (...) select ... from (jsonb_array_elements(:'dump'::jsonb)) ...;
   ```
   (Columns debugging ke liye `\d public.jobs` use karein.)
2. **Nightly backup restore:** Storage → `backups` bucket → `backup-YYYY-MM-DD.json` download karein, phir upar wala SQL adapt karein.

> Restore kabhi bhi live data pe direct run nahin karein — pehle backup lein.

### Security

- **Security headers** — Cloudflare Worker (`wrangler.jsonc` headers block) se enforce: CSP (enforced, not report-only), `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` (camera allowed), `X-Content-Type-Options`, `X-XSS-Protection`.
- **Storage buckets** — `job-photos`, `signatures`, `backups` sab **private**; download sirf signed URLs se (owner RLS select).
- **No hardcoded secrets** — worker env vars (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`) wrangler vars/secrets mein, repo mein nahi.
- **RPCs** — SECURITY DEFINER + `set search_path = public` + `p_` parameters; RLS har table par enabled.
- `/track` — sirf status, model, dates, amount due dikhta hai; name/mobile/IMEI/notes **never**; wrong attempts rate-limited (`track_attempts`).

### PWA / offline

Installable (manifest + icons + maskable), theme color, splash. Offline: "Internet nahi hai" banner + recently loaded jobs dikh sakte hain. **Offline mein nayi bill nahi ban sakti** (double stock entries ka risk). Naya version aane pe "refresh karein" prompt dikhta hai.

### Pagination

Jobs, customers, bills, items, expenses — server-side pagination (`list_*_page` RPCs) + infinite scroll. Indexes: `invoices(invoice_no, billed_on, customer_mobile)`, `jobs(imei1, imei2, technician)`, `customers/payments/expenses/movements(created_at)`.

### Settings (owner)

Shop profile (name, address, phone, WhatsApp, logo, GSTIN optional, UPI ID), numbering prefixes (job/invoice/credit note/purchase), default warranty days, job card terms, print size (A4/80mm/58mm), WhatsApp templates (received/ready/delivered/due — `wa.me` only, **auto-send nahi**), toggles (`allow_negative_stock`, `staff_discount_limit`, `staff_rate_edit`). My account: password change, sign out everywhere.

### Deploy

1. `npm run build` → `dist/`
2. `wrangler deploy` — worker serves SPA + security headers + nightly cron
3. Supabase: migration `0008_phase6.sql` run karein, Edge Function `invite-staff` deploy karein, Storage bucket `backups` create karein
4. **One production URL:** `https://odhavshopmanager.sunil-1f6.workers.dev` — Supabase Site URL + redirect URLs (auth callback) is URL par update karein
