---
description: Author and validate Optimizely CMS components (text blocks, assets, shared blocks, variations) in CMS and on the published frontend
argument-hint: "<text|assets|shared|variations|all> [component type] [TEST_ENV]"
---

Run the **CMS component authoring automation** for: **$ARGUMENTS**.

Scope map (existing, reusable code; extend it, do not rewrite):

| Area | Spec (tag) | Page object | Data |
|---|---|---|---|
| Text + variations | `tests/specs/optimizely/cmsComponents.spec.ts` (`@CmsComponents`) | `CmsAuthoringComponent` | `data/cmsComponentVariations.ts` |
| Assets | `cmsAssets.spec.ts` (`@CmsAssets`) | `CmsAssetComponent` | `data/assets/` |
| Required-field validation (`@CmsValidation`, from `required: true` in the catalogue) | `cmsComponents.spec.ts` | `CmsAuthoringComponent` | `data/cmsComponentVariations.ts` |
| Shared components | `cmsSharedComponents.spec.ts` (`@CmsShared`) | `CmsSharedBlockComponent` | `data/cmsComponentVariations.ts` |
| Variations (display options, requested vs supported) | `cmsComponentVariations.spec.ts` (`@CmsVariations`) | `CmsAuthoringComponent` | `DISPLAY_VARIATIONS`, `REQUESTED_VARIATIONS` |
| End-to-end (page + asset + shared Hero Banner + variations) | `cmsComponentAutomationE2E.spec.ts` (`@CmsE2E`) | all of the above | `data/cmsComponentVariations.ts` |

Details: `docs/optimizely/asset-authoring.md`, `shared-components.md`, `component-variations.md`. Page creation alone is `/cms-page`.

All page objects extend `CmsPageComponent` (login via `OptimizelyLoginComponent`, SmartLocator methods, `waitSmart`).

Steps:
1. Pick the area from `$ARGUMENTS`. For a NEW component type, add one entry to `CMS_COMPONENT_VARIATIONS` (type, target area, fields, `frontendSelector`); set `verified: false` until step 2 is done. Mark mandatory properties `required: true` (generates a negative test), use `kind: 'link'` for Url fields, and `afterCreate: true` for optional properties that only appear in the block editor (e.g. Jumbotron image/headings). No new code is needed for text/textarea/richtext/image/link fields. Only add block types or variations the CMS really offers (see `docs/optimizely/component-variations.md`); report the rest as unsupported.
2. For any entry or area marked unverified (or any new block type), run the `playwright-dom-inspection` skill against the live CMS first, update the locators, record findings in `docs/optimizely/`, then set `verified: true`.
3. Show the planned test list and WAIT for confirmation before the first run: these tests create and publish real content.
4. Run: `npm run test:cms:components | test:cms:assets | test:cms:shared | test:cms:variations | test:cms:e2e | test:cms:validation | test:cms` (QA/sandbox only; viewport 1920x1080).
5. On failures use the `playwright-test-failure-analysis` skill. Report CMS-layer vs frontend-layer results separately. Ask before logging any ADO bug (`/log-bug`).

Non-negotiable:
- QA/sandbox only unless the user explicitly says prod.
- Credentials only through `OptimizelyLoginComponent` (`.env`); never print them.
- Content is always retained: cleanup is disabled in the framework and `CMS_CLEANUP` is ignored.
- Never invent field values, locators or results: unverified items are reported as unverified.
