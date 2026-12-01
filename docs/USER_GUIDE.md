# Daily User Guide

Use this guide after [setup](SETUP.md). Screen names can vary slightly. **Naya Job** means **New Job**. **Bill Banaye** means **Create Bill**.

**Home** opens the dashboard. **Jobs** opens repairs. **+** opens quick actions. **Bills** opens invoices. **More** opens other screens. Some actions are hidden when your role does not allow them. Ask the owner instead of sharing passwords.

The screenshots below show fictional demo records. Placeholder boxes mark screens still needing a connected test-project capture. Never add real customer screenshots to this public repo.

## 1. Login and account

- Open your shop's app link. Use your own email and password, or request an email code if configured.
- Open a staff invitation only if you expected it from your shop owner.
- Use the password-reset link if you forget your password. Follow the email link and choose a strong password.
- Sign out when leaving a shared phone or computer. Owner account controls are in Settings.

> **Screenshot placeholder — Login / password reset:** capture a blank form with `owner@example.com`, never a real email, code, password or invitation token.

## 2. Dashboard — start your day

Check new jobs, ready phones, sales, collections and stock alerts. Tap a repair to open its details. Money totals depend on actual invoices and payments; an estimate is not a paid bill.

<img src="images/screenshots/dashboard.png" width="280" alt="Dashboard with fictional jobs" />

## 3. Jobs — find a phone

Search the job list and use status filters. Open the job number before making changes. Check the customer and model so you do not update the wrong phone.

<img src="images/screenshots/jobs.png" width="280" alt="Repair job list" />

## 4. New Job — receive a device

1. Tap **+ → New Job**, or the new-job action in Jobs.
2. Search the customer by name or mobile. Add a new customer if needed.
3. Enter brand, model, colour, IMEI if required, and the reported fault.
4. Record existing scratches, damage and accessories received.
5. Add photos and the customer signature where needed. Get consent first.
6. Enter estimate, advance, expected delivery and assigned technician.
7. Save. Give the customer a printed job sheet or their private tracking link.

Only record device unlock details when needed and with consent. Do not put passwords in general notes, screenshots or WhatsApp messages.

> **Screenshot placeholder — New Job:** use a fictional device and `9XXXXXXXXX`. Never capture an actual IMEI or unlock pattern.

## 5. Job Detail — do the repair

- Read the problem and intake notes.
- Move through the permitted statuses: received, diagnosing, awaiting approval, awaiting part, in repair, ready and delivered. Other outcomes include not repairable and returned.
- Add a useful status note. Keep internal information out of customer messages.
- Record parts used through the available inventory action so stock stays correct.
- When ready, notify the customer. Create a bill and collect the balance before delivery. Follow the screen's delivery checks.
- Review the history if someone asks when work was done.

<img src="images/screenshots/job-detail.png" width="280" alt="Fictional repair details" />

## 6. Print job sheet

Open the job's print action. Choose A4, 58 mm or 80 mm as appropriate. Check shop profile, customer, device, estimate and advance in the preview. Use the browser's print dialog. Check paper size and margins on a test sheet first.

> **Screenshot placeholder — Print:** capture a fictional job sheet, with a demo-only QR code.

## 7. Customer tracking

Share the tracking link or QR from the job. The customer can see the public repair status without a staff login. The tracking screen also offers job number plus the last four mobile digits where supported.

Treat tracking links as private. Send only to the right customer. Check public visibility using a signed-out browser before first use. Live tracking needs Supabase and is not implemented in the local demo.

> **Screenshot placeholder — Tracking:** use a test-project job and avoid publishing a real bearer tracking token.

## 8. Counter Sale / POS

1. Tap **+ → Counter Sale**.
2. Search or scan an item. Check model compatibility, quality, quantity and price.
3. Add customer details if needed. Review discounts and tax.
4. Choose payment mode, confirm the amount, then complete the sale.
5. Print or share the receipt. Verify stock has changed as expected.

Do not complete a second sale just because a screen was slow. Check Bills first to avoid duplicates.

<img src="images/screenshots/pos.png" width="280" alt="POS interface; completing sales needs Supabase" />

## 9. Bills, Create Bill and Invoice Detail

For a repair, start **Create Bill** from that job. Add labour, service and parts lines as applicable. Review advances, totals and tax before saving.

Open **Bills** to find an invoice. On its detail screen you can check lines, payments and balance, print, share or collect a payment. Confirm the actual payment method before recording it.

For returns and cancellations, use the dedicated action, read its stock/payment effects and enter a reason. Only authorized staff should do this. Do not delete a bill just to hide a mistake.

> **Screenshot placeholder — Bills / Invoice Detail / repair billing:** capture a complete fictional invoice in a connected test project. The demo includes read-only sample invoices; creating new bills needs Supabase.

## 10. Stock / Items and Item Detail

Find parts by name, brand, category, compatible model and quality. Check rack location and available stock. Open an item to see its details and movements.

When adding an item, choose spare part, accessory, tool or other. Enter cost, selling price, opening stock and low-stock level carefully. Use the correct model and quality to avoid buying or fitting the wrong part.

<img src="images/screenshots/stock.png" width="280" alt="Stock list with fictional items" />

