import { test, expect } from '@playwright/test';
import * as path from 'path';
import { CmsAssetComponent } from '../../../components/optimizely/cmsAssetComponent';
import { CmsSharedBlockComponent } from '../../../components/optimizely/cmsSharedBlockComponent';
import { CmsPageSpec } from '../../../components/optimizely/cmsAuthoringComponent';
import {
  CMS_COMPONENT_VARIATIONS,
  DISPLAY_VARIATIONS,
  REQUESTED_VARIATIONS,
  buildComponentSpec,
  runToken,
} from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Creates and publishes REAL content: QA/sandbox CMS only. Content is always retained (cleanup is disabled).
test.use({ viewport: { width: 1920, height: 1080 } });

const FIXTURE = path.resolve(__dirname, '../../../data/assets/qa-auto-asset.png');

/** The Banner component = Jumbotron ("Hero Banner"): image, heading, description, CTA button + link. */
const BANNER = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'jumbotron')!;

test.describe('Optimizely CMS component automation E2E @CmsE2E', () => {
  let cms: CmsSharedBlockComponent | undefined;
  let assets: CmsAssetComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsSharedBlockComponent, page, browser, context);
    assets = new CmsAssetComponent(page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo);
  });

  test('TC_CMS_ComponentAutomation_E2E: page, asset, shared Hero Banner on two pages, update, variations @Functional @CmsE2E', async ({ page }, testInfo) => {
    test.setTimeout(1200000);
    const token = runToken();
    // "QA-Auto" prefix is required for safe cleanup; the token keeps re-runs from colliding.
    const demoName = `QA-Auto Component Automation Demo ${token}`;
    const otherName = `QA-Auto Component Automation Other ${token}`;
    const pageNames = [demoName, otherName];
    const asset = CmsAssetComponent.prepareAsset(FIXTURE);
    const blockName = `${CmsSharedBlockComponent.uniqueName()}-hero`;
    const block = buildComponentSpec(BANNER, blockName, token, {
      fields: BANNER.fields.map((f) => (f.kind === 'image' ? { ...f, value: asset.fileName } : f)).map((f) => ({
        ...f,
        value: f.value.replace(/\{token\}/g, token),
      })),
    });
    const heading = block.fields.find((f) => f.propertyName === 'heading')!;
    const description = block.fields.find((f) => f.propertyName === 'subHeading')!;
    const buttonText = block.fields.find((f) => f.propertyName === 'buttonText')!;
    const buttonLink = block.fields.find((f) => f.kind === 'link')!;
    const updatedHeading = { ...heading, value: `${heading.value} Digital Experience` };
    const stem = asset.fileName.replace(/\.[a-z0-9]+$/i, '');
    await attachSpec(testInfo, 'e2e-spec', { demoName, otherName, block, asset: asset.fileName });

    const pageSpec = (name: string): CmsPageSpec => ({ pageType: 'Standard Page', name, fields: [], components: [] });

    /** Published page shows the Hero Banner: heading, description, CTA text + link and the uploaded image. */
    const verifyBanner = async (name: string, expectedHeading: string, staleHeading?: string) => {
      await cms!.navigateTo(CmsSharedBlockComponent.publishedUrl(name));
      const banner = page.locator(BANNER.frontendSelector!).first();
      await expect
        .poll(
          async () => {
            await page.reload({ waitUntil: 'domcontentloaded' });
            return (await banner.textContent().catch(() => '')) ?? '';
          },
          { timeout: 60000, message: `"${name}" should show heading "${expectedHeading}"` }
        )
        .toContain(expectedHeading);
      if (staleHeading) await expect(banner).not.toContainText(staleHeading);
      await expect(banner).toContainText(description.value);
      await expect(banner).toContainText(buttonText.value);
      await expect(banner.locator(`a[href*="${buttonLink.value}"]`).first(), 'CTA link target').toBeVisible();
      // Live markup: the Jumbotron renders its image as style="background-image:url('/globalassets/<lower-cased file>')".
      const html = await banner.evaluate((el) => el.outerHTML);
      const imageUrl = /background-image:\s*url\(['"]?([^'")]+)/i.exec(html)?.[1];
      expect(imageUrl?.toLowerCase(), 'uploaded image is referenced by the banner').toContain(stem.toLowerCase());
      const served = await page.request.get(new URL(imageUrl!, page.url()).toString());
      expect(served.status(), `GET ${imageUrl}`).toBe(200);
      expect(served.headers()['content-type'] ?? '').toContain(asset.mimeType);
      expect((await served.body()).length, 'served file size equals uploaded file size').toBe(asset.sizeBytes);
    };

    await test.step('Upload banner asset and validate it in the CMS', async () => {
      await assets!.uploadAsset(asset);
      await assets!.verifyAssetProperties(asset);
    });

    await test.step('Create shared Hero Banner (Jumbotron) with image, heading, description, CTA and publish', async () => {
      await cms!.openEditView({ reset: true });
      await cms!.createSharedBlock(block);
    });

    await test.step(`Create "${demoName}", add the shared banner, publish`, async () => {
      await cms!.openEditView({ reset: true });
      await cms!.createPage(demoName, 'Standard Page');
      await cms!.addSharedBlockToPage(block.target, blockName);
      await cms!.publish();
      await cms!.verifyPublishedInCms();
      await cms!.verifyPublishedOnFrontend(pageSpec(demoName));
      await cms!.openEditView(); // verifyPublishedOnFrontend leaves the CMS; the editor restores the demo page
    });

    // Display options are per instance (this page's usage only); they never alter the shared block.
    for (const variation of DISPLAY_VARIATIONS) {
      await test.step(`Display variation "${variation.option}" on the demo page`, async () => {
        await cms!.setDisplayOption(blockName, variation.option);
        await cms!.publish();
        await cms!.verifyPublishedInCms();
        await cms!.navigateTo(CmsSharedBlockComponent.publishedUrl(demoName));
        const wrapper = page.locator(BANNER.frontendSelector!).first();
        await expect
          .poll(
            async () => {
              await page.reload({ waitUntil: 'domcontentloaded' });
              return (await wrapper.getAttribute('class').catch(() => '')) ?? '';
            },
            { timeout: 60000, message: `banner wrapper should carry class "${variation.cssClass}"` }
          )
          .toContain(variation.cssClass);
        await cms!.openEditView(); // back to the editor context of the demo page
      });
    }

    await test.step(`Create "${otherName}" and reuse the same shared banner`, async () => {
      await cms!.openEditView({ reset: true });
      await cms!.createPage(otherName, 'Standard Page');
      await cms!.addSharedBlockToPage(block.target, blockName);
      await cms!.publish();
      await cms!.verifyPublishedInCms();
      await cms!.verifyPublishedOnFrontend(pageSpec(otherName));
    });

    await test.step('Banner renders correctly on both published pages', async () => {
      for (const name of pageNames) await verifyBanner(name, heading.value);
    });

    await test.step('Update the shared banner heading once and publish', async () => {
      await cms!.openEditView({ reset: true });
      await cms!.updateSharedBlock(blockName, updatedHeading);
    });

    await test.step('Updated heading appears on both pages', async () => {
      for (const name of pageNames) await verifyBanner(name, updatedHeading.value);
    });

    for (const requested of REQUESTED_VARIATIONS) {
      await test.step(`Requested variation "${requested.name}" (${requested.family}): ${requested.catalogueId ? 'covered by ' + requested.catalogueId : 'UNSUPPORTED'}`, async () => {
        testInfo.annotations.push({
          type: requested.catalogueId ? 'variation-mapped' : 'unsupported-variation',
          description: `${requested.family} / ${requested.name}: ${requested.note}`,
        });
      });
    }
  });
});
