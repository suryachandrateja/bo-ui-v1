# UI/UX Guidebook

This is the durable design and experience guide for the bank-facing Vue
workspace. It distills the parts of UI/UX Pro Max that are relevant to this
repository, while keeping the full catalog available for focused searches.

The guide is intentionally compact. Existing product behavior and the current
design language remain the primary source of truth.

## Product character

This product is an enterprise banking operations workspace for managing offers,
products, programs, templates, and their lifecycle. It should feel:

- trustworthy and operational rather than promotional;
- dense enough for expert users, but easy to scan;
- calm, precise, and predictable;
- explicit about status, ownership, effects, and next actions;
- efficient for repeated keyboard-and-mouse workflows.

The visual direction is restrained minimalism with a strong grid, low visual
variance, subtle motion, and relatively high information density. Avoid novelty
that makes operational data harder to compare or actions harder to predict.

## Decision order

When design considerations conflict, decide in this order:

1. Correctness, safety, and clear recovery.
2. Accessibility and complete keyboard operation.
3. User comprehension and task efficiency.
4. Consistency with existing components and tokens.
5. Responsive resilience and performance.
6. Visual polish and motion.

Do not trade a higher-priority concern for a lower-priority aesthetic effect.

## Existing visual system

Preserve the system already established in `src/style.css` unless a redesign is
requested:

- IBM Plex Sans is the product typeface.
- The dark blue-green sidebar, teal active state, pale neutral canvas, white
  panels, compact radii, fine borders, and restrained shadows define the visual
  language.
- Existing CSS custom properties such as `--bg`, `--panel`, `--ink`, `--muted`,
  `--line`, `--nav`, `--nav-active`, and semantic status colors are the default
  tokens. Add semantic tokens at `:root` instead of scattering raw color values
  through components.
- Reuse the existing spacing, radius, border, and elevation rhythm. Avoid a
  unique shadow, radius, or spacing scale for each component.
- Use one coherent SVG icon family. Do not use emoji as interface icons.

Use hierarchy through typography, spacing, alignment, and contrast. Color alone
must never communicate status or selection.

## Layout and responsiveness

- Start with the narrow layout, then enhance for larger screens.
- The interface must remain usable from 320px upward with no page-level
  horizontal scrolling.
- Check representative widths of 375px, 768px, 1024px, and 1440px when a change
  affects layout.
- Allow text and controls to shrink within grid/flex layouts with `min-width: 0`.
  Wrap collections before truncating essential labels.
- Keep long URLs, IDs, and user content resilient with appropriate wrapping.
- Maintain readable line lengths: roughly 35-60 characters on narrow screens
  and 60-75 for long-form text on desktop.
- Avoid nested scrolling unless the workflow clearly benefits from it.
- Sticky or fixed UI must reserve space and must not obscure focused controls.
- Preserve the current desktop information density, but increase space and hit
  areas where touch input requires it.

## Components and interaction

- Prefer native semantic elements. A control that performs an action is a
  `button`; navigation is a link; form fields have persistent visible labels.
- Every interactive element needs hover, focus-visible, active/pressed,
  disabled, loading, success, and error behavior when those states apply.
- Do not make essential actions hover-only.
- Use at least a 44x44px effective target for primary touch controls, with enough
  separation to prevent accidental activation.
- Keep one clearly dominant primary action per view or form. Subordinate
  secondary and destructive actions visually and spatially.
- Disable repeated submission while an async action is running and provide
  immediate progress feedback.
- Preserve the user's context after actions: selection, filters, scroll
  position, and useful form input should not disappear unexpectedly.
- Confirm destructive actions when recovery is difficult; prefer an undo path
  when practical.

### Selection controls

- Use the shared `ChoiceSelect` for short, known option sets so selection menus
  keep the workspace's scale, tokens, focus behavior, and keyboard support.
- Do not create page-specific dropdowns or use raw native selects as a styling
  shortcut. The operating-system menu can visually overwhelm this dense UI.
- Keep option rows concise. Group only when the grouping helps users decide;
  avoid turning a selector into a container for descriptions, metadata, or
  unrelated actions.
- Use a searchable combobox when choices are numerous or users know what they
  want to find. Do not force a long catalog into a basic dropdown.
- Preserve Arrow key navigation, typeahead, Enter/Space selection, Escape to
  close, selected-state text plus icon, and visible focus.

For data-heavy lists, prioritize stable column alignment, scannable status and
owner information, predictable sorting/filtering, and useful empty/loading/error
states. If users must repeat an operation across rows, consider multi-select and
bulk actions instead of forcing one-row-at-a-time work.

## Forms and feedback

