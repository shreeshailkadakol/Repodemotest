# Optimizely CMS: asset authoring

Automation for the media library (Assets pane > **Media** tab). Page object: `CmsAssetComponent`
(`components/optimizely/cmsAssetComponent.ts`, extends `CmsAuthoringComponent`). Specs: `tests/specs/optimizely/cmsAssets.spec.ts` (`@CmsAssets`).
Run: `npm run test:cms:assets`. QA/sandbox only; credentials come from `.env` through `OptimizelyLoginComponent`.

## Capabilities

| Workflow | Method | Test |
|---|---|---|
| Upload an image / document / media file | `prepareAsset(path)`, `uploadAsset(asset, folder?)` | TC-CA01, CA02 |
| Validate properties after upload | `verifyAssetListed`, `verifyAssetProperties` | TC-CA01, CA03 |
| Create a folder | `createFolder(name, parent?)`, `verifyFolderExists` | TC-CA03 |
| Upload into a folder | `uploadAsset(asset, folder)`, `verifyAssetInFolder` | TC-CA03 |
| Select an existing asset | image picker (`pickImage`, used by `setField` kind `image`) | TC-CA01, CA04 |
| Associate with a block | image property of a block (`verifyAssetReferencedInBlock`) | TC-CA01 |
| Associate with a page | `assignAssetToPage`, `verifyAssetAssigned` (Standard Page "Teaser image") | TC-CA05 |
| Replace an asset | upload new, `replaceImage` (clear + select), publish, `removeAsset(old)` | TC-CA04 |
| Remove an asset / folder | `removeAsset`, `deleteFolder` (Trash) | TC-CA02, CA03 |
| Frontend validation | `verifyAssetOnPublishedPage` (renders, file served with the uploaded size and MIME type) | TC-CA01, CA04 |

## Verified behaviour (live CMS)

- Upload: Media tab > select a folder > toolbar button **Upload files** creates a file input (no chooser event is raised), set the files on it; an "Upload Files" dialog lists the file with status "Uploaded" and must be closed.
- Rows in the Assets pane search results are `div.dgrid-row` with a `.dojoxEllipsis[title^="<name>"]`; the pane also holds hidden rows on the other tab, so always filter with `:visible`. Items open on **double-click** (a single click only selects).
- A media item's editor has no preview: it shows Content / Settings tabs with Category and Copyright.
- Folder menu items: New Folder (inline-editable tree node, type the name and press Enter), Upload Files, Cut, Copy, Paste, Edit Approval Sequence, Move to Trash. An active search replaces the folder tree; clear it first (`showFolderTree`).
- An image property that is set shows a thumbnail card titled with the file name; its second link is the "x" that clears it.
- Replacement: there is **no in-place "replace file"** action for media, so replace is upload + re-point + remove.

## Cleanup and safety

Assets and folders are always retained: cleanup is disabled in the framework and `CMS_CLEANUP` is ignored.

## Rendering note

Block markup differs per type: a Teaser renders an `<img>`; a Jumbotron renders the image as `style="background-image:url('/globalassets/<lower-cased file name>')"`. Compare file names case-insensitively.
