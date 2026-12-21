import { Page, Browser, BrowserContext, expect } from '@playwright/test';
import { SmartLocatorOptions } from '../../helpers/ai/smartLocator';
import { CmsPageComponent, CmsPageSpec as CmsBasePageSpec } from './cmsPageComponent';

export type CmsFieldKind = 'text' | 'textarea' | 'richtext' | 'image' | 'link';

export interface CmsFieldValue {
  /** Field label as shown in the editor (used as a fallback locator). */
  label: string;
  /** Property name = the input's `name` attribute (most stable locator in the Dojo editor). */
  propertyName?: string;
  kind: CmsFieldKind;
  value: string;
  /** Set false for fields the page template does not render itself (e.g. Teaser text); they are only verified in the CMS. */
  rendersOnFrontend?: boolean;
  /** Property is mandatory in the CMS: the data-driven required-field tests omit it and expect validation to block. */
  required?: boolean;
  /**
   * Optional property: the "Create Shared Block" form only shows required properties, so optional ones
   * (e.g. Jumbotron image / headings) are set in the block editor right after the block is created.
   */
  afterCreate?: boolean;
}

/** Display options a content-area item can be shown as (live: item menu "Display As"). */
export const CMS_DISPLAY_OPTIONS = ['Automatic', 'Full', 'Wide', 'Half', 'Narrow'] as const;
export type CmsDisplayOption = (typeof CMS_DISPLAY_OPTIONS)[number];

export interface CmsComponentSpec {
  /** Block type tile title, e.g. 'Editorial'. */
  type: string;
  /** Content-area label the block is added to, e.g. 'Large content area'. */
  target: string;
  /** Name given to the created shared block. */
  name: string;
  fields: CmsFieldValue[];
  /** Optional CSS selector the block must render with on the published page, e.g. 'div.block.editorialblock'. */
  frontendSelector?: string;
}

export interface CmsPageSpec {
  pageType: string;
  name: string;
  fields: CmsFieldValue[];
  components: CmsComponentSpec[];
}

/** Page plus its authored fields and components. */
export interface CmsPageSpec extends CmsBasePageSpec {
  fields: CmsFieldValue[];
  components: CmsComponentSpec[];
}

/**
 * Reusable authoring + validation layer on top of CmsPageComponent.
 * Holds what every component scenario (text, assets, shared, variations) needs:
 *  - authorPage(): create page -> populate -> verify -> publish -> verify CMS + frontend
 *  - verifyComponentInEditorPreview(): validates a block's property values in the CMS editor preview
 *  - Assets pane helpers used by CmsAssetComponent and CmsSharedBlockComponent
 *
 * DOM notes: the "Toggle assets pane" title mirrors the verified "Toggle navigation pane" button but is
 * NOT yet confirmed on the live DOM (CMS was not reachable when this was written). Run the
 * playwright-dom-inspection skill against the Assets pane and adjust the locators below if needed.
 */
export class CmsAuthoringComponent extends CmsPageComponent {
  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  /** Editor preview iframe (the page rendered in edit mode). */
  protected readonly previewFrame = 'iframe[src*="epieditmode"]';

  // ---------- Fields and components (authoring) ----------

  // ---------- Fields ----------

  /** Visible TinyMCE frame only: the page editor's frame stays in the DOM behind the block view. */
  protected readonly richTextFrame = 'iframe[title="Rich Text Area"]:visible';

  protected fieldLocator(field: CmsFieldValue): SmartLocatorOptions {
    const tag = field.kind === 'textarea' ? 'textarea' : 'input';
    // Labels in the Dojo editor are not <label> elements, so there is no label strategy (it always missed).
    return {
      css: field.propertyName ? `${tag}[name="${field.propertyName}"]` : undefined,
      xpath: `//*[normalize-space(text())="${field.label}"]/following::${tag}[1]`,
      description: `field "${field.label}"`,
    };
  }

