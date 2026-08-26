# Runbook

## Start Backend

The Frappe application source is under:

```sh
/Users/tejad/wdcs/banking-configuration
```

The active Bench runtime is under:

```sh
/Users/tejad/wdcs/banking-configuration-runtime
```

Expected backend URL:

```text
http://development.localhost:8000
```

Expected local credentials:

```text
Administrator / admin
```

## Start Frontend

From:

```sh
/Users/tejad/wdcs/test-project-ui
```

Run:

```sh
npm run dev
```

Expected frontend URL:

```text
http://development.localhost:5174
```

The Vite dev server proxies `/api` calls to the Frappe backend.

The UI expects the installed app to expose methods beneath
`banking_dashboard.api`. Override `VITE_FRAPPE_METHOD_NAMESPACE` only when the
installed app uses a different namespace.

In `frappe-ui/vite`, `frappeProxy.port` is the Vite frontend port. The backend target is the Frappe webserver port, which defaults to `8000` when `common_site_config.json` is not nearby.

Use `development.localhost`, not plain `localhost`, because Frappe routes requests by site host.

## Required Bench Configuration

Before creating runtime objects, configure at least one enabled `Bank Object
Type` for each required Object Kind. The type must have an enabled default
status. Program types must also resolve a Program Type and Program Owner.

Runtime records created before `object_type` became mandatory must be migrated
before the UI can load or save their configured metadata.

## Build

Run:

```sh
npm run build
```

Current status: passing. Direct imports from the `frappe-ui` component barrel were removed because they caused `vue-tsc` to type-check Frappe UI package source. The project keeps the Frappe UI Vite/Tailwind setup and uses local visual primitives for this first buildable POC.

## Known Setup Warnings

- Local Node is `v25.9.0`, which is newer than many frontend dependency test matrices.
- `fsevents` optional native build emitted a warning during install but npm completed successfully.
- `npm install frappe-ui` reported two moderate vulnerabilities.
- npm reported install-script approval warnings for some packages.
