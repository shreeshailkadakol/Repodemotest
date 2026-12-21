import { Page, Browser, BrowserContext, TestInfo } from '@playwright/test';
import { OptimizelyLoginComponent } from '../../components/optimizely/optimizelyLoginComponent';
import { CmsPageComponent } from '../../components/optimizely/cmsPageComponent';
import { CleanupRegistry } from './cleanupRegistry';

/** Logs in via OptimizelyLoginComponent (credentials from .env), opens the dashboard and the Edit view. */
export async function openCmsEditView<T extends CmsPageComponent>(
  Ctor: new (page: Page, browser: Browser, context: BrowserContext) => T,
  page: Page,
  browser: Browser,
  context: BrowserContext
): Promise<T> {
  const login = new OptimizelyLoginComponent(page, browser, context);
  await login.navigateToComponent();
  const { username, password } = OptimizelyLoginComponent.credentials;
  await login.login(username, password);
  await login.verifyLoggedIn();

  const cms = new Ctor(page, browser, context);
  await cms.navigateToComponent();
  await cms.openEditView();
  return cms;
}

/** Attaches the authoring data to the report (Playwright HTML / Allure) so a failure shows exactly what was entered. */
export async function attachSpec(testInfo: TestInfo, name: string, spec: unknown): Promise<void> {
  await testInfo.attach(name, { body: JSON.stringify(spec, null, 2), contentType: 'application/json' });
}

/**
 * afterEach helper: logs retained/deleted pages (deletion is disabled; everything is retained) and attaches a
 * screenshot on failure. Never throws, so it cannot mask the test's own failure.
 */
export async function finishCmsTest(
  cms: CmsPageComponent | undefined,
  page: Page,
  testInfo: TestInfo
): Promise<void> {
  if (testInfo.status !== testInfo.expectedStatus) {
    await testInfo
      .attach('failure-screenshot', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
      .catch(() => undefined);
  }
  if (!cms) return;
  const { deleted, retained } = await CleanupRegistry.drain(cms);
  if (deleted.length) console.log(`CMS cleanup: removed -> ${deleted.join(', ')}`);
  if (retained.length) console.log(`CMS item(s) RETAINED -> ${retained.join(', ')}`);
}
