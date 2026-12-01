# Changelog

Notable changes are recorded here. This file does not imply a GitHub release or tag has been published.

## [1.0.0] — 2026-12-01

### Included app capabilities

- Repair jobs, customer records, public repair tracking and job-sheet printing.
- Counter sales, repair invoices, payment collection, returns and dues.
- Inventory, compatible models, suppliers, purchases, expenses and reports.
- Supabase authentication, role permissions, staff invitations and audit records.
- Installable React PWA and Cloudflare Worker hosting with optional scheduled backups.

### Added for the public project

- Beginner setup and daily-use guides, original green branding and demo screenshots.
- MIT license, contribution and security policies, conduct guidelines and issue/PR templates.
- Development-only `npm run demo` with fictional repairs, items and customers.
- CI that runs `npm ci` and `npm run build` for pushes and pull requests.

### Changed

- Generic project metadata and placeholder contact details.
- Settings-driven shop branding with optional public environment defaults and a configurable logo URL.
- Configurable site URL and staff-invitation origin instead of a shop-specific host.
- New-install lock-encryption keys are generated randomly rather than using a committed literal.

### Known limitations

- Demo billing writes, live tracking, account administration and most reports need Supabase.
- Offline operation caches the interface; it is not a reliable offline transaction system.
- Initial owner account and Storage policies require setup outside the app.
- Existing key access/grants and historical key exposure require review; see SECURITY.md.
- Live database migrations and deployment require a separate test-project validation.
