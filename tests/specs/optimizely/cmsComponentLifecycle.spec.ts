import { test, expect } from '@playwright/test';
import { CmsSharedBlockComponent } from '../../../components/optimizely/cmsSharedBlockComponent';
import { COMPONENT_KINDS, ComponentFactory } from '../../../data/factory/componentFactory';
import { runToken } from '../../../data/cmsComponentVariations';
import { CmsComponentValidator } from '../../../helpers/validators/cmsComponentValidator';
import { FigmaContentProvider } from '../../../helpers/figma/figmaContentProvider';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Content is always retained (cleanup is disabled).
test.use({ viewport: { width: 1920, height: 1080 } });

test.describe('Optimizely CMS component lifecycle: author, validate, modify, re-validate @CmsLifecycle', () => {
  let cms: CmsSharedBlockComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsSharedBlockComponent, page, browser, context);
  });
  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  for (const kind of COMPONENT_KINDS) {
    test(`TC-LC-${kind}: author, validate, modify and re-validate @Functional`, async ({ page }, testInfo) => {
      test.setTimeout(900000);
      const token = runToken();
      const base = CmsSharedBlockComponent.uniqueName();
      const blockName = `${base}-${kind}`;
      const pageName = `${base}-page`;
      const spec = ComponentFactory.valid(kind, { name: blockName, token });
      const update = ComponentFactory.updated(spec, token);
      const url = CmsSharedBlockComponent.publishedUrl(pageName);
      const validator = new CmsComponentValidator(page);
      testInfo.annotations.push({ type: 'design-content-source', description: FigmaContentProvider.loadSnapshot().source });
      await attachSpec(testInfo, 'lifecycle', { spec, changes: update.changes });

      await test.step('Author: create the shared block from factory data', () => cms!.createSharedBlock(spec));
      await test.step('Author: place it on a new page and publish', async () => {
        await cms!.openEditView({ reset: true });
        await cms!.createPage(pageName, 'Standard Page');
        await cms!.addSharedBlockToPage(spec.target, blockName);
        await cms!.publish();
        await cms!.verifyPublishedInCms();
      });
      await test.step('Validate in the CMS: saved block properties match the authored values', () =>
        cms!.verifyBlockFields(blockName, spec.fields.filter((f) => f.kind !== 'image')));
      await test.step('Validate on the published page: content, links, image', () => validator.verifyRendered(url, spec));

      await test.step('Modify the existing component and publish', async () => {
        await cms!.openEditView();
        await cms!.modifySharedBlock(blockName, update.fields);
      });
      await test.step('Re-validate: updated content is live and the old content is gone', async () => {
        await validator.verifyRendered(url, update.spec);
        await validator.verifyAbsent(url, update.changes.map((c) => c.from));
      });
    });
  }
});
