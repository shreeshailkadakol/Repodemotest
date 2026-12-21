import { test } from '@playwright/test';
import { CmsSharedBlockComponent } from '../../../components/optimizely/cmsSharedBlockComponent';
import { CmsPageSpec } from '../../../components/optimizely/cmsAuthoringComponent';
import { CMS_COMPONENT_VARIATIONS, buildComponentSpec, runToken } from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Pages and blocks are retained.
test.use({ viewport: { width: 1920, height: 1080 } });

test.describe('Optimizely CMS shared components @CmsShared', () => {
  let cms: CmsSharedBlockComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsSharedBlockComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  test('TC-CS01: one shared Editorial block reused on two pages; editing it updates both @Functional', async ({}, testInfo) => {
    test.setTimeout(600000);
    const editorial = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'editorial')!;
    const token = runToken();
    const base = CmsSharedBlockComponent.uniqueName();
    const blockName = `${base}-shared`;
    const block = buildComponentSpec(editorial, blockName, token);
    const originalText = block.fields[0].value;
    const updatedField = { ...block.fields[0], value: `QA shared UPDATED ${token}` };
    const pageNames = [`${base}-pageA`, `${base}-pageB`];
    await attachSpec(testInfo, 'shared-block', { block, pageNames, updatedField });

    await test.step('Create the shared block once', () => cms!.createSharedBlock(block));

    for (const name of pageNames) {
      await test.step(`Create ${name} and reuse the shared block`, async () => {
        await cms!.openEditView({ reset: true });
        const spec: CmsPageSpec = {
          pageType: 'Standard Page',
          name,
          fields: [{ label: 'Main body', kind: 'richtext', value: `QA body ${name}` }],
          components: [],
        };
        await cms!.createPage(spec.name, spec.pageType);
        await cms!.populatePage(spec);
        await cms!.addSharedBlockToPage(block.target, blockName);
        await cms!.publish();
        await cms!.verifyPublishedInCms();
      });
    }

    await test.step('Shared content is identical on both published pages', () =>
      cms!.verifySharedContentOnPages(pageNames, originalText));

    await test.step('Edit the shared block once and publish', async () => {
      await cms!.openEditView();
      await cms!.updateSharedBlock(blockName, updatedField);
    });

    await test.step('Update is reflected on every page using the block', () =>
      cms!.verifySharedContentOnPages(pageNames, updatedField.value, originalText));
  });

  test('TC-CS02: shared block can be created and removed (Trash) @Functional', async () => {
    test.setTimeout(240000);
    const editorial = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'editorial')!;
    const block = buildComponentSpec(editorial, `${CmsSharedBlockComponent.uniqueName()}-shared`, runToken());
    await cms!.createSharedBlock(block);
    await cms!.deleteAssetItem(block.name);
    cms!.createdAssetItems.splice(cms!.createdAssetItems.indexOf(block.name), 1); // already gone: skip cleanup
  });
});
