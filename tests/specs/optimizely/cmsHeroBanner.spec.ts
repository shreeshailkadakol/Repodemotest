import { test } from '@playwright/test';
import { CmsHeroBannerComponent } from '../../../components/optimizely/cmsHeroBannerComponent';
import { HERO_BANNER_DATA, runToken } from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Pages and blocks are always retained (cleanup is disabled).
test.use({ viewport: { width: 1920, height: 1080 } });

test.describe('Optimizely CMS Hero Banner authoring @CmsHeroBanner', () => {
  let cms: CmsHeroBannerComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsHeroBannerComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  test('TC-HB01: create page, author Hero Banner, publish, validate, modify, republish, validate the update @Functional @Modify', async ({}, testInfo) => {
    test.setTimeout(600000);
    const token = runToken();
    const { page: spec, component } = CmsHeroBannerComponent.buildPageSpec(HERO_BANNER_DATA, token);
    const updated = CmsHeroBannerComponent.updatedData(HERO_BANNER_DATA, token);
    await attachSpec(testInfo, 'hero-banner-page-spec', spec);
    await attachSpec(testInfo, 'hero-banner-updated-content', updated);

    await test.step('Create the page and author the Hero Banner in its content area', () => cms!.authorHeroBannerPage(spec));
    await test.step('Banner properties are saved and listed on the page', () => cms!.verifyComponentInEditorPreview(component));
    await test.step('Publish the page (and its inline Hero Banner block)', async () => {
      await cms!.publish();
      await cms!.verifyPublishedInCms();
    });
    await test.step('Published page renders the Hero Banner; image loads; button navigates', () =>
      cms!.verifyHeroBannerOnFrontend(spec.name, HERO_BANNER_DATA));
    await test.step('Edit heading, description and CTA text; republish the block', () =>
      cms!.modifyHeroBannerOnPage(spec.name, component.name, updated));
    await test.step('Frontend shows the updated content', () => cms!.verifyHeroBannerOnFrontend(spec.name, updated));
  });

  test('TC-HB02: create and publish a standalone Hero Banner block, validate the saved fields @Functional @Block', async ({}, testInfo) => {
    test.setTimeout(420000);
    const component = CmsHeroBannerComponent.buildSpec(HERO_BANNER_DATA, runToken());
    await attachSpec(testInfo, 'hero-banner-block-spec', component);
    await test.step('Create the block, publish it and read the saved fields back', () => cms!.authorHeroBanner(component));
  });

  // The requested "Image Right" variation is not offered by this CMS: reported, never invented.
  test.skip(
    `TC-HB03: Hero Banner variation "${HERO_BANNER_DATA.requestedVariation.name}" @Variation`,
    { annotation: { type: 'unsupported-variation', description: HERO_BANNER_DATA.requestedVariation.reason } },
    async () => {}
  );
});
