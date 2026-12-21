import { Page, Browser, BrowserContext, expect } from '@playwright/test';
import { CmsAuthoringComponent } from './cmsAuthoringComponent';
import { CmsComponentSpec, CmsFieldValue } from './cmsAuthoringComponent';

/**
 * Shared components: create a block once, reuse it on many pages, edit it once and verify the change
 * everywhere it is used.
 *
 * Verified DOM (existing page flow): toolbar Create (+) -> "Create Shared Block" view; content area
 * "Select Content" menu. UNVERIFIED: the "Select Content" picker dialog (modelled on the verified image
 * picker) and opening a block from the Assets pane. Confirm with playwright-dom-inspection.
 */
export class CmsSharedBlockComponent extends CmsAuthoringComponent {
  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  // ---------- Create ----------

  /** Creates a standalone shared block from the toolbar Create (+) menu, then publishes it. */
  async createSharedBlock(spec: CmsComponentSpec): Promise<void> {
    await (await this.waitSmart(this.createContentButton())).click();
    await (await this.waitSmart(this.menuItem('Create Shared Block'))).click();
    await this.chooseBlockFolderIfAsked();
    // The create form shows required properties only; optional ones are set in the block editor afterwards.
    const onForm = spec.fields.filter((f) => !f.afterCreate);
    const afterCreate = spec.fields.filter((f) => f.afterCreate);
    await this.fillSharedBlockForm({ ...spec, fields: onForm });
    this.createdAssetItems.push(spec.name);
    if (afterCreate.length) await this.configureOpenBlock(spec.name, afterCreate);
    await this.publishIfPending();
  }

  /** Sets optional properties in the open block editor and reads each back. */
  async configureOpenBlock(blockName: string, fields: CmsFieldValue[]): Promise<void> {
    await this.waitSmart({
      css: `.content-info-name span.title[title="${blockName}"]`,
      xpath: `//span[contains(@class,"title")][@title="${blockName}"]`,
      description: `editor header for block "${blockName}"`,
    });
    for (const field of fields) {
      await this.setField(field);
      await this.verifyFieldSaved(field);
    }
  }

