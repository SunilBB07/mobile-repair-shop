# Contributing

Thank you for helping small shops. Documentation, translations, accessibility fixes and careful bug reports all help.

## Before you start

- Read the [Code of Conduct](CODE_OF_CONDUCT.md).
- Search existing issues before opening a new one.
- Use the issue templates for bugs and feature ideas.
- For a large change, discuss the plan in an issue first.
- Report vulnerabilities privately. See [SECURITY.md](SECURITY.md).

## Run locally

Use Node.js 22 and npm.

```sh
npm ci
npm run demo
```

The demo uses fictional browser-local records. It is not a complete substitute for Supabase integration testing. For connected work, follow [docs/SETUP.md](docs/SETUP.md) with a separate test project, copy `.env.example` to `.env.local`, fill it privately, then run `npm run dev`.

## Make a pull request

1. Fork the repository and work in your own copy.
2. Keep each pull request focused. Do not mix a cleanup with unrelated business-rule changes.
3. Follow existing React, TypeScript and Tailwind patterns. Keep types strict.
4. Keep UI text short. Test on a narrow phone viewport and a desktop.
5. Run `npm ci` and `npm run build`. Describe any warnings.
6. For database changes, add a new ordered migration and explain upgrade/rollback risks. Do not silently rewrite deployed database behavior.
7. Test owner and staff access for permission-related changes. Never fix access problems by disabling RLS.
8. Describe what changed, why, how you tested it and any known limits. Use the PR template.

## Protect privacy

Never commit `.env` files, secrets, real emails or phones, customer photos, device unlock details, database dumps or real tracking/invitation URLs. Use `owner@example.com`, `staff@example.com`, `9XXXXXXXXX` and fictional names. Inspect screenshots and generated assets too. Do not include `node_modules`, `dist` or browser binaries.

## Screenshots and artwork

All shipped project artwork must be original or have clear compatible licensing and attribution. The eight phone captures in `docs/images/screenshots/` are 390 × 844 CSS pixels at 2× (780 × 1688 PNG pixels). The 1600 × 900 hero is composed from those original captures on a green background. Do not keep duplicate image folders.

To refresh them, start `npm run demo`. In another terminal, install the optional browser tools without adding them to app dependencies, then capture:

```sh
npm install --no-save --package-lock=false playwright @sparticuz/chromium
node scripts/capture-screenshots.mjs
node scripts/smoke-demo.mjs
```

The capture script clears its isolated browser's demo storage, seeds fictional records and signs in with the demo owner. It does not connect to Supabase. On minimal Linux containers, Chromium may need additional system libraries. These browser tools are not required for normal app builds.

Use only the explicitly fictional sample numbers generated in `src/lib/demo.ts`; never substitute a real contact or send messages to sample numbers. Inspect the captures before committing.

## Tests today

Before submitting, run:

```sh
python3 scripts/check-privacy.py
npm ci
npm run build
```

Check README image paths and anchors, review browser console errors, and keep demo authentication out of production bundles. Test the manual invitation workflow's missing-configuration path without using live credentials. Do not run deployment workflows just to test documentation.

CI installs the lockfile and builds the app. There is no full automated database integration suite yet. State manual checks honestly, including which features were not tested. Never describe a build as proof of a secure live deployment.

Contributions are accepted under this project's MIT License.
