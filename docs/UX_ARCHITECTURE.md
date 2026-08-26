# Experience Architecture

## Why the first interface looked the way it did

The original interface was not adopted from a deliberate product template. It
grew through several proof-of-concept passes:

1. A Vite and Vue starter was replaced by a thin Products and Offers dashboard.
2. That dashboard was expanded to resemble an existing dense offer editor.
3. The editor was rebuilt around the backend domains Offers, Products, and
   Programs when the Frappe object model became clearer.
4. A conservative banking visual system was applied after the interaction model
   was already established.

That sequence produced a reliable backend demonstration, but it also made the
backend object hierarchy the primary user experience. The result was visually
orderly while still requiring unnecessary context switching: authentication
lived inside navigation, the first visible row was implicitly selected, lists
and editing competed for space, creation shifted the entire page, and lifecycle
information looked actionable even though no transition API exists yet.

## Current experience model

The rearchitecture is task-first while preserving the Frappe model.

```text
Sign in
  -> Overview
       -> Work needing attention
       -> Configuration libraries
       -> New draft shortcuts
  -> Library (Offers, Products, or Programs)
       -> Search and lifecycle filter
       -> Explicitly open a record
  -> Focused editor
       -> Identity and lifecycle context
       -> Type-defined metadata
       -> One persistent save path
```

### Overview

Overview is the default authenticated destination. It answers three operational
questions before asking the user to choose a backend object type:

- What needs attention?
- What is currently in progress?
- Where do I go to create or find a configuration?

### Libraries

Offers, Products, and Programs remain separate because they are distinct
runtime DocTypes and have different operational context. Their list views use a
shared interaction model: search, lifecycle filter, explicit record opening,
and a single create action.

### Creation

Creation remains type-first by design. A dedicated screen asks only for type and
code, previews the type defaults, then takes the user directly to configuration.
The frontend does not invent fields that belong to the selected Bank Object
Type.

### Editing

Editing is a focused destination instead of a side effect of viewing a list.
The record identity, version, lifecycle, and operational context remain visible
beside the type-defined form. Unsaved changes are explicit, navigation away is
guarded, and save/discard actions stay together.

## Preserved contracts

- Frappe remains the source of truth for authentication, permissions, object
  types, metadata groups, fields, statuses, and stored values.
- Offers, Products, and Programs remain separate runtime domains.
- Create APIs still receive only `object_type` and `code`.
- Metadata is loaded and saved through the existing generic metadata API.
- Status display continues to derive from backend status values. The UI does
  not pretend to perform lifecycle transitions without a backend endpoint.
- Keyboard access, visible focus, semantic labels, error recovery, responsive
  layouts, and reduced-motion behavior remain completion criteria.

## Next product decisions

The following additions should be based on real operator workflows and backend
support rather than visual convention:

- routable URLs for overview, libraries, and individual records;
- real review, approval, and deployment actions with role and confirmation
  policies;
- validation results and incomplete-field counts in the work queue;
- ownership, assignment, and activity history;
- saved views and bulk actions when record volume justifies them.