- Use a visible label for every field; placeholders are examples or hints, not
  labels.
- Put specific validation guidance next to the relevant field and connect it
  with `aria-describedby`.
- For a failed multi-field submission, keep inline messages and add a focusable
  error summary linked to each invalid field.
- Error messages state what happened and how the user can recover.
- Distinguish read-only from disabled both visually and semantically.
- Use semantic input types and browser autofill attributes where appropriate.
- Do not add a form library solely because the source skill mentions one. Use a
  dependency only when the form complexity justifies it and the user authorizes
  the broader change.

## Accessibility baseline

Treat these as completion criteria, not optional polish:

- Text and essential controls meet WCAG AA contrast; normal text targets at
  least 4.5:1.
- All functionality works with a keyboard in a logical tab order.
- Focus is clearly visible and is not hidden behind sticky UI or overlays.
- Nav-heavy layouts provide a skip link to the main content.
- Headings form a meaningful hierarchy, and landmarks identify major regions.
- Icon-only controls have accessible names. Decorative icons are hidden from the
  accessibility tree.
- Status is not conveyed by color alone; pair it with text and, where helpful,
  an icon.
- Async updates that matter are announced without stealing focus.
- Zoom and text scaling remain available; growing text does not hide actions or
  critical data.
- Motion respects `prefers-reduced-motion` and leaves the final state fully
  usable.

## Motion

Motion explains cause and effect; it is not decoration. Prefer short,
interruptible transitions using `transform` and `opacity`. Keep the interface
interactive during animation, avoid layout-shifting properties, and render the
final state immediately for reduced-motion users. A dense operations workspace
rarely needs entrance choreography.

## Vue, Frappe UI, and Tailwind conventions

- Continue using Vue 3 Composition API with `<script setup lang="ts">`.
- Keep components typed and use PascalCase component names.
- Extract cohesive components and composables as `App.vue` grows; do not move
  related logic into mixins.
- Reuse Frappe UI components when they integrate cleanly with the current Vite
  and TypeScript setup. Preserve the repository's direct source-import approach
  until its documented compatibility constraint changes.
- Prefer existing CSS variables and shared component classes for the design
  system. Tailwind utilities are appropriate for local layout composition, but
  avoid duplicating the same visual recipe across many templates.
- Do not add a UI package for a component already available through Frappe UI or
  straightforward semantic HTML/CSS.

## Working method

Before editing:

1. Inspect the affected UI and nearby patterns.
2. Identify the main user task, critical information, and risky actions.
3. List the states that must work: default, hover/focus, loading, empty, error,
   success, and disabled as applicable.
4. Decide whether this guide is sufficient or a focused catalog query is useful.

After editing:

1. Run `npm run build`.
2. Check affected responsive widths.
3. Complete the flow using only the keyboard.
4. Check visible focus, contrast, overflow, long text, and empty/error/loading
   states.
5. Check reduced motion if animation changed.

## Focused UI/UX Pro Max lookups

The full source catalog currently lives at:

```text
/Users/tejad/ui-ux-pro-max-skill
```

Its search script is:

```text
/Users/tejad/ui-ux-pro-max-skill/src/ui-ux-pro-max/scripts/search.py
```

Use it only when deeper guidance will materially improve the decision. Keep each
query to one dominant intent and 2-5 meaningful terms.

```bash
# New page or product-wide direction
python3 /Users/tejad/ui-ux-pro-max-skill/src/ui-ux-pro-max/scripts/search.py \
  "enterprise banking operations dashboard" \
  --design-system --project-name "Bank Product Workspace" --format markdown \
  --variance 3 --motion 2 --density 8

# One observable UX or accessibility outcome
python3 /Users/tejad/ui-ux-pro-max-skill/src/ui-ux-pro-max/scripts/search.py \
  "focus not obscured sticky sidebar" --domain ux --max-results 5 --full

# Vue implementation detail
python3 /Users/tejad/ui-ux-pro-max-skill/src/ui-ux-pro-max/scripts/search.py \
  "typed reusable form component" --stack vue --max-results 5 --full
```

Verify that results match this product, platform, and established visual system.
Retry once with a narrower query if results are irrelevant. Generated palettes,
fonts, or styles are suggestions, not automatic replacements for the current
tokens. Do not persist generated design-system files unless the user asks for a
new or revised product-wide direction.

If the external skill directory is unavailable, continue with this handbook and
clearly labeled general design judgment.

## Provenance

This handbook was adapted on 2026-08-21 from UI/UX Pro Max 2.13.0 by Next Level
Builder (MIT License), then tailored to this repository's existing Vue/Frappe UI
implementation. It is a project guide, not a vendored copy of the full skill.
