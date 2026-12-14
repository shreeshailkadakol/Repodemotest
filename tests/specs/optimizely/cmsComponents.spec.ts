import { test } from '@playwright/test';
import { CmsAuthoringComponent } from '../../../components/optimizely/cmsAuthoringComponent';
import { CmsPageSpec } from '../../../components/optimizely/cmsPageComponent';
import { CMS_COMPONENT_VARIATIONS, buildComponentSpec, runToken } from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Content is retained unless CMS_CLEANUP=delete.
test.use({ viewport: { width: 1920, height: 1080 } });

test.describe('Optimizely CMS components and variations @CmsComponents', () => {
  let cms: CmsAuthoringComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsAuthoringComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  // Data-driven: one test per catalogue entry (text-based Editorial, Teaser with image, Jumbotron, ...).
  for (const variation of CMS_COMPONENT_VARIATIONS) {
    test(`TC-CC-${variation.id}: author ${variation.type} block, validate CMS + frontend @Functional ${(variation.tags ?? []).join(' ')}`, async ({}, testInfo) => {
      test.setTimeout(300000);
      const token = runToken();
      const pageName = CmsAuthoringComponent.uniqueName();
      const spec: CmsPageSpec = {
        pageType: 'Standard Page',
        name: pageName,
        fields: [{ label: 'Main body', kind: 'richtext', value: `QA page body ${token}` }],
        components: [buildComponentSpec(variation, `${pageName}-${variation.id}`, token)],
      };
      await attachSpec(testInfo, 'authoring-spec', spec);

      await test.step('Author page and block in the CMS', () => cms!.authorPage(spec));
      await test.step('Publish and validate CMS state', async () => {
        await cms!.publish();
        await cms!.verifyPublishedInCms();
      });
      await test.step('Validate published frontend', () => cms!.verifyPublishedOnFrontend(spec));
    });
  }

  test('TC-CC-all: one page combining every verified variation @Functional', async ({}, testInfo) => {
    test.setTimeout(480000);
    const token = runToken();
    const pageName = CmsAuthoringComponent.uniqueName();
    const spec: CmsPageSpec = {
      pageType: 'Standard Page',
      name: pageName,
      fields: [{ label: 'Main body', kind: 'richtext', value: `QA page body ${token}` }],
      components: CMS_COMPONENT_VARIATIONS.filter((v) => v.verified).map((v) =>
        buildComponentSpec(v, `${pageName}-${v.id}`, token)
      ),
    };
    await attachSpec(testInfo, 'authoring-spec', spec);
    await cms!.authorPublishAndValidate(spec);
  });
});

// ---------- Required-field validation (data-driven from `required: true` in the catalogue) ----------
test.describe('Optimizely CMS required-field validation @CmsValidation', () => {
  let cms: CmsAuthoringComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsAuthoringComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  test('TC-CV-page-name: empty page name is rejected @Negative', async () => {
    await cms!.verifyPageNameRequired('Standard Page');
  });

  for (const variation of CMS_COMPONENT_VARIATIONS) {
    for (const required of variation.fields.filter((f) => f.required)) {
      test(`TC-CV-${variation.id}-${required.label.toLowerCase().replace(/\W+/g, '-')}: ${variation.type} cannot be created without "${required.label}" @Negative`, async ({}, testInfo) => {
        test.setTimeout(300000);
        const token = runToken();
        const pageName = CmsAuthoringComponent.uniqueName();
        const component = buildComponentSpec(variation, `${pageName}-${variation.id}`, token);
        const missing = component.fields.find((f) => f.label === required.label)!;
        await attachSpec(testInfo, 'validation-spec', { pageName, component, omitted: required.label });

        await cms!.createPage(pageName, 'Standard Page');
        await cms!.verifyRequiredFieldBlocksCreate(component, missing);
      });
    }
  }
});