  /**
   * Image picker (live DOM): "Select Image" is a Dojo span[role=button] (the page editor keeps a hidden one
   * behind the block view, so only the visible one is used) -> dialog[role=dialog] with a Search textbox,
   * result rows by file name, and OK.
   */
  protected async pickImage(fileName: string): Promise<void> {
    await (
      await this.waitSmart({
        css: 'span[role="button"]:has-text("Select Image"):visible',
        description: 'visible "Select Image" button',
      })
    ).click();
    const search = await this.waitSmart({
      css: 'div[role="dialog"] input[role="textbox"]:visible',
      description: 'image picker search box',
    });
    await search.fill(fileName);
    await (
      await this.waitSmart({
        css: `div[role="dialog"] div.dgrid-row:visible:has(.dojoxEllipsis[title^="${fileName}"]), div[role="dialog"] :text("${fileName}"):visible`,
        text: fileName,
        description: `image "${fileName}" in the picker results`,
      })
    ).click();
    await (
      await this.waitSmart({
        css: 'div[role="dialog"] span[role="button"]:has-text("OK")',
        role: { role: 'button', name: 'OK' },
        description: 'image picker OK button',
      })
    ).click();
    await expect
      .poll(async () => this.page.locator('div[role="dialog"]:visible').count(), {
        timeout: 15000,
        message: 'Image picker should close after OK',
      })
      .toBe(0);
  }

  /**
   * Url property (live DOM): the field shows an "Add Link" Dojo button -> "Create Link" dialog with radios
   * Page / Media / E-mail / External link; External link has a text input below its radio; OK confirms.
   */
  protected async setLinkField(field: CmsFieldValue): Promise<void> {
    const add = await this.waitSmart({
      xpath: `//*[normalize-space(text())="${field.label}"]/following::span[@role="button"][.//span[normalize-space()="Add Link"]][1]`,
      css: 'span[role="button"]:has-text("Add Link"):visible',
      description: `"Add Link" button of "${field.label}"`,
    });
    await add.click();
    const dialog = this.page.locator('div[role="dialog"]:visible', { hasText: 'Create Link' });
    await expect(dialog, 'Create Link dialog').toBeVisible({ timeout: 15000 });
    await dialog.getByText('External link', { exact: true }).click();
    // Selecting the radio focuses its text input (the DOM has several hidden text inputs, so target the focused one).
    const url = dialog.locator('input[type="text"]:focus');
    await expect(url, 'External link input should be focused').toBeVisible({ timeout: 10000 });
    await url.fill(field.value);
    await url.press('Tab');
    await dialog.locator('span[role="button"]:has-text("OK")').click();
    await expect(this.page.locator('div[role="dialog"]:visible')).toHaveCount(0, { timeout: 15000 });
  }

  async setField(field: CmsFieldValue): Promise<void> {
    if (field.kind === 'image') {
      await this.pickImage(field.value);
      return;
    }
    if (field.kind === 'richtext') {
      await this.waitSmart({ css: this.richTextFrame, description: 'rich text editor frame' });
      const body = this.page.frameLocator(this.richTextFrame).first().locator('body');
      await expect(body).toBeVisible({ timeout: 30000 });
      await body.click();
      await body.fill(field.value);
      return;
    }
    if (field.kind === 'link') {
      await this.setLinkField(field);
      return;
    }
    const el = await this.waitSmart(this.fieldLocator(field));
    await el.fill(field.value);
    await el.press('Tab'); // commit the Dojo widget value; the editor auto-saves the draft
  }

  async verifyFieldSaved(field: CmsFieldValue): Promise<void> {
    if (field.kind === 'image') {
      return; // image selection is validated on the published page (rendered <img>)
    }
    if (field.kind === 'richtext') {
      const body = this.page.frameLocator(this.richTextFrame).first().locator('body');
      await expect(body).toContainText(field.value);
      return;
    }
    if (field.kind === 'link') {
      // The Url editor shows the chosen link as an item (not an input); match on containment.
      await expect(
        this.page.getByText(field.value).first(),
        `link "${field.label}" should show ${field.value} after OK`
      ).toBeVisible({ timeout: 15000 });
      return;
    }
    await expect(await this.findSmart(this.fieldLocator(field))).toHaveValue(field.value);
  }

  // ---------- Components (blocks) ----------

