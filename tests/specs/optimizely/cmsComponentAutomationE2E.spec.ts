import { test, expect } from '@playwright/test';
import * as path from 'path';
import { CmsAssetComponent } from '../../../components/optimizely/cmsAssetComponent';
import { CmsSharedBlockComponent } from '../../../components/optimizely/cmsSharedBlockComponent';
import { CmsPageSpec } from '../../../components/optimizely/cmsPageComponent';
import {
  BANNER_VARIATIONS,
  CMS_COMPONENT_VARIATIONS,
  buildComponentSpec,
  runToken,
} from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Content is retained unless CMS_CLEANUP=delete.
test.use({ viewport: { width: 1920, height: 1080 } });

const FIXTURE = path.resolve(__dirname, '../../../data/assets/qa-auto-asset.png');

/** The CMS has no "Promotional Banner" block; Teaser (Heading, Text, Image) is the closest real block. */
const BANNER = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'teaser-text')!;

test.describe('Optimizely CMS component automation E2E @CmsE2E', () => {
  let cms: CmsSharedBlockComponent | undefined;
  // Asset helpers live on CmsAssetComponent; both share the same browser page.
  let assets: CmsAssetComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsSharedBlockComponent, page, browser, context);
    assets = new CmsAssetComponent(page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  test('TC_CMS_ComponentAutomation_E2E: page, asset, shared banner on two pages, update, variations @Functional @CmsE2E', async ({ page }, testInfo) => {
    test.setTimeout(900000);
    const token = runToken();
    // "QA-Auto" prefix is required for safe cleanup; the page name is otherwise "Component Automation Demo".
    const demoName = `QA-Auto Component Automation Demo ${token}`;
    const otherName = `QA-Auto Component Automation Other ${token}`;
    const pageNames = [demoName, otherName];
    const asset = CmsAssetComponent.prepareAsset(FIXTURE);
    const blockName = `${CmsSharedBlockComponent.uniqueName()}-banner`;
    const block = buildComponentSpec(BANNER, blockName, token, {
      fields: BANNER.fields.map((f) =>
        f.kind === 'image'
          ? { ...f, value: asset.fileName }
          : { ...f, value: f.value.replace(/\{token\}/g, token) }
      ),
    });
    const heading = block.fields.find((f) => f.propertyName === 'heading')!;
    const text = block.fields.find((f) => f.propertyName === 'text')!;
    const updatedHeading = { ...heading, value: `${heading.value} Digital Experience` };
    await attachSpec(testInfo, 'e2e-spec', { demoName, otherName, block, asset: asset.fileName });

    const verifyBannerOnPages = async (expectedHeading: string, staleHeading?: string) => {
      for (const name of pageNames) {
        await cms!.navigateTo(CmsSharedBlockComponent.publishedUrl(name));
        const banner = page.locator(BANNER.frontendSelector!);
        await expect
          .poll(async () => { await page.reload({ waitUntil: 'domcontentloaded' }); return ((await banner.locator('h2').textContent().catch(() => '')) ?? '').trim(); },
            { timeout: 60000, message: `"${name}" should show heading "${expectedHeading}"` })
          .toBe(expectedHeading);
        if (staleHeading) await expect(banner).not.toContainText(staleHeading);
        await expect(banner.locator('p')).toContainText(text.value);
        await expect(banner.locator('img').first(), 'banner image renders').toBeVisible();
        expect(await banner.locator('img').first().evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      }
    };

    await test.step('Upload banner asset and validate it in the CMS', async () => {
      await assets!.uploadAsset(asset);
      await assets!.verifyAssetProperties(asset);
    });

    await test.step('Create shared banner block (Teaser) with the uploaded image and publish', async () => {
      await cms!.openEditView();
      await cms!.createSharedBlock(block);
    });

    for (const name of pageNames) {
      await test.step(`Create "${name}", add the shared banner, publish`, async () => {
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
        await cms!.verifyPublishedOnFrontend(spec);
      });
    }

    await test.step('Banner (heading, text, image) renders on both published pages', () =>
      verifyBannerOnPages(heading.value));

    await test.step('Update the shared banner heading once and publish', async () => {
      await cms!.openEditView();
      await cms!.updateSharedBlock(blockName, updatedHeading);
    });

    await test.step('Updated heading appears on both pages', () =>
      verifyBannerOnPages(updatedHeading.value));

    for (const v of BANNER_VARIATIONS) {
      await test.step(`Variation "${v.label}": ${v.supported ? 'configure and validate' : 'UNSUPPORTED - ' + v.reason}`, async () => {
        if (!v.supported) {
          testInfo.annotations.push({ type: 'unsupported-variation', description: `${v.label}: ${v.reason}` });
          return;
        }
        throw new Error(`Variation "${v.label}" is marked supported but no automation is implemented.`);
      });
    }
  });
});
