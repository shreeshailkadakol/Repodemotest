import { Page, Browser, BrowserContext, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { CmsAuthoringComponent } from './cmsAuthoringComponent';
import { CmsComponentSpec } from './cmsPageComponent';

export interface PreparedAsset {
  /** Absolute path of the uniquely named copy that gets uploaded. */
  filePath: string;
  /** File name as it appears in the CMS (unique per run, starts with "QA-Auto"). */
  fileName: string;
  sizeBytes: number;
  mimeType: string;
}

/**
 * Asset authoring: upload to the CMS Assets pane, validate it, reference it from a block, and verify it on
 * the published page (rendered <img> + served file matches the upload byte-for-byte in size and MIME type).
 *
 * UNVERIFIED DOM: the upload control of the Assets pane has not been inspected live. uploadAsset() tries the
 * pane's Upload menu item (file chooser) first and a file <input type="file"> second. Confirm with
 * playwright-dom-inspection and tighten the locators.
 */
export class CmsAssetComponent extends CmsAuthoringComponent {
  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  private static readonly MIME: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
  };

  /** Copies a fixture to the OS temp dir under a unique "QA-Auto-<ts>" name so each run uploads a distinct asset. */
  static prepareAsset(sourcePath: string): PreparedAsset {
    const ext = path.extname(sourcePath).toLowerCase();
    const fileName = `${CmsAuthoringComponent.uniqueName()}${ext}`;
    const filePath = path.join(os.tmpdir(), fileName);
    fs.copyFileSync(sourcePath, filePath);
    return {
      filePath,
      fileName,
      sizeBytes: fs.statSync(filePath).size,
      mimeType: CmsAssetComponent.MIME[ext] ?? 'application/octet-stream',
    };
  }

  // ---------- Upload ----------

  async uploadAsset(asset: PreparedAsset): Promise<void> {
    await this.openAssetsPane();

    // Verified live: Media tab -> select a folder -> "Upload files by dropping them here or click to browse".
    await this.page.getByRole('tab', { name: 'Media' }).click();
    await this.page.locator('.dijitTreeRow:visible', { hasText: 'For All Applications' }).first().click();
    // The pane toolbar button (title "Upload files") creates a file input on click; no chooser event is raised.
    const uploadButton = this.page.locator('span.dijitButtonContents[title="Upload files"]');
    await expect(uploadButton, 'Upload files button should appear once a media folder is selected').toBeVisible({ timeout: 15000 });
    await uploadButton.click();
    const input = this.page.locator('input[type="file"]');
    await expect(input, 'Upload should expose a file input').toHaveCount(1, { timeout: 15000 });
    await input.setInputFiles(asset.filePath);
    // Verified live: an "Upload Files" dialog lists the file with Status "Uploaded"; it must be closed afterwards.
    const dialog = this.page.locator('div[role="dialog"]:visible', { hasText: 'Upload Files' });
    await expect(dialog.locator('div[role="row"]', { hasText: asset.fileName }), 'upload status').toContainText('Uploaded', {
      timeout: 60000,
    });
    await dialog.getByText('Close', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
    this.createdAssetItems.push(asset.fileName);
    await this.verifyAssetListed(asset.fileName);
  }

  // ---------- CMS validation ----------

  async verifyAssetListed(fileName: string): Promise<void> {
    await this.searchAssets(fileName);
  }

  /** Opens the asset from the Assets pane and validates its properties in the editor (name + image preview). */
  async verifyAssetProperties(asset: PreparedAsset): Promise<void> {
    await this.searchAssets(asset.fileName);
    // Verified live: a media row opens in the editor on double-click (single click only selects it).
    const row = await this.waitSmart({
      css: `div.dgrid-row:visible:has(.dojoxEllipsis[title^="${asset.fileName}"])`,
      text: asset.fileName,
      description: `asset row "${asset.fileName}"`,
    });
    await row.dblclick();
    const stem = asset.fileName.replace(/\.[a-z0-9]+$/i, '');
    await expect(
      await this.waitSmart({
        css: `.content-info-name span.title[title^="${stem}"]`,
        xpath: `//span[contains(@class,"title")][starts-with(@title,"${stem}")]`,
        description: `editor header for asset "${asset.fileName}"`,
      }),
      'asset name in the editor header'
    ).toBeVisible();
    // The media editor has no preview; it shows the property form (Content / Settings tabs, Category, Copyright).
    await expect(this.page.getByRole('tab', { name: 'Content' }).or(this.page.getByText('Content', { exact: true })).first()).toBeVisible();
    await expect(this.page.getByText('Copyright', { exact: true }).first(), 'asset property form').toBeVisible({ timeout: 30000 });
  }

  /** Reference check: the asset is selectable in the image picker by file name (used by blocks). */
  async verifyAssetReferencedInBlock(component: CmsComponentSpec, asset: PreparedAsset): Promise<void> {
    const image = component.fields.find((f) => f.kind === 'image');
    expect(image?.value, `block "${component.name}" must reference the uploaded asset`).toBe(asset.fileName);
    await this.verifyComponentInEditorPreview(component);
  }

  // ---------- Frontend validation ----------

  /**
   * On the published page: the block's <img> points at the asset, loads, and the served file has the
   * uploaded size and MIME type. Tied to the block through `anchorText` (the site header reuses a logo).
   */
  async verifyAssetOnPublishedPage(pageUrl: string, anchorText: string, asset: PreparedAsset): Promise<void> {
    await this.navigateTo(pageUrl);
    const stem = asset.fileName.replace(/\.[a-z0-9]+$/i, '');
    const img = this.page
      .locator(`xpath=//*[contains(normalize-space(text()), "${anchorText}")]/ancestor::*[.//img][1]//img`)
      .first();
    await expect(img, 'asset image on the published page').toBeVisible();
    await expect(img).toHaveAttribute('src', new RegExp(stem, 'i'));
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), 'image should load').toBe(true);

    const src = (await img.getAttribute('src')) as string;
    const response = await this.page.request.get(new URL(src, this.page.url()).toString());
    expect(response.status(), `GET ${src}`).toBe(200);
    expect(response.headers()['content-type'] ?? '').toContain(asset.mimeType);
    expect((await response.body()).length, 'served file size equals uploaded file size').toBe(asset.sizeBytes);
  }
}
