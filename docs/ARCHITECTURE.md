# Architecture

`test-project-ui` is a standalone bank-facing frontend for the Frappe backend POC in `wdcs/test-project`.

## What Each Piece Does

`test-project`:

- Runs Frappe Bench, Frappe Framework, MariaDB, and Redis.
- Owns DocTypes such as `Bank Product`, `Bank Product Rate`, and `Bank Offer`.
- Provides generated REST APIs under `/api/resource/...`.

`test-project-ui`:

- Runs a Vue + TypeScript app with Vite.
- Uses Frappe UI's Vite/Tailwind ecosystem as the intended frontend foundation.
- Presents product and offer configuration as a banking workspace instead of raw Frappe Desk screens.
- Talks to the Frappe backend through HTTP APIs.

## Boundary

The Frappe backend is the configurable business-object control plane. The UI is the bank-facing workflow layer.

That means Frappe can store and validate product/offer configuration, while this app decides the client vocabulary, navigation, task flow, and presentation.

## Current Integration

The API client in `src/api/frappe.ts` calls:

- `POST /api/method/login`
- `GET /api/method/frappe.auth.get_logged_user`
- `POST /api/method/logout`
- `GET /api/resource/Bank Product`
- `GET /api/resource/Bank Offer`
- `GET /api/resource/Bank Program`
- `GET /api/resource/Bank Object Type`
- `POST /api/method/banking_dashboard.api.create_offer`
- `POST /api/method/banking_dashboard.api.create_product`
- `POST /api/method/banking_dashboard.api.create_program`
- `GET /api/method/banking_dashboard.api.get_object_metadata`
- `POST /api/method/banking_dashboard.api.save_object_metadata`

Offer Type administration uses the domain contract under
`banking_dashboard.object_type_api`, including identity lifecycle, group/field,
status/action, mapping, connection, widget, validation, and publication
methods. The frontend deliberately does not fall back to direct child-table
mutations because those bypass aggregate validation, optimistic concurrency,
and atomic publication.

Creation is type-first: the frontend sends only `object_type` and `code`. Names,
initial statuses, Program classification, metadata groups, and metadata field
behavior are derived by the installed `banking_dashboard` Frappe app.

Vite proxies `/api` to the backend site at `http://development.localhost:8000`.
It also proxies Frappe's `/app` to `/desk` redirect during development so the
client can read the authenticated session's CSRF token before create, save, and
logout requests. A permission response from `get_logged_user` represents a
guest session because that Frappe method does not allow guest access.

The frontend must be opened with the Frappe site host:

```text
http://development.localhost:5174
```

Opening `http://localhost:5174` serves the page, but Frappe's site-based routing sees the site as `localhost`, which does not exist in the backend POC.

## Important Finding

`frappe-ui@0.1.278` exports Vue/TypeScript source directly. With the newest Vite scaffold and strict `vue-tsc`, importing the main `frappe-ui` component barrel caused the build to type-check Frappe UI internals and fail on dependency/source typing issues.

For this first POC, the project keeps:

- `frappe-ui` installed.
- Frappe UI Tailwind preset configured.
- Frappe UI Vite plugin configured.

But the visible button/badge/spinner elements are local markup for now. The next architecture decision is whether to pin to Frappe's own starter stack, loosen TypeScript settings, or use Frappe UI selectively.
