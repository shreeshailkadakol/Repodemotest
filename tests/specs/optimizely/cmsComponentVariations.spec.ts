import { test, expect } from '@playwright/test';
import { CmsSharedBlockComponent } from '../../../components/optimizely/cmsSharedBlockComponent';
import {
  CMS_COMPONENT_VARIATIONS,
  DISPLAY_VARIATIONS,
  REQUESTED_VARIATIONS,
  buildComponentSpec,
  runToken,
} from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Pages and blocks are always retained (cleanup is disabled).
test.use({ viewport: { width: 1920, height: 1080 } });

const TEASER = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'teaser-text')!;

test.describe('Optimizely CMS component variations @CmsVariations', () => {
  let cms: CmsSharedBlockComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsSharedBlockComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  /** Waits until the published block wrapper carries the class (the site may cache output briefly after publish). */
  async function expectWrapperClass(page: import('@playwright/test').Page, url: string, cssClass: string, absent: string[] = []) {
    await cms!.navigateTo(url);
    const wrapper = page.locator(TEASER.frontendSelector!).first();
    await expect
      .poll(
        async () => {
          await page.reload({ waitUntil: 'domcontentloaded' });
          return (await wrapper.getAttribute('class').catch(() => '')) ?? '';
        },
        { timeout: 60000, message: `block wrapper at ${url} should carry class "${cssClass}"` }
      )
      .toContain(cssClass);
    const classes = (await wrapper.getAttribute('class')) ?? '';
    for (const other of absent) expect(classes.split(/\s+/), `wrapper must not carry "${other}"`).not.toContain(other);
  }

  test('TC-VA01: one block instance can be switched between every display option @Functional', async ({ page }, testInfo) => {
    test.setTimeout(900000);
    const token = runToken();
    const base = CmsSharedBlockComponent.uniqueName();
    const blockName = `${base}-card`;
    const pageName = `${base}-page`;
    const block = buildComponentSpec(TEASER, blockName, token);
    await attachSpec(testInfo, 'variation-spec', { blockName, pageName, options: DISPLAY_VARIATIONS });

    await test.step('Create the shared card block and a page that uses it', async () => {
      await cms!.createSharedBlock(block);
      await cms!.openEditView({ reset: true });
      await cms!.createPage(pageName, 'Standard Page');
      await cms!.addSharedBlockToPage(block.target, blockName);
    });

    for (const variation of DISPLAY_VARIATIONS) {
      await test.step(`Switch to "${variation.option}", publish and validate rendering`, async () => {
        await cms!.setDisplayOption(blockName, variation.option);
        expect(await cms!.getDisplayOption(blockName)).toBe(variation.option);
        await cms!.publish();
        await cms!.verifyPublishedInCms();
        const others = DISPLAY_VARIATIONS.filter((v) => v.option !== variation.option).map((v) => v.cssClass);
        await expectWrapperClass(page, CmsSharedBlockComponent.publishedUrl(pageName), variation.cssClass, others);
        const wrapper = page.locator(TEASER.frontendSelector!).first();
        const heading = block.fields.find((f) => f.propertyName === 'heading')!.value;
        await expect(wrapper, 'content is unchanged by the display option').toContainText(heading);
        await cms!.openEditView();
      });
    }
  });

  test('TC-VA02: display option is per page; the shared block and other pages are unaffected @Functional', async ({ page }, testInfo) => {
    test.setTimeout(900000);
    const token = runToken();
    const base = CmsSharedBlockComponent.uniqueName();
    const blockName = `${base}-card`;
    const [fullPage, narrowPage] = [`${base}-full`, `${base}-narrow`];
    const block = buildComponentSpec(TEASER, blockName, token);
    await attachSpec(testInfo, 'variation-spec', { blockName, fullPage, narrowPage });

    await cms!.createSharedBlock(block);
    for (const [name, option] of [[fullPage, 'Full'], [narrowPage, 'Narrow']] as const) {
      await test.step(`Page "${name}" uses the shared block displayed as ${option}`, async () => {
        await cms!.openEditView({ reset: true });
        await cms!.createPage(name, 'Standard Page');
        await cms!.addSharedBlockToPage(block.target, blockName);
        await cms!.setDisplayOption(blockName, option);
        await cms!.publish();
        await cms!.verifyPublishedInCms();
      });
    }
    await test.step('Each page renders its own display option', async () => {
      await expectWrapperClass(page, CmsSharedBlockComponent.publishedUrl(fullPage), 'full', ['narrow']);
      await expectWrapperClass(page, CmsSharedBlockComponent.publishedUrl(narrowPage), 'narrow', ['full']);
    });
    await test.step('Both pages still show the same shared content', () =>
      cms!.verifySharedContentOnPages([fullPage, narrowPage], block.fields.find((f) => f.propertyName === 'heading')!.value));
  });

  // Requested variations: supported ones resolve to a verified catalogue entry; the rest are skipped with the reason,
  // so the report states exactly what the current CMS implementation does not offer.
  for (const requested of REQUESTED_VARIATIONS) {
    const title = `TC-VA-${requested.family}-${requested.name.replace(/\W+/g, '-')}: ${requested.family} "${requested.name}" @Variation`;
    if (!requested.catalogueId) {
      // Declared skipped (no login/beforeEach); the reason is recorded as an annotation in the report.
      test.skip(title, { annotation: { type: 'unsupported-variation', description: requested.note } }, async () => {});
      continue;
    }
    test(title, async () => {
      const entry = CMS_COMPONENT_VARIATIONS.find((v) => v.id === requested.catalogueId);
      expect(entry, `catalogue entry "${requested.catalogueId}"`).toBeTruthy();
      expect(entry!.verified, `"${requested.name}" must map to a live-verified block`).toBe(true);
      // Authoring and rendering of this block type are executed by TC-CC-<id> (cmsComponents.spec.ts) and the E2E.
    });
  }
});
