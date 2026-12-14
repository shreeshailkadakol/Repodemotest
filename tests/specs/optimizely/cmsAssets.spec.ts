import { test } from '@playwright/test';
import * as path from 'path';
import { CmsAssetComponent } from '../../../components/optimizely/cmsAssetComponent';
import { CmsPageSpec } from '../../../components/optimizely/cmsPageComponent';
import { CMS_COMPONENT_VARIATIONS, buildComponentSpec, runToken } from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Uploads REAL media to the CMS: QA/sandbox only. Uploaded assets are retained (named QA-Auto-<ts>.<ext>).
test.use({ viewport: { width: 1920, height: 1080 } });

const FIXTURE = path.resolve(__dirname, '../../../data/assets/qa-auto-asset.png');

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
    const spec: CmsPageSpec = {
      pageType: 'Standard Page',
      name: pageName,
      fields: [{ label: 'Main body', kind: 'richtext', value: `QA asset page ${token}` }],
      components: [component],
    };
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
});
