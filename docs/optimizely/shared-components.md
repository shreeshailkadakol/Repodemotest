# Optimizely CMS: shared components

Automation for shared blocks (blocks stored once in the shared block library and reused on many pages).
Page object: `CmsSharedBlockComponent` (`components/optimizely/cmsSharedBlockComponent.ts`). Specs: `tests/specs/optimizely/cmsSharedComponents.spec.ts` (`@CmsShared`) and the E2E `cmsComponentAutomationE2E.spec.ts` (`@CmsE2E`).
Run: `npm run test:cms:shared`, `npm run test:cms:e2e`.

## Capabilities

| Workflow | Method |
|---|---|
| Create a shared block and publish it | `createSharedBlock(spec)` (toolbar Create (+) > Create Shared Block, handles the "Select Folder" dialog and blocks that need no Create click) |
| Set optional properties | `afterCreate: true` fields are set in the block editor by `configureOpenBlock` (the create form shows required properties only) |
| Open a block from the library | `openSharedBlock(name)` (Assets pane > Shared Blocks tab, double-click) |
| Add the same block to several pages | `addSharedBlockToPage(area, name)` (Select Content > Select Content, tree picker) |
| Update the block once | `updateSharedBlock(name, field)` |
| Re-point its image | `replaceBlockImage(name, oldFile, newFile)` |
| Verify every page shows the change | `verifySharedContentOnPages(pageNames, expected, stale?)` |

Tests: TC-CS01 (reuse on two pages, one edit updates both), TC-CS02 (create and remove), E2E (Hero Banner reused on two pages).

## Verified behaviour (live CMS)

- "Create Shared Block": name input, block type cards, required properties, **Create**. Blocks without required properties (Editorial) are created as soon as the card is clicked.
- Outside a block context the CMS first asks for a folder ("Select Folder"); the automation picks "For All Applications".
- The "Select Content" dialog is a tree (Root > For All Applications > blocks); there is no search box.
- The Assets pane docks over the toolbar at 1920px and hides **Publish**; close it (keyboard on the toggle) before publishing.
- Updating the block changes every page that references it; display options are per page (see `component-variations.md`).
- Published text may be upper-cased by CSS: compare with `textContent`, not `innerText`.

## Navigation gotchas

The CMS restores the last-used content. `openEditView({ reset: true })` leaves the SPA and returns to the Start page, so a new page is created under Start and not nested under the previous page. Use it before creating each page.
