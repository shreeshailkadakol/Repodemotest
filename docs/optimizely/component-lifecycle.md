# Component lifecycle: factory, Figma content, validation, modification

Run: `npm run test:cms:lifecycle` (spec `cmsComponentLifecycle.spec.ts`, one data-driven test per component: Editorial, Teaser, Jumbotron/Hero Banner, Button).

Flow per component: author from factory data -> place on a page and publish -> validate in the CMS (saved properties) -> validate on the published page (text, link target reachable, image served) -> modify the existing shared block and publish -> re-validate the new values and assert the old ones are gone.

| Piece | File |
|---|---|
| Test Data Factory (`valid`, `required`, `updated`) | `data/factory/componentFactory.ts` (builds on `data/cmsComponentVariations.ts`, `data/cmsBlockTypes.ts`) |
| Figma content provider | `helpers/figma/figmaContentProvider.ts` (uses `helpers/utils/figmaAPI.ts`) |
| Design content snapshot / mapping | `data/figma/design-content.snapshot.json`, `data/figma/figma-mapping.json` |
| Frontend validator | `helpers/validators/cmsComponentValidator.ts` |
| CMS read-back and modify | `CmsSharedBlockComponent.verifyBlockFields`, `modifySharedBlock` |

## Figma
Tests read the committed snapshot, so runs never depend on Figma. The shipped snapshot is a labelled PLACEHOLDER. To use real design text: set `FIGMA_TOKEN` and `FIGMA_FILE_ID` in `.env`, fill `nodeId` and the TEXT layer names in `figma-mapping.json`, then run `npm run figma:sync`. The sync path is implemented but has not been run against a real Figma file.

## Limits
- Modification covers shared blocks (text and rich-text fields). Image and link replacement are covered by the asset tests; inline blocks and style (font/colour) checks against Figma are not implemented.
- Signout Button is not in this suite: it has no view template, so it renders nothing to validate on the frontend.