  /** Opens the "Select Content" menu of the content area with the given label. */
  protected selectContentButton(target: string): SmartLocatorOptions {
    return {
      xpath: `//*[normalize-space(text())="${target}"]/following::span[@role="button"][contains(.,"Select Content")][1]`,
      css: 'span[role="button"]:has-text("Select Content")',
      description: `"Select Content" button of "${target}"`,
    };
  }

  async addComponent(spec: CmsComponentSpec): Promise<void> {
    await (await this.waitSmart(this.selectContentButton(spec.target))).click();
    await (await this.waitSmart(this.menuItem('Create a new Block'))).click();
    await this.fillSharedBlockForm(spec);
    // Registered for the cleanup code, which is inactive (cleanup is disabled; content is retained).
    this.createdAssetItems.push(spec.name);
  }

  /**
   * The full-page "Create Shared Block" view: name + block-type card + properties + Create.
   * Shared by the content-area flow (addComponent) and the toolbar flow (CmsSharedBlockComponent).
   */
  protected async fillSharedBlockForm(
    spec: CmsComponentSpec,
    opts: { omit?: string[]; submit?: boolean } = {}
  ): Promise<void> {
    // "Create Shared Block" view: name + block-type cards
    const blockName = await this.waitSmart({
      xpath: '(//*[normalize-space(text())="Name"])[last()]/following::input[1]',
      css: 'input:focus',
      description: 'shared block name input',
    });
    await blockName.fill(spec.name);
    await (
      await this.waitSmart({
        xpath: `//li[.//h3[normalize-space()="${spec.type}"]]`,
        // Exact match only: a substring match would pick e.g. the existing "sign in button" type for "Button".
        role: { role: 'heading', name: new RegExp(`^${CmsPageComponent.escapeRe(spec.type)}$`) },
        description: `block type card "${spec.type}"`,
      })
    ).click();

    for (const field of spec.fields) {
      if (opts.omit?.includes(field.label)) continue; // required-field tests leave this property empty
      await this.setField(field);
    }
    if (opts.submit === false) return;
    await this.submitSharedBlockForm(spec.name);
  }

  protected async submitSharedBlockForm(blockName?: string): Promise<void> {
    // Blocks with required properties show a Create button. Blocks without any (e.g. Editorial) are created as soon
    // as the type card is clicked and the editor opens directly, so there is nothing to confirm.
    const createButton: SmartLocatorOptions = {
      role: { role: 'button', name: /^Create$/ },
      css: 'button:has-text("Create"), span[role="button"]:has-text("Create")',
      text: 'Create',
      description: 'Create Shared Block confirm button',
    };
    const editorOpen = () =>
      blockName
        ? this.page.locator(`.content-info-name span.title[title="${blockName}"]`).first().isVisible()
        : Promise.resolve(false);
    await expect
      .poll(async () => (await this.isVisibleSmart({ ...createButton, timeout: 500 })) || (await editorOpen()), {
        timeout: 30000,
        message: 'Create button or the opened block editor',
      })
      .toBe(true);
    if (await editorOpen()) return;
    await (await this.waitSmart(createButton)).click();
    // Back on the page editor with the block listed in the content area.
    await this.waitSmart(this.createContentButton(), 45000);
  }

