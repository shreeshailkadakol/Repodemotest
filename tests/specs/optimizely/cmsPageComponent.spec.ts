import { test, expect } from '@playwright/test';
import { OptimizelyLoginComponent } from '../../../components/optimizely/optimizelyLoginComponent';
import { CmsPageComponent, CmsPageSpec } from '../../../components/optimizely/cmsPageComponent';

// Creates and publishes REAL content: run against a QA/sandbox CMS only.
test.use({ viewport: { width: 1920, height: 1080 } });

test.describe('Optimizely CMS page creation @CmsPage', () => {
  let cms: CmsPageComponent;

  test.beforeEach(async ({ page, browser, context }) => {
    const login = new OptimizelyLoginComponent(page, browser, context);
    await login.navigateToComponent();
    const { username, password } = OptimizelyLoginComponent.credentials;
    await login.login(username, password);
    await login.verifyLoggedIn();

    cms = new CmsPageComponent(page, browser, context);
    await cms.navigateToComponent();
    await cms.openEditView();
  });

  // Created pages are always RETAINED: nothing is moved to the Trash (cleanup is disabled).
  test.afterEach(async () => {
    if (!cms) return; // beforeEach failed (e.g. CMS unreachable); nothing was created
    const { deleted, leftovers } = await cms.cleanupCreatedPages();
    if (deleted.length) console.log(`CMS cleanup: moved to Trash -> ${deleted.join(', ')}`);
    if (leftovers.length) console.log(`CMS page(s) RETAINED in CMS -> ${leftovers.join(', ')}`);
  });

  test('TC-CP01: create Standard Page under Start, publish and validate @Functional', async () => {
    test.setTimeout(240000);
    const spec: CmsPageSpec = { pageType: 'Standard Page', name: CmsPageComponent.uniqueName() };
    console.log(`CMS page created by this run: ${spec.name}`);

    await cms.createPage(spec.name, spec.pageType);
    await cms.verifyPageOpenInEditor(spec.name);
    await cms.publish();
    await cms.verifyPublishedInCms();
    await cms.verifyPublishedOnFrontend(spec);
  });

  test('TC-CP02: page is created as a draft and is not live until published @Functional', async ({ page }) => {
    test.setTimeout(240000);
    const spec: CmsPageSpec = { pageType: 'Standard Page', name: CmsPageComponent.uniqueName() };
    console.log(`CMS page created by this run: ${spec.name}`);

    await cms.createPage(spec.name, spec.pageType);
    await cms.verifyPageOpenInEditor(spec.name);
    const status = (await page.request.get(CmsPageComponent.publishedUrl(spec.name))).status();
    expect(status, 'unpublished page must not be served').not.toBe(200);
  });
});
