# Repository Guidance

## UI/UX work

For any task that changes how the product looks, feels, moves, or is operated,
read `docs/UI_UX_GUIDE.md` before editing code. This includes new pages and
components, layout and responsive changes, forms, navigation, visual styling,
interaction states, accessibility, charts, and UI reviews.

Use the guide as durable project context, not as a substitute for inspecting the
current implementation. Preserve established product behavior and visual
language unless the user explicitly asks for a redesign. User instructions and
repository constraints take precedence over the guide.

Do not load the full UI/UX Pro Max catalog for every task. Use its local search
tool only when a UI decision needs deeper research, such as a new product-wide
direction, an unfamiliar interaction, a focused accessibility concern, or
stack-specific implementation guidance. Follow the query recipes in
`docs/UI_UX_GUIDE.md` and use the smallest relevant query.

Pure backend, API, data-model, infrastructure, and non-visual scripting tasks do
not need the UI/UX guide.

## Verification

For frontend changes, run `npm run build`. When the task affects layout or
interaction, also inspect the result at relevant responsive widths and verify
keyboard access, visible focus, loading/error/empty states, and reduced-motion
behavior where applicable.
