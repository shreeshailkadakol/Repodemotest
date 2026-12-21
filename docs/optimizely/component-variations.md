# Optimizely CMS: component variations

Data-driven catalogue: `data/cmsComponentVariations.ts`. Specs: `cmsComponents.spec.ts` (`@CmsComponents`, `@CmsValidation`), `cmsComponentVariations.spec.ts` (`@CmsVariations`), `cmsComponentAutomationE2E.spec.ts`.
Run: `npm run test:cms:components`, `npm run test:cms:variations`.

## What this CMS actually supports

Block types (live "Create Shared Block"): **Button, Contact, Page List, Teaser, Editorial, Jumbotron, Testblock.**
Only the types in `CMS_COMPONENT_VARIATIONS` are automated (Editorial, Teaser, Jumbotron, Button). Adding a type is one catalogue entry, no new code.

**Per-instance variation: display options.** Every content-area item has *Display As: Automatic / Full / Wide / Half / Narrow*. It applies to that usage on that page only (the shared block is not changed) and the published wrapper carries the option as a class, e.g. `div.block.narrow.teaserblock`. Automation: `setDisplayOption`, `getDisplayOption`, data `DISPLAY_VARIATIONS`.

## Requested variations vs implementation

| Requested | Status | Covered by |
|---|---|---|
| Banner: Hero Banner | Supported | Jumbotron (image, large heading, small heading, button text, button link) |
| Banner: Text-Only Banner | **Unsupported** | no text-only mode |
| Banner: Promotional Banner | **Unsupported** | no such block or property |
| Card: Horizontal / Vertical / Featured | **Unsupported** | Teaser has no layout or featured property; only the display options above |
| Text: Rich Text | Supported | Editorial (TinyMCE) |
| Text: Plain Text | **Unsupported** | no plain-text block |
| Text: Two-Column Text | **Unsupported** | no column property |

The source of truth is `REQUESTED_VARIATIONS` in the data file. Unsupported entries are generated as **skipped** tests (`TC-VA-<family>-<name>`) carrying the reason, so the report states them explicitly. Do not add one without a live DOM inspection that finds the real property.

## Tests

| TC | Scenario |
|---|---|
| TC-CC-`<id>` | author each catalogue block, validate CMS + frontend |
| TC-CV-`<id>-<field>` | required-field validation generated from `required: true` |
| TC-VA01 | one block instance switched through Full, Wide, Half, Narrow, published and validated each time |
| TC-VA02 | display option is per page: Full on one page, Narrow on another, shared content identical |
| TC-VA-* | requested variation mapped (executed) or unsupported (skipped) |

## Jumbotron (Hero Banner) fields

Create form: *Button text* and *Button link* (required). Block editor: *Image*, *Image description*, *Large heading* (`heading`), *Small heading* (`subHeading`). The link property is an **Add Link** button that opens "Create Link" (Page / Media / E-mail / External link). Published markup: `div.block.jumbotronblock` with a background image, `h1`, `p.lead` and `a#jumboLink`.