> **Screenshot placeholder — Item Detail:** include sample compatibility and stock movement history.

## 11. Inventory — plan restocking

Review low-stock items. Use filters to check what is missing. Prepare a supplier message only after checking brand, model and quantity. Compare physical stock with the app regularly. Record stock adjustments with a clear reason and appropriate permission.

> **Screenshot placeholder — Inventory:** use fictional low-stock quantities and no supplier phone number.

## 12. Suppliers and Supplier Detail

Add the supplier's name, mobile, WhatsApp and address in your private database. Open their detail page to check purchases, payments and outstanding dues. Record a supplier payment only after money is sent.

> **Screenshot placeholder — Suppliers / Supplier Detail:** use `Sample Supplier` and `9XXXXXXXXX`.

## 13. Purchases, New Purchase and Purchase Detail

1. Tap **+ → Purchase**, or open Purchases and create one.
2. Select the supplier. Enter bill number and purchase date.
3. Add each item, quantity and buying price. Review any selling-price update.
4. Enter extra charges, discount and amount paid. Attach the supplier bill if needed.
5. Save once and check received stock.
6. Open Purchase Detail to review it. Cancel only with permission and a reason, after checking stock and supplier-payment effects.

> **Screenshot placeholder — Purchases / New Purchase / Purchase Detail:** capture fictional supplier and invoice details only.

## 14. Customers and Customer Detail

Search customers before creating a duplicate. Open a customer to review repairs, bills, devices, payments and dues. Keep contact details accurate and private. Merge duplicate records only after checking both customers carefully.

<img src="images/screenshots/customers.png" width="280" alt="Fictional customer list" />

> **Screenshot placeholder — Customer Detail:** show fictional history and a sample outstanding balance.

## 15. Dues — follow up on unpaid money

Open **More → Dues**. Check the bill and balance before contacting a customer. Use a polite reminder. Collect and record the actual amount paid. Recheck the remaining balance. Never send a reminder to a placeholder or an unverified number.

> **Screenshot placeholder — Dues:** use fictional balances and masked contact details.

## 16. Expenses

Open **More → Expenses**. Enter date, category, amount and payment mode. Add a note or bill photo if needed. Save, then review the totals. Keep business expenses separate from personal spending. Correct mistakes using permitted edit/cancel actions, keeping an audit trail.

> **Screenshot placeholder — Expenses:** add a fictional shop-rent or tools entry.

## 17. Day Close — finish the day

Review today's sales, collections, returns, dues and expenses. Count actual cash and enter the counted amount. Investigate differences before closing the day. Cash, UPI and bank amounts are different; do not count digital payments as cash in the drawer.

> **Screenshot placeholder — Day Close:** use a test-project day with sample cash and UPI payments.

## 18. Reports

Choose a date range and report: sales, profit, repairs, stock, purchases, customer dues or expenses. Compare the totals with bills and payments. Profit depends on accurate purchase costs and expenses. Export only to a trusted private location. Reports do not replace accounting or tax advice.

<img src="images/screenshots/reports.png" width="280" alt="Reports interface; sales report with fictional invoices" />

## 19. Staff & Roles — owner work

Invite each person with their own email. Choose a suitable role and the minimum permissions needed. Review the permissions matrix. Test access in a separate browser. Turn off login or deactivate the record when someone leaves. Do not remove the last working owner.

> **Screenshot placeholder — Staff & Roles:** capture fictional staff accounts from a test project. Local demo invitations do not work.

## 20. Settings — owner work

Set shop name, address, phone, WhatsApp and logo URL. Click **Save Profile**. Check numbering, warranty, terms, tax, printing and message templates separately; use each section's save button. Reload another open page to pick up the changed profile.

The shop logo can use `/icon.svg` or a stable public HTTPS image URL. It appears on the dashboard and print documents. The installed app icon stays the generic project icon unless a developer rebuilds the PWA assets.

<img src="images/screenshots/settings.png" width="280" alt="Generic shop profile settings" />

## 21. Audit Log

Owners can review important changes. Use the date, person and action to investigate a mistake. An audit record is not permission to publish employee or customer information. Keep exports private.

> **Screenshot placeholder — Audit:** show fictional actions with `owner@example.com` only.

## 22. Backup

Use the available export action and store the downloaded file securely outside this public repo. Check scheduled backups if your developer configured them. A backup is useful only if you have tested restoring it into a separate project. Ask a developer before restoring or changing database keys.

> **Screenshot placeholder — Backup:** show a sample backup listing, never an actual database export or signed download URL.

## 23. Install, updates and offline use

In Android Chrome, tap **⋮ → Add to Home screen → Install**. Reopen the icon. If an update banner appears, finish your current work and refresh. Keep internet on for real shop records. The app caches the interface, not a complete offline shop database.

## Daily checklist

**Morning:** check ready phones, pending approvals, expected deliveries and low stock.<br />
**During work:** update statuses, record every sale, payment, purchase and expense.<br />
**Evening:** count cash, review dues and confirm backups. Sign out of shared devices.

For errors, see [Setup troubleshooting](SETUP.md#troubleshooting). For security concerns, read [SECURITY.md](../SECURITY.md).