  /**
   * Auto-waits (no fixed sleep) until the block's selected image is attached and rendered in the editor preview:
   * the <img> inside the block must carry the file in its `src` and have loaded (naturalWidth > 0).
   * Anchored to the block's first text value because the site header reuses the same logo image.
   */
  async waitForImageUploaded(spec: CmsComponentSpec, timeout = 30000): Promise<void> {
    const image = spec.fields.find((f) => f.kind === 'image');
    const anchor = spec.fields.find((f) => f.kind !== 'image' && f.kind !== 'richtext');
    if (!image || !anchor) return;
    const stem = image.value.replace(/\.[a-z0-9]+$/i, '');

    // The visible page preview is the iframe loading the page in edit mode (the name="sitePreview" container is hidden).
    const previewFrame = 'iframe[src*="epieditmode"]';
    await this.waitSmart({
      css: previewFrame,
      xpath: '//iframe[contains(@src,"epieditmode")]',
      description: 'editor preview frame',
    });
    const img = this.page
      .frameLocator(previewFrame)
      .locator(`xpath=//*[contains(normalize-space(text()), "${anchor.value}")]/ancestor::*[.//img][1]//img`)
      .first();

    await expect(img, `image "${image.value}" of block "${spec.name}" should render in the preview`).toHaveAttribute(
      'src',
      new RegExp(stem, 'i'),
      { timeout }
    );
    await expect
      .poll(async () => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), {
        timeout,
        message: `image "${image.value}" should finish loading`,
      })
      .toBe(true);
  }

  async verifyComponentInArea(spec: CmsComponentSpec): Promise<void> {
    await expect(
      await this.waitSmart({ text: spec.name, description: `block "${spec.name}" in content area` })
    ).toBeVisible();
  }

  async populatePage(spec: CmsPageSpec): Promise<void> {
    for (const field of spec.fields) {
      await this.setField(field);
    }
    for (const component of spec.components) {
      await this.addComponent(component);
    }
  }


  /** Page and content are live: URL returns 200 and shows the page name and entered values. */
  async verifyPublishedOnFrontend(spec: CmsPageSpec): Promise<void> {
    const url = CmsPageComponent.publishedUrl(spec.name);
    await expect
      .poll(async () => (await this.page.request.get(url)).status(), {
        timeout: 60000,
        message: `Published URL ${url} should return 200`,
      })
      .toBe(200);

    await this.navigateTo(url);
    await expect(this.page.locator('body')).toContainText(spec.name, { ignoreCase: true });
    const entered = [...spec.fields, ...spec.components.flatMap((c) => c.fields)].filter(
      (f) => f.rendersOnFrontend !== false && f.kind !== 'image' && f.kind !== 'link'
    );
    // Link fields render as <a href>, not as visible text.
    for (const field of [...spec.fields, ...spec.components.flatMap((c) => c.fields)]) {
      if (field.kind === 'link' && field.rendersOnFrontend !== false) {
        await expect(
          this.page.locator(`a[href*="${field.value}"]`).first(),
          `link "${field.label}" should render as an anchor to ${field.value}`
        ).toBeVisible();
      }
    }
    for (const field of entered) {
      await expect(this.page.locator('body')).toContainText(field.value);
    }

    // Structure: each variation renders with its own block markup.
    for (const component of spec.components) {
      if (component.frontendSelector) {
        await expect(
          this.page.locator(component.frontendSelector).first(),
          `block "${component.name}" (${component.type}) should render as ${component.frontendSelector}`
        ).toBeVisible();
      }
    }

    // Images: the site header uses the same logo, so tie each image to its block via the block's first text value.
    for (const component of spec.components) {
      const image = component.fields.find((f) => f.kind === 'image');
      const anchor = component.fields.find((f) => f.kind !== 'image' && f.kind !== 'richtext');
      if (!image || !anchor) continue;
      const stem = image.value.replace(/\.[a-z0-9]+$/i, '');
      // Jumbotron renders its image as style="background-image:url('/globalassets/<lower-cased file>')", not an <img>.
      if (component.frontendSelector) {
        const html = await this.page.locator(component.frontendSelector).first().evaluate((el) => el.outerHTML);
        const bg = /background-image:\s*url\(['"]?([^'")]+)/i.exec(html)?.[1];
        if (bg) {
          expect(bg.toLowerCase(), `background image of block "${component.name}"`).toContain(stem.toLowerCase());
          const served = await this.page.request.get(new URL(bg, this.page.url()).toString());
          expect(served.status(), `GET ${bg}`).toBe(200);
          continue;
        }
      }
      const img = this.page
        .locator(`xpath=//*[contains(normalize-space(text()), "${anchor.value}")]/ancestor::*[.//img][1]//img`)
        .first();
      await expect(img, `image of block "${component.name}"`).toBeVisible();
      await expect(img).toHaveAttribute('src', new RegExp(stem, 'i'));
      expect(
        await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0),
        `image "${image.value}" should load without error`
      ).toBe(true);
    }
  }


  // ---------- Display options (per-instance variations) ----------

  /** The "..." menu of a content-area item (verified live: Edit, Quick Edit, Display As, Move, Remove). */
  private async openItemMenu(blockName: string): Promise<void> {
    const label = this.page.locator(`span:text-is("${blockName}")`).first();
    await expect(label, `content-area item "${blockName}"`).toBeVisible({ timeout: 30000 });
    const item = label.locator('xpath=ancestor::div[contains(@class,"dojoDndItem") or contains(@class,"epi-content-area-item") or @role][1]');
    await item.hover();
    await item.locator('[class*="ContextMenu"],[class*="contextmenu"],span[role=button]').last().click();
  }

  /** Reads the option currently shown as "Display As: <option>" in the item menu. */
  async getDisplayOption(blockName: string): Promise<string> {
    await this.openItemMenu(blockName);
    const entry = this.page.locator('.dijitMenuItem:visible', { hasText: 'Display As' }).first();
    await expect(entry, 'Display As menu entry').toBeVisible({ timeout: 10000 });
    const text = (await entry.innerText()).trim();
    await this.page.keyboard.press('Escape');
    return text.replace(/^Display As:\s*/i, '');
  }

  /**
   * Sets how ONE content-area item is displayed (Automatic / Full / Wide / Half / Narrow). This is per instance:
   * it changes the usage on this page only, never the shared block itself.
   */
  async setDisplayOption(blockName: string, option: CmsDisplayOption): Promise<void> {
    await this.openItemMenu(blockName);
    await this.page.locator('.dijitMenuItem:visible', { hasText: 'Display As' }).first().hover();
    // Verified live: the submenu "Display options" is a radio group (Automatic, Full, Wide, Half, Narrow).
    const choice = this.page.getByRole('menuitemradio', { name: option, exact: true });
    await expect(choice, `Display As option "${option}"`).toBeVisible({ timeout: 10000 });
    await choice.click();
    await expect
      .poll(async () => this.getDisplayOption(blockName), {
        timeout: 20000,
        message: `"${blockName}" should be set to display as ${option}`,
      })
      .toBe(option);
  }

  // ---------- Image property: clear / replace ----------

  /** Removes the image selected in the visible image field (live: the thumbnail card has an "x" control). */
  async clearImage(fileName: string): Promise<void> {
    // Verified live: the card is an element titled with the file name; its 2nd link (no text) is the "x".
    const card = this.page.locator(`[title="${fileName}"]:visible`).first();
    await expect(card, `image card "${fileName}"`).toBeVisible({ timeout: 15000 });
    await card.locator('a').last().click();
    await expect(this.page.locator('span[role="button"]:has-text("Select Image"):visible')).toBeVisible({ timeout: 15000 });
  }

  /** Replaces the image of the open editor: clear the old one, pick the new one. */
  async replaceImage(oldFileName: string, newFileName: string): Promise<void> {
    await this.clearImage(oldFileName);
    await this.pickImage(newFileName);
  }

  // ---------- Page-level flow ----------

  /** Create + populate + validate CMS state. Does not publish. */
  async authorPage(spec: CmsPageSpec): Promise<void> {
    await this.createPage(spec.name, spec.pageType);
    await this.populatePage(spec);
    for (const field of spec.fields) {
      await this.verifyFieldSaved(field);
    }
    for (const component of spec.components) {
      await this.verifyComponentInArea(component);
      await this.verifyComponentInEditorPreview(component);
    }
  }

  /** Full flow: author, publish, validate the CMS state and the published frontend. */
  async authorPublishAndValidate(spec: CmsPageSpec): Promise<void> {
    await this.authorPage(spec);
    await this.publish();
    await this.verifyPublishedInCms();
    await this.verifyPublishedOnFrontend(spec);
  }

  // ---------- Property validation (CMS layer) ----------

  /**
   * Block properties live inside the block's own form, which the page editor does not keep open, so the
   * saved values are validated through the editor preview (the page rendered in edit mode).
   * Image fields are validated by waitForImageUploaded (src + naturalWidth).
   */
  async verifyComponentInEditorPreview(component: CmsComponentSpec, timeout = 30000): Promise<void> {
    await this.waitSmart({
      css: this.previewFrame,
      xpath: '//iframe[contains(@src,"epieditmode")]',
      description: 'editor preview frame',
    });
    const preview = this.page.frameLocator(this.previewFrame).locator('body');
    for (const field of component.fields) {
      if (field.kind === 'image' || field.rendersOnFrontend === false) continue;
      if (field.kind === 'link') {
        await expect(
          this.page.frameLocator(this.previewFrame).locator(`a[href*="${field.value}"]`).first(),
          `link "${field.label}" of block "${component.name}" in the editor preview`
        ).toBeVisible({ timeout });
        continue;
      }
      await expect(preview, `"${field.label}" of block "${component.name}" in the editor preview`).toContainText(
        field.value,
        { timeout }
      );
    }
    if (component.fields.some((f) => f.kind === 'image')) {
      await this.waitForImageUploaded(component, timeout);
    }
  }

  // ---------- Assets pane ----------

  protected assetsSearchBox = () => ({
    css: '.epi-hierarchicalList .epi-gadgetInnerToolbar input.dijitInputInner:visible',
    role: { role: 'textbox' as const, name: /search/i },
    description: 'Assets pane search box',
  });

  /** Opens the Assets pane if it is not already open. */
  async openAssetsPane(): Promise<void> {
    if (await this.isVisibleSmart({ ...this.assetsSearchBox(), timeout: 1000 })) return;
    await this.clickSmart({
      css: 'span[role="button"][title="Toggle assets pane"]',
      title: 'Toggle assets pane',
      description: 'Toggle assets pane button',
    });
    await this.waitSmart(this.assetsSearchBox());
  }

  /** Searches the Assets pane (Media and Blocks) and returns once the named row is visible. */
  async searchAssets(name: string): Promise<void> {
    await this.openAssetsPane();
    const box = await this.findSmart(this.assetsSearchBox());
    await box.fill(name);
    await box.press('Enter');
    await this.waitSmart({
      css: `div.dgrid-row:visible:has(.dojoxEllipsis[title^="${name}"]), div.dijitTreeRow[title^="${name}"], [role="row"]:has-text("${name}"), [role="treeitem"]:has-text("${name}")`,
      text: name,
      description: `Assets pane result "${name}"`,
    });
  }

  // ---------- Required-field validation (negative) ----------

  /** Visible validation feedback: Dojo error styling, aria-invalid, or a "required" message. */
  protected validationFeedback() {
    return this.page.locator(
      '.dijitError:visible, .dijitValidationTextBox.dijitTextBoxError:visible, [aria-invalid="true"]:visible, .epi-form-container__section__error:visible, :text-matches("required|cannot be empty|must be", "i"):visible'
    );
  }

  /**
   * Opens "Create Shared Block" (from a content area), leaves ONE required property empty and submits.
   * Expects the CMS to refuse: validation feedback is shown and the block is NOT listed in the area.
   * Then fills the property and confirms the block is created (proves the blocker was that property).
   * UNVERIFIED DOM: the exact error markup is matched generically by validationFeedback().
   */
  async verifyRequiredFieldBlocksCreate(component: CmsComponentSpec, missing: CmsFieldValue): Promise<void> {
    await (await this.waitSmart(this.selectContentButton(component.target))).click();
    await (await this.waitSmart(this.menuItem('Create a new Block'))).click();
    await this.fillSharedBlockForm(component, { omit: [missing.label], submit: false });
    await this.submitSharedBlockForm().catch(() => undefined); // may time out waiting for the editor: that is the expected block

    await expect(
      this.validationFeedback().first(),
      `leaving "${missing.label}" empty must show validation feedback`
    ).toBeVisible({ timeout: 15000 });
    expect(
      await this.isVisibleSmart({ text: component.name, description: 'block listed in content area', timeout: 1500 }) &&
        (await this.isVisibleSmart({ ...this.createContentButton(), timeout: 500 })),
      `block "${component.name}" must NOT be created without "${missing.label}"`
    ).toBe(false);

    await this.setField(missing);
    await this.submitSharedBlockForm();
    await this.verifyComponentInArea(component);
  }

  /** Page name is mandatory: an empty name keeps the Create dialog open and no page is created. */
  async verifyPageNameRequired(pageType: string): Promise<void> {
    await this.openCreatePageDialog();
    const name = await this.findSmart({
      placeholder: 'Enter a name',
      css: 'input[placeholder="Enter a name"]',
      description: 'Create dialog name input',
    });
    await name.fill('');
    await (await this.waitSmart(this.typeTile(pageType))).click();
    // Verified live: with an empty name the Create button is disabled, which is itself the rejection.
    // If a build leaves it enabled, clicking must still keep the dialog open.
    const create = this.page.locator('button.oui-button--highlight:has-text("Create")').first();
    if (await create.isEnabled()) await create.click();
    else await expect(create, 'Create must be disabled while the name is empty').toBeDisabled();
    await expect(name, 'dialog must stay open when the name is empty').toBeVisible();
    await this.clickSmart({
      css: 'button:has-text("Cancel")',
      role: { role: 'button', name: /^Cancel$/ },
      text: 'Cancel',
      description: 'Create dialog Cancel button',
    });
  }

  // ---------- Delete from the Assets pane (assets and shared blocks) ----------

  /** Names of assets / shared blocks created by this instance; only deleted by cleanupCreatedPages() if cleanup were enabled; it is disabled, so they are retained. */
  readonly createdAssetItems: string[] = [];

  /**
   * Moves ONE automation-created asset or shared block to the Trash. Refuses names not starting "QA-Auto".
   * Mirrors the verified page delete (hover row -> context-menu icon -> "Move to Trash" -> confirm dialog),
   * but in the Assets pane. UNVERIFIED DOM for the Assets pane rows.
   */
  async deleteAssetItem(name: string): Promise<void> {
    if (!CmsAuthoringComponent.DELETABLE_PREFIX.test(name)) {
      throw new Error(`Refusing to delete "${name}": only items named "QA-Auto*" may be removed by automation.`);
    }
    const rowSelector = `div.dgrid-row:visible:has(.dojoxEllipsis[title^="${name}"])`;
    const row = this.page.locator(rowSelector).first();
    // Media and shared blocks live on separate tabs of the Assets pane: look on each until the row shows up.
    await this.openAssetsPane();
    let found = false;
    for (const tab of ['Media', 'Shared Blocks']) {
      await this.page.getByRole('tab', { name: tab }).click();
      const box = this.page.locator('.epi-hierarchicalList .epi-gadgetInnerToolbar input.dijitInputInner:visible').first();
      await box.fill(name);
      await box.press('Enter');
      found = await row.waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false);
      if (found) break;
    }
    expect(found, `"${name}" should be listed in the Assets pane (Media or Shared Blocks)`).toBe(true);
    await row.hover();
    await row.locator('span.epi-iconContextMenu').first().dispatchEvent('click');
    await (
      await this.waitSmart({
        css: '.dijitMenuItem:has-text("Move to Trash"):visible',
        description: 'Assets pane menu "Move to Trash"',
      })
    ).click();
    const dialog = this.page.locator('div[role="dialog"]:visible');
    await expect(dialog).toContainText(name); // the confirmation must name exactly this item
    await (
      await this.waitSmart({
        css: 'div[role="dialog"] span[role="button"]:has-text("Move to Trash")',
        description: 'confirm dialog "Move to Trash" button',
      })
    ).click();
    await expect
      .poll(async () => this.page.locator(rowSelector).count(), {
        timeout: 30000,
        message: `"${name}" should disappear from the Assets pane`,
      })
      .toBe(0);
  }

  /** Pages first (they reference blocks/assets), then blocks and assets. Never throws; leftovers are reported. */
  async cleanupCreatedPages(): Promise<{ deleted: string[]; leftovers: string[] }> {
    const result = await super.cleanupCreatedPages();
    for (const name of this.createdAssetItems) {
      if (!CmsPageComponent.cleanupEnabled) {
        result.leftovers.push(name);
        continue;
      }
      try {
        await this.deleteAssetItem(name);
        result.deleted.push(name);
      } catch (error) {
        console.warn(`Cleanup failed for "${name}": ${(error as Error).message.split('\n')[0]}`);
        result.leftovers.push(name);
      }
    }
    return result;
  }
}
