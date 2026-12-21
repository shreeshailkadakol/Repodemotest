# Block type authoring: "Signout Button"

Automates Settings -> Content Types -> Create New... -> Block Type, then uses the type as a shared block.

- Page object: `components/optimizely/cmsContentTypeComponent.ts` (extends `CmsSharedBlockComponent`)
- Data factory: `data/cmsBlockTypes.ts` (valid/invalid names, properties, instance data)
- Spec: `tests/specs/optimizely/cmsBlockType.spec.ts` (`npm run test:cms:blocktype`)

## Rules observed on the live CMS (assertions use only these)
| Field | Behaviour |
|---|---|
| Name* | Must start with a letter; letters, digits, `_` only. Space, `-`, `@`, `#`, `!`, leading digit rejected: inline message, Create disabled. |
| Empty / whitespace Name | Create disabled; whitespace shows `"Name" cannot be empty.` |
| Max length | Input stops at 255 characters; no error shown. |
| Duplicate Name | Not checked while typing; server rejects on Create: `The name X is already in use by another content type.` |
| Display name, Description | Optional. "Signout Button" has a space, so it is the Display name; Name is `SignoutButton`. |
| Property | Add Property -> Text -> Name*, Text Type* (String / Long string / XHTML string); Save disabled until valid; same Name rule. |

## Behaviour notes
- Idempotent: an existing `SignoutButton` is reused. Types are always retained (cleanup is disabled). The pre-existing "sign in button" type is never touched.
- TC-BT16 (no admin rights) runs only when `OPTIMIZELY_CMS_RESTRICTED_USERNAME/PASSWORD` are set; otherwise it is skipped.
- A block type created in the admin UI has no view template: the published page renders only an empty `div.block.blockdata`. Property values are saved and published in the CMS but not shown on the frontend without developer-supplied code.