  /** Verified live: outside a block context the CMS first shows a "Select Folder" dialog; pick the root folder. */
  private async chooseBlockFolderIfAsked(): Promise<void> {
    const dialog = this.page.locator('div[role="dialog"]:visible', { hasText: 'Select Folder' });
    if (!(await dialog.waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false))) return;
    await dialog.getByText('For All Applications', { exact: true }).click();
    await dialog.getByText('Select', { exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
  }

  /** Publishes the item currently open only if the toolbar still offers Publish (a block can already be live). */
  private async publishIfPending(): Promise<void> {
    if (await this.isVisibleSmart({ ...this.publishButton(), timeout: 3000 })) {
      await this.publish();
      await this.verifyPublishedInCms();
    }
  }

  // ---------- Reuse ----------

  /** Adds an EXISTING shared block to a page content area via Select Content -> Select Content -> picker. */
  async addSharedBlockToPage(target: string, blockName: string): Promise<void> {
    await (await this.waitSmart(this.selectContentButton(target))).click();
    await (await this.waitSmart(this.menuItem('Select Content'))).click();

    // Verified live: the "Select Content" dialog is a tree (Root > For All Applications > blocks) with no search box.
    const dialog = 'div[role="dialog"]';
    const folderRow = this.page.locator(`${dialog}:visible .dijitTreeRow`, { hasText: 'For All Applications' }).first();
    await expect(folderRow, 'tree folder "For All Applications"').toBeVisible({ timeout: 30000 });
    const blockRow = this.page.locator(`${dialog}:visible .dijitTreeRow`, { hasText: blockName }).first();
    if (!(await blockRow.isVisible())) await folderRow.locator('.dijitTreeExpando').click();
    await blockRow.scrollIntoViewIfNeeded();
    await expect(blockRow, `block "${blockName}" in the content tree`).toBeVisible({ timeout: 30000 });
    await blockRow.click();
    await (
      await this.waitSmart({
        css: `${dialog} span[role="button"]:has-text("OK")`,
        role: { role: 'button', name: 'OK' },
        description: 'content picker OK button',
      })
    ).click();
    await expect
      .poll(async () => this.page.locator(`${dialog}:visible`).count(), {
        timeout: 15000,
        message: 'Content picker should close after OK',
      })
      .toBe(0);
    await this.verifyComponentInArea({ name: blockName } as CmsComponentSpec);
  }

  // ---------- Edit ----------

  /** Opens an existing shared block from the Assets pane (Blocks). */
  async openSharedBlock(blockName: string): Promise<void> {
    await this.openAssetsPane();
    await this.page.getByRole('tab', { name: 'Shared Blocks' }).click();
    await this.searchAssets(blockName);
    // Verified live (media): rows open in the editor on double-click.
    await this.page.locator(`div.dgrid-row:visible:has(.dojoxEllipsis[title^="${blockName}"])`).first().dblclick();
    await this.waitSmart({
      css: `.content-info-name span.title[title="${blockName}"]`,
      xpath: `//span[contains(@class,"title")][@title="${blockName}"]`,
      description: `editor header for block "${blockName}"`,
    });
  }

  /** The docked Assets pane overlays the Publish button at 1920px; close it before publishing. */
  private async closeAssetsPane(): Promise<void> {
    if (!(await this.isVisibleSmart({ ...this.assetsSearchBox(), timeout: 1000 }))) return;
    // The toggle itself sits under the dock, so pointer clicks are intercepted: activate it by keyboard.
    const toggle = this.page.locator('span[role="button"][title="Toggle assets pane"]');
    await toggle.focus();
    await this.page.keyboard.press('Enter');
    await expect
      .poll(async () => this.isVisibleSmart({ ...this.assetsSearchBox(), timeout: 500 }), { timeout: 10000, message: 'Assets pane should close' })
      .toBe(false);
  }

  /** Re-points the block's image to another library asset, publishes; every page using the block picks it up. */
  async replaceBlockImage(blockName: string, oldFileName: string, newFileName: string): Promise<void> {
    await this.openEditView(); // the caller may be on the published site
    await this.openSharedBlock(blockName);
    await this.replaceImage(oldFileName, newFileName);
    await this.closeAssetsPane();
    await this.publish();
    await this.verifyPublishedInCms();
  }

  /** Changes one property of a shared block and publishes it; every page using the block picks it up. */
  async updateSharedBlock(blockName: string, field: CmsFieldValue): Promise<void> {
    await this.openSharedBlock(blockName);
    await this.setField(field);
    await this.verifyFieldSaved(field);
    await this.closeAssetsPane();
    await this.publish();
    await this.verifyPublishedInCms();
  }

  /** Opens an existing shared block and checks that each (non-image) field holds the expected saved value. */
  async verifyBlockFields(blockName: string, fields: CmsFieldValue[]): Promise<void> {
    await this.openSharedBlock(blockName);
    for (const f of fields) await this.verifyFieldSaved(f);
  }

  /** Changes several properties of an existing shared block, reads each back, and publishes. */
  async modifySharedBlock(blockName: string, fields: CmsFieldValue[]): Promise<void> {
    await this.openSharedBlock(blockName);
    for (const f of fields) {
      await this.setField(f);
      await this.verifyFieldSaved(f);
    }
    await this.closeAssetsPane();
    await this.publish();
    await this.verifyPublishedInCms();
  }

  // ---------- Frontend validation across pages ----------

  /**
   * Every page shows `expected` and none shows `stale`. Reloads between polls because the site may cache
   * block output briefly after publish.
   */
  async verifySharedContentOnPages(pageNames: string[], expected: string, stale?: string): Promise<void> {
    for (const name of pageNames) {
      const url = CmsSharedBlockComponent.publishedUrl(name);
      await this.navigateTo(url);
      await expect
        .poll(
          async () => {
            await this.page.reload({ waitUntil: 'domcontentloaded' });
            return ((await this.page.locator('body').textContent()) ?? '').includes(expected); // textContent: CSS text-transform changes innerText
          },
          { timeout: 60000, message: `Page "${name}" should show updated shared content "${expected}"` }
        )
        .toBe(true);
      if (stale) {
        await expect(this.page.locator('body'), `Page "${name}" must not show the old value`).not.toContainText(stale);
      }
    }
  }
}
