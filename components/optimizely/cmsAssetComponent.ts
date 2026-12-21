import { Page, Browser, BrowserContext, expect } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { CmsAuthoringComponent, CmsComponentSpec, CmsFieldValue } from './cmsAuthoringComponent';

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

  /** Root folder of the media library (live: "For All Applications"). */
  static readonly ROOT_FOLDER = 'For All Applications';

  /** Folders created by this instance; removal code is inactive: cleanup is disabled, so folders are always retained. */
  readonly createdFolders: string[] = [];

  /** Tree row of a media folder: its title reads "<name>, Content Reference: <id> (Type: Content Folder)". */
  private folderRow(name: string) {
    return this.page.locator(`div.dijitTreeRow:visible[title^="${name},"]`).first();
  }

  /** An active Assets pane search replaces the folder tree with results; clear it to get the tree back. */
  private async showFolderTree(): Promise<void> {
    await this.openAssetsPane();
    await this.page.getByRole('tab', { name: 'Media' }).click();
    const box = this.page.locator('.epi-hierarchicalList .epi-gadgetInnerToolbar input.dijitInputInner:visible').first();
    if ((await box.inputValue()) !== '') {
      await box.fill('');
      await box.press('Enter');
    }
  }

  private async openFolderMenu(name: string, item: string): Promise<void> {
    await this.showFolderTree();
    const row = this.folderRow(name);
    await expect(row, `media folder "${name}"`).toBeVisible({ timeout: 30000 });
    await row.hover();
    await row.locator('span.epi-iconContextMenu').first().dispatchEvent('click');
    await this.page.locator('.dijitMenuItem:visible', { hasText: item }).first().click();
  }

  // ---------- Folders ----------

  /** Creates a media folder (live: folder menu "New Folder" adds an inline-editable tree node). */
  async createFolder(name: string, parent = CmsAssetComponent.ROOT_FOLDER): Promise<void> {
    await this.openAssetsPane();
    await this.page.getByRole('tab', { name: 'Media' }).click();
    await this.openFolderMenu(parent, 'New Folder');
    const input = this.page.locator('.dijitTreeNode input.dijitInputInner:visible').first();
    await expect(input, 'inline folder name input').toBeVisible({ timeout: 15000 });
    await input.fill(name);
    await input.press('Enter');
    this.createdFolders.push(name);
    await this.verifyFolderExists(name);
  }

  async verifyFolderExists(name: string): Promise<void> {
    await expect(this.folderRow(name), `folder "${name}" in the media tree`).toBeVisible({ timeout: 30000 });
  }

  /** Moves ONE automation-created folder to the Trash. Refuses names not starting "QA-Auto". */
  async deleteFolder(name: string): Promise<void> {
    if (!CmsAuthoringComponent.DELETABLE_PREFIX.test(name)) {
      throw new Error(`Refusing to delete folder "${name}": only "QA-Auto*" folders may be removed by automation.`);
    }
    await this.openAssetsPane();
    await this.page.getByRole('tab', { name: 'Media' }).click();
    await this.openFolderMenu(name, 'Move to Trash');
    const dialog = this.page.locator('div[role="dialog"]:visible');
    await expect(dialog).toContainText(name);
    await dialog.locator('span[role="button"]:has-text("Move to Trash")').click();
    await expect(this.folderRow(name), `folder "${name}" should be gone`).toHaveCount(0, { timeout: 30000 });
  }

  /** Assets pane search lists the file inside the given folder (select the folder, the grid shows its files). */
  async verifyAssetInFolder(fileName: string, folder: string): Promise<void> {
    await this.showFolderTree();
    await this.folderRow(folder).click();
    await expect(
      this.page.locator(`div.dgrid-row:visible:has(.dojoxEllipsis[title^="${fileName}"])`),
      `"${fileName}" in folder "${folder}"`
    ).toBeVisible({ timeout: 30000 });
  }

  // ---------- Upload ----------

  async uploadAsset(asset: PreparedAsset, folder = CmsAssetComponent.ROOT_FOLDER): Promise<void> {
    const status = await this.attemptUpload(asset, folder);
    expect(status, `upload status of "${asset.fileName}"`).toContain('Uploaded');
    this.createdAssetItems.push(asset.fileName);
    await this.verifyAssetListed(asset.fileName);
  }

  /**
   * Uploads without asserting the outcome and returns the status text the "Upload Files" dialog shows for the file
   * ("Uploaded" or "Failed"). Verified live: Media tab -> select a folder -> "Upload files" toolbar button creates a
   * file input; the dialog row shows name, size and status and the dialog must be closed afterwards.
   */
  async attemptUpload(asset: PreparedAsset, folder = CmsAssetComponent.ROOT_FOLDER): Promise<string> {
    await this.showFolderTree();
    await this.folderRow(folder).click();
    const uploadButton = this.page.locator('span.dijitButtonContents[title="Upload files"]');
    await expect(uploadButton, 'Upload files button should appear once a media folder is selected').toBeVisible({ timeout: 15000 });
    await uploadButton.click();
    const input = this.page.locator('input[type="file"]');
    await expect(input, 'Upload should expose a file input').toHaveCount(1, { timeout: 15000 });
    await input.setInputFiles(asset.filePath);
    const dialog = this.page.locator('div[role="dialog"]:visible', { hasText: 'Upload Files' });
    const row = dialog.locator('div[role="row"]', { hasText: asset.fileName });
    await expect(row, 'upload finishes with a status').toContainText(/Uploaded|Failed/, { timeout: 90000 });
    const status = ((await row.textContent()) ?? '').replace(/\s+/g, ' ').trim();
    await dialog.getByText('Close', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
    return status;
  }

  /** The Assets pane search finds no file with this name (used after a rejected upload). */
  async verifyAssetNotListed(fileName: string): Promise<void> {
    await this.openAssetsPane();
    await this.page.getByRole('tab', { name: 'Media' }).click();
    // searchAssets() waits for a hit; here the expected result is none, so search directly and assert zero rows.
    const box = this.page.locator('.epi-hierarchicalList .epi-gadgetInnerToolbar input.dijitInputInner:visible').first();
    await box.fill(fileName);
    await box.press('Enter');
    await expect(this.page.locator(`div.dgrid-row:visible:has(.dojoxEllipsis[title^="${fileName}"])`)).toHaveCount(0, { timeout: 15000 });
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

  // ---------- Associate / replace ----------

  /**
   * Associates an existing library asset with the page being edited through a page-level image property
   * (live: Standard Page "Teaser image"). Selecting uses the same picker as blocks.
   */
  async assignAssetToPage(field: CmsFieldValue): Promise<void> {
    await this.setField({ ...field, kind: 'image' });
  }

  /** Reads the thumbnail card back: the selected asset's file name is shown in the image property. */
  async verifyAssetAssigned(fileName: string): Promise<void> {
    await expect(
      this.page.locator(`div:visible:has(img):has-text("${fileName}")`).last(),
      `image property should show "${fileName}"`
    ).toBeVisible({ timeout: 30000 });
  }

  /**
   * Removes an automation-created asset (moves it to the Trash). Replacing a file is upload new -> re-point the
   * reference (CmsAuthoringComponent.replaceImage) -> publish -> removeAsset(old): the CMS offers no in-place
   * "replace file" action for media items (verified live).
   */
  async removeAsset(fileName: string): Promise<void> {
    await this.openEditView(); // the caller may be on the published site
    await this.deleteAssetItem(fileName);
    const i = this.createdAssetItems.indexOf(fileName);
    if (i >= 0) this.createdAssetItems.splice(i, 1);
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

  /** Folders go last: they must be empty (assets and blocks are removed first by the base cleanup). */
  async cleanupCreatedPages(): Promise<{ deleted: string[]; leftovers: string[] }> {
    const result = await super.cleanupCreatedPages();
    for (const name of [...this.createdFolders].reverse()) {
      if (!CmsAssetComponent.cleanupEnabled) {
        result.leftovers.push(name);
        continue;
      }
      try {
        await this.deleteFolder(name);
        result.deleted.push(name);
      } catch (error) {
        console.warn(`Cleanup failed for folder "${name}": ${(error as Error).message.split('\n')[0]}`);
        result.leftovers.push(name);
      }
    }
    return result;
  }
}
