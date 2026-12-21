# Optimizely CMS: Hero Banner component authoring

One workflow: create the Hero Banner as a standalone shared block, publish it, modify it, and validate the saved fields in the CMS. No page is created or visited.
Page object: `CmsHeroBannerComponent` (`components/optimizely/cmsHeroBannerComponent.ts`, extends `CmsSharedBlockComponent`).
Spec: `tests/specs/optimizely/cmsHeroBanner.spec.ts` (`@CmsHeroBanner`). Data: `HERO_BANNER_DATA` in `data/cmsComponentVariations.ts`.
Run: `npm run test:cms:hero` (QA/sandbox only).

## Mapping to this CMS

| Request | Implementation |
|---|---|
| Hero Banner component | **Jumbotron** block (toolbar Create (+) > Create Shared Block) |
| Heading / Description | Large heading (`heading`) / Small heading (`subHeading`) |
| CTA text / URL | Button text / Button link (`/products`) |
| Hero image | existing library asset `logotype.png` (`imageFile`), selected in the image picker |
| Variation "Image Right" | **Unsupported**: no layout/position property exists. TC-HB02 is skipped with the reason |

Names get `QA-Auto` prefix and a per-run token, so runs never collide. Created blocks are always retained (cleanup is disabled).

## Flow

TC-HB01:
1. `authorHeroBanner(component)`: create the Jumbotron as a shared block (Button text/link on the create form; image and headings in the block editor), publish.
2. `verifyBlockFields`: the saved text fields are read back from the block editor.

TC-HB03: as TC-HB01, then `modifyHeroBanner` edits heading, description and CTA text, republishes, and the updated values are read back.

Failures keep a screenshot and video (Playwright config) and the authored spec is attached to the report.
