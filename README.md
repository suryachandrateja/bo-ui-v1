# Test Project UI

Bank-facing frontend for the `banking_dashboard` Frappe app in
`/Users/tejad/wdcs/banking-configuration`. The app runs from the separate Bench
workspace in `/Users/tejad/wdcs/banking-configuration-runtime`.

This repo is intentionally separate from both the application source and Bench
runtime. Bench/Frappe owns Object Types, Products, Rates, Offers, Programs, and
typed metadata. This Vue app owns the client-facing workflow and presentation.

## Run

Start the Frappe backend first:

```sh
cd /Users/tejad/wdcs/banking-configuration-runtime
docker compose -f .devcontainer/docker-compose.yml up -d
docker compose -f .devcontainer/docker-compose.yml exec -d -w /workspace/development/frappe-bench frappe bench start
```

Start the frontend:

```sh
cd /Users/tejad/wdcs/test-project-ui
npm run dev -- --host 0.0.0.0
```

Open:

```text
http://development.localhost:5174
```

Use the local POC credentials:

```text
Administrator / admin
```

## Verify

```sh
npm run build
curl -I http://development.localhost:5174/
```

The create workflow asks only for Object Type and code. It requires at least
one enabled `Bank Object Type` for the selected workspace. Existing runtime
records created before the type-first model must be migrated before their
configured metadata can be edited.

## Docs

- `docs/ARCHITECTURE.md`
- `docs/UX_ARCHITECTURE.md`
- `docs/OFFER_TYPE_ADMIN_API_REQUIREMENTS.md`
- `docs/BENCH_REQUIREMENTS.md`
- `docs/RUNBOOK.md`
- `docs/COMMAND_JOURNAL.md`

## Current Frappe UI Note

`frappe-ui` is installed and its Vite/Tailwind integration is configured. Direct imports from the main `frappe-ui` component barrel are avoided in this first POC because `frappe-ui@0.1.278` exports source files that the newest Vite TypeScript scaffold type-checks strictly.
