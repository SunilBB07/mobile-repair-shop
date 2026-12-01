# Security policy

This app handles customer contact details, device records, payments, photos, signatures and potentially device unlock details. Treat these as sensitive information.

## Supported versions

| Version | Status |
| --- | --- |
| Latest source / 1.0.x | Security reports accepted; updates are best effort |
| Older versions | Upgrade and review changes |

This is community-maintained software. No response-time or production-security guarantee is offered.

## Report a vulnerability privately

1. Open the repository's **Security → Advisories → Report a vulnerability**:
   https://github.com/SunilBB07/mobile-repair-shop/security/advisories/new
2. Describe the affected version, impact and safe reproduction steps. Use fictional records.
3. Do not include live keys, customer information, database exports or device unlock data.
4. If GitHub private vulnerability reporting is not enabled, ask the maintainer to enable it in an issue **without revealing vulnerability details**, or use a private contact method listed on the maintainer's GitHub profile. There is no public security email configured in this repo.
5. Allow time for investigation and a fix before public disclosure.

## Important existing-installation warning

An earlier initial migration contained a fixed lock-encryption key. Treat that historic value as publicly exposed. The current migration generates a random value for **new installations**. Editing the file does not rotate an existing database or erase old Git history.

**Do not simply replace a running shop's `lock_key`.** Stored device locks may become unreadable. A trusted developer must back up and test a migration that decrypts existing data with the old key, re-encrypts with a fresh key, and validates it without logging plaintext. Review key access and database function grants at the same time. Historical copies, forks and clones can retain removed content.

The existing `get_settings()` RPC returns Settings values, and `get_lock_key()` is a security-definer helper in the original schema. Have a security reviewer check their execution grants and key exposure before storing real device unlock details. This documentation/configuration cleanup is **not** a full authorization audit and does not silently change those application/database contracts.

If any real account token or service key was ever committed, revoke/rotate it at the provider. Removing it from a file or Git history is not enough.

## Deployment checklist

- Put only project URL and public anon/publishable configuration in `VITE_` variables. All `VITE_` values are browser-visible.
- Keep Supabase service-role keys, SMTP passwords and provider access tokens in trusted server secret stores only.
- Use HTTPS. Match the app URL, authentication redirects and invite-staff `APP_ORIGIN` exactly.
- Keep database RLS enabled. Test denied access with anonymous users and each staff role, not just the owner.
- Configure private Storage policies explicitly. Do not assume creating a private bucket creates the correct policies.
- Keep each staff account separate. Use least privilege. Disable departed staff promptly.
- Store no real data in the local demo. Mock authentication is development-only.
- Review public tracking responses and signed URL lifetimes. Share tracking links only with the intended customer.
- Get consent before collecting device photos, signatures or unlock information. Minimize retention and comply with applicable law.
- Encrypt and restrict backup access. Test restores separately. Never commit exports.
- Review dependency audit findings and update regularly. A successful build is not a vulnerability scan.
- Do not place WhatsApp Cloud API access tokens in browser code. Use a trusted server for any future Cloud API integration.

## Scope of repository scans

A working-tree scan can find likely literals; it cannot prove that no secret has ever existed, audit a live service, or remove old Git history. Generated screenshots must be visually checked too. Provider dashboards, deployed databases and GitHub repository secret settings need separate review.
