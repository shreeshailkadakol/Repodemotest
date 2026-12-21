import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import { CmsAssetComponent } from '../../../components/optimizely/cmsAssetComponent';
import { CmsPageSpec } from '../../../components/optimizely/cmsAuthoringComponent';
import { CmsSharedBlockComponent } from '../../../components/optimizely/cmsSharedBlockComponent';
import { CMS_COMPONENT_VARIATIONS, buildComponentSpec, runToken } from '../../../data/cmsComponentVariations';
import { AssetFactory, PAGE_TYPES, PageFactory } from '../../../data/factory';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Uploads REAL media to the CMS: QA/sandbox only. Uploaded assets are retained (named QA-Auto-<ts>.<ext>).
test.use({ viewport: { width: 1920, height: 1080 } });

const FIXTURE = AssetFactory.fixturePath;

test.describe('Optimizely CMS asset authoring @CmsAssets', () => {
  let cms: CmsAssetComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsAssetComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  test('TC-CA01: upload an image asset, reference it from a Teaser, validate on the published page @Functional', async ({}, testInfo) => {
    test.setTimeout(360000);
    const asset = CmsAssetComponent.prepareAsset(FIXTURE);
    const teaser = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'teaser-text')!;
    const token = runToken();
    const pageName = CmsAssetComponent.uniqueName();
    const component = buildComponentSpec(teaser, `${pageName}-teaser`, token, {
      // Reference the uploaded asset instead of the stock logotype.png.
      fields: teaser.fields.map((f) => (f.kind === 'image' ? { ...f, value: asset.fileName } : { ...f, value: f.value.replace('{token}', token) })),
    });
    const spec = PageFactory.valid({ name: pageName, body: `QA asset page ${token}`, components: [component] });
    await attachSpec(testInfo, 'asset', { fileName: asset.fileName, sizeBytes: asset.sizeBytes, mimeType: asset.mimeType });
    await attachSpec(testInfo, 'authoring-spec', spec);

    await test.step('Upload asset to the CMS', () => cms!.uploadAsset(asset));
    await test.step('Validate asset properties in the CMS', () => cms!.verifyAssetProperties(asset));
    await test.step('Reference the asset from a block', async () => {
      await cms!.openEditView({ reset: true });
      await cms!.authorPage(spec);
      await cms!.verifyAssetReferencedInBlock(component, asset);
    });
    await test.step('Publish', async () => {
      await cms!.publish();
      await cms!.verifyPublishedInCms();
    });
    await test.step('Validate asset renders and is served correctly on the published page', async () => {
      await cms!.verifyPublishedOnFrontend(spec);
      const anchor = component.fields.find((f) => f.kind === 'text')!.value;
      await cms!.verifyAssetOnPublishedPage(CmsAssetComponent.publishedUrl(spec.name), anchor, asset);
    });
  });

  test('TC-CA02: uploaded asset can be removed (Trash) and disappears from the Assets pane @Functional', async () => {
    test.setTimeout(180000);
    const asset = CmsAssetComponent.prepareAsset(FIXTURE);
    await cms!.uploadAsset(asset);
    // Only this run's QA-Auto asset is touched (deleteAssetItem refuses any other name).
    await cms!.deleteAssetItem(asset.fileName);
    cms!.createdAssetItems.splice(cms!.createdAssetItems.indexOf(asset.fileName), 1); // already gone: skip cleanup
  });

  test('TC-CA03: create a folder, upload into it, validate, then remove asset and folder @Functional', async () => {
    test.setTimeout(300000);
    const folder = AssetFactory.folderName();
    const asset = CmsAssetComponent.prepareAsset(FIXTURE);
    await cms!.createFolder(folder);
    await cms!.uploadAsset(asset, folder);
    await cms!.verifyAssetInFolder(asset.fileName, folder);
    await cms!.verifyAssetProperties(asset);
    // Only this run's QA-Auto asset and folder are touched.
    await cms!.removeAsset(asset.fileName);
    await cms!.deleteFolder(folder);
    cms!.createdFolders.splice(cms!.createdFolders.indexOf(folder), 1); // already gone: skip cleanup
  });

  test('TC-CA04: replace an asset used by a shared block; old file is removed, pages show the new one @Functional', async ({ page, browser, context }, testInfo) => {
    test.setTimeout(600000);
    const shared = new CmsSharedBlockComponent(page, browser, context);
    const teaser = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'teaser-text')!;
    const token = runToken();
    const base = CmsAssetComponent.uniqueName();
    const oldAsset = CmsAssetComponent.prepareAsset(FIXTURE);
    const newAsset = CmsAssetComponent.prepareAsset(FIXTURE);
    const blockName = `${base}-card`;
    const pageName = `${base}-page`;
    const block = buildComponentSpec(teaser, blockName, token, {
      fields: teaser.fields.map((f) => ({ ...f, value: f.kind === 'image' ? oldAsset.fileName : f.value.replace(/\{token\}/g, token) })),
    });
    const anchor = block.fields.find((f) => f.propertyName === 'heading')!.value;
    await attachSpec(testInfo, 'replace', { old: oldAsset.fileName, replacement: newAsset.fileName, blockName, pageName });
    cms!.createdAssetItems.push(blockName);

    await test.step('Upload both files', async () => {
      await cms!.uploadAsset(oldAsset);
      await cms!.uploadAsset(newAsset);
    });
    await test.step('Shared block references the old file; page publishes it', async () => {
      await shared.createSharedBlock(block);
      await shared.openEditView({ reset: true });
      await shared.createPage(pageName, PAGE_TYPES.standard);
      cms!.createdPages.push(pageName);
      await shared.addSharedBlockToPage(block.target, blockName);
      await shared.publish();
      await shared.verifyPublishedInCms();
      await cms!.verifyAssetOnPublishedPage(CmsAssetComponent.publishedUrl(pageName), anchor, oldAsset);
    });
    await test.step('Replace the image on the block and publish', () =>
      shared.replaceBlockImage(blockName, oldAsset.fileName, newAsset.fileName));
    await test.step('Page now serves the new file and no longer references the old one', async () => {
      await cms!.verifyAssetOnPublishedPage(CmsAssetComponent.publishedUrl(pageName), anchor, newAsset);
      // Full file name (with extension): the stem alone can collide with a page name created in the same millisecond.
      const html = await page.locator('body').innerHTML();
      expect(html, 'old file must not be referenced any more').not.toContain(oldAsset.fileName);
    });
    await test.step('Remove the old file from the library', () => cms!.removeAsset(oldAsset.fileName));
  });

  test('TC-CA05: associate a library asset with a page property and read it back @Functional', async () => {
    test.setTimeout(360000);
    const asset = CmsAssetComponent.prepareAsset(FIXTURE);
    const pageName = CmsAssetComponent.uniqueName();
    await cms!.uploadAsset(asset);
    await cms!.openEditView({ reset: true });
    await cms!.createPage(pageName, PAGE_TYPES.standard);
    // Live: Standard Page "Teaser image" (input name pageImage). The template does not render it on the frontend.
    await cms!.assignAssetToPage({ label: 'Teaser image', propertyName: 'pageImage', kind: 'image', value: asset.fileName });
    await cms!.verifyAssetAssigned(asset.fileName);
    await cms!.publish();
    await cms!.verifyPublishedInCms();
    await cms!.verifyPublishedOnFrontend(PageFactory.valid({ name: pageName, body: '' }));
  });

  // Data-driven from AssetFactory.UPLOAD_CASES: outcomes observed on the live CMS, nothing assumed.
  for (const c of AssetFactory.UPLOAD_CASES) {
    test(`TC-CA-UP-${c.id}: upload of ${c.title} is ${c.expected === 'Uploaded' ? 'accepted' : 'rejected'} by the CMS @${c.expected === 'Failed' ? 'Negative' : 'Functional'}`, async ({}, testInfo) => {
      test.setTimeout(240000);
      const asset = AssetFactory.buildUploadFile(c);
      await attachSpec(testInfo, 'upload-case', { id: c.id, fileName: asset.fileName, sizeBytes: asset.sizeBytes, expected: c.expected });
      try {
        if (c.expected === 'Uploaded') {
          await cms!.uploadAsset(asset); // asserts "Uploaded" and that the asset is listed; cleanup via createdAssetItems
        } else {
          expect(await cms!.attemptUpload(asset)).toContain('Failed');
          await cms!.verifyAssetNotListed(asset.fileName);
        }
      } finally {
        fs.rmSync(asset.filePath, { force: true });
      }
    });
  }
});
