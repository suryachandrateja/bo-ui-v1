# Bench Requirements For Existing Business-Object Behavior

The complete domain API contract for Offer Type administration is specified in
[`OFFER_TYPE_ADMIN_API_REQUIREMENTS.md`](./OFFER_TYPE_ADMIN_API_REQUIREMENTS.md).
This document remains the concise statement of the existing type-first runtime
behavior that the administration APIs must preserve.

The legacy dashboard does not create offers/products/programs by asking for every metadata field up front. Creation is type-first.

The Frappe Bench model must preserve that behavior:

```text
Create Offer
  -> choose Offer Type
  -> enter Offer Code
  -> create draft
  -> render metadata from the selected Offer Type
```

The same pattern applies to Products and Programs through generic business-object types.

## Existing Behavior To Preserve

1. Create only asks for type and code.
   - Offer creation asks for `Offer Type` and `Offer Code`.
   - Product/Program creation should ask for `{Object Kind} Type` and `{Object Kind} Code`.

2. Type is the schema/template selector.
   - `BC_Offer` is not just a label.
   - It decides which groups, fields, statuses, mappings, and metadata render on the details page.

3. Details pages render metadata from type configuration.
   - Standard fields render first.
   - Then configured metadata groups render.
   - Each group contains configured fields.

4. Type administration defines the template.
   - Type name
   - Enabled flag
   - Groups
   - Statuses
   - Mappings

5. Groups define sections.
   - Friendly group name
   - Database group name
   - Instructions
   - Color
   - Enabled flag
   - Repeatable flag
   - Unique identifier fields
   - Data fields

6. Fields define behavior.
   - Friendly name
   - Database name/key
   - Instructions
   - Enabled flag
   - Visibility rule
   - Required rule
   - Data type
   - Source type
   - Lookup, rule, content-block, user/group, link-column behavior

## Required DocTypes

Use names like these in Frappe. The exact naming can change, but the relationships should not.

1. `BankObjectType`
   - Replaces/represents legacy `Offer Type`, `Product Type`, and `Program Type`.
   - Fields: object kind, type name, enabled flag, default status, version policy, default code/name policy.

2. `BankObjectTypeGroup`
   - Child/linked DocType under `Bank Object Type`.
   - Represents UI metadata sections.
   - Fields: friendly name, database name, display order, instructions, color, enabled, repeatable.

3. `BankObjectTypeField`
   - Child/linked DocType under `Bank Object Type Group`.
   - Represents one configurable field.
   - Fields: friendly name, field key, data type, required, visibility rule, source type, options source, display order, unique-id flag.

4. `BankObjectTypeStatus`
   - Child/linked DocType under `Bank Object Type`.
   - Fields: status name, default flag, enabled flag, editable flag, security/role policy, transition action.

5. `BankObjectTypeMapping`
   - Child/linked DocType under `Bank Object Type`.
   - Maps configured fields to fulfillment, pricing, export, and data-platform payloads.

6. `BankOffer`, `BankProduct`, `BankProgram`
   - Runtime instance DocTypes.
   - Each instance links to its selected `Bank Object Type`.

## Required API Shape

The UI needs these endpoints or equivalent Frappe resource APIs:

```text
GET /api/resource/BankObjectType?filters={"object_kind":"Offer","enabled":1}
GET /api/resource/BankObjectType/{name}
POST /api/method/...create_offer
POST /api/method/...create_product
POST /api/method/...create_program
GET /api/method/...get_object_metadata?object_kind=Offer&object_id=...
POST /api/method/...save_object_metadata
```

Create APIs should accept only the creation-level information:

```json
{
  "object_type": "BC_Offer",
  "code": "WYOMIN2"
}
```

The metadata APIs should return the configured groups/fields for the selected type:

```json
{
  "object_type": "BC_Offer",
  "standard_fields": ["Offer Type", "Offer Code", "Version", "Status"],
  "groups": [
    {
      "name": "Associated Offer Template",
      "repeatable": false,
      "fields": [
        {
          "field_key": "associated_offer_template_name",
          "label": "Associated Offer Template Name",
          "data_type": "select",
          "required": false,
          "visibility": "always"
        }
      ]
    }
  ]
}
```

## Storage Rule

Use separate stable runtime DocTypes per business-object kind: `BankOffer`, `BankProduct`, and `BankProgram`. Do not collapse them into a generic runtime object and do not store active metadata values in an EAV table.

Each `BankObjectTypeGroup` must materialize a tenant-owned custom child DocType. Each configured field becomes a real typed column, and Frappe adds a type-scoped Table field to the stable runtime parent.

| Configuration action | Required backend action |
|---|---|
| Create group | Create generated child DocType and parent Table field |
| Add field | Add a typed column through Frappe DocType metadata |
| Edit field | Reconcile its label, options, order, visibility, and safe schema changes |
| Disable field or group | Hide it while preserving its column/table and existing values |
| Repeatable group | Permit multiple Frappe child rows |
| Nonrepeatable group | Enforce at most one Frappe child row |

Every accepted schema edit must advance `BankObjectType.schema_version` so clients can invalidate cached configuration. Stable operational fields remain flat columns. JSON is limited to configuration rules, mapping payloads, explicit JSON-typed fields, and integration snapshots.

## Current UI Status

The current Frappe UI POC still demonstrates some local template data. The next correction is to make create type-first:

```text
Create Offer
  -> Offer Type + Offer Code only
  -> details page renders metadata for that type
```

Bench must own the type/group/field/status/mapping configuration so the frontend is not inventing metadata.
