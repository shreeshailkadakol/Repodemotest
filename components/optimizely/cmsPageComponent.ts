import { Page, Browser, BrowserContext, Locator, expect } from '@playwright/test';
import { BasePage } from '../../helpers/utils/basePage';
import { SmartLocatorOptions } from '../../helpers/ai/smartLocator';
import { componentURL } from '../../data/componentURL';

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
}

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

/**
 * Optimizely CMS page-creation component.
 *
 * DOM Structure (from live inspection; the editor is Dojo + React with NO data-qa/data-testid):
 * - Create (+):        span[role="button"][title="Create content"] -> menu .dijitMenuItem "Create Page"
 * - Create dialog:     input[placeholder="Enter a name"], type tiles [title="<Page type>"],
 *                      button.oui-button--highlight "Create"
 * - Page fields:       input|textarea[name="teaserText" | "metaTitle" | "metaDescription" | ...]
 *                      rich text = iframe[title="Rich Text Area"] (TinyMCE)
 * - Content area:      label text + span[role="button"] "Select Content" -> menu "Create a new Block"
 * - Create Shared Block view: name input + block type cards
 * Dojo ids (uniqName_*, dijit_form_*) are generated per session and are NOT used.
 */
export class CmsPageComponent extends BasePage {
  /** Pages created by THIS instance (one per test); cleanup only ever touches these. */
  readonly createdPages: string[] = [];

  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  // ---------- URLs / naming ----------

  /** Pages are RETAINED by default. Cleanup (move to Trash) only runs when CMS_CLEANUP=delete is set explicitly. */
  static get cleanupEnabled(): boolean {
    return (process.env.CMS_CLEANUP ?? 'keep').toLowerCase() === 'delete';
  }

  /** Only pages named like automation output may be deleted by this component. */
  protected static readonly DELETABLE_PREFIX = /^QA-Auto/;

  static get urls(): { dashboard: string; publishedBase: string } {
    const data = componentURL.CmsPageComponent.testData;
    return { dashboard: data.url, publishedBase: data.publishedBase };
  }

  /** Unique, easy-to-find name for pages/blocks created by automation. */
  static uniqueName(prefix = 'QA-Auto'): string {
    return `${prefix}-${Date.now()}`;
  }

  /** Published URL = <publishedBase>/<name lower-cased, non-alphanumerics -> '-'>/ (verify per site). */
  static publishedUrl(pageName: string): string {
    const slug = pageName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return `${CmsPageComponent.urls.publishedBase.replace(/\/$/, '')}/${slug}/`;
  }

  // ---------- Waiting helper (findSmart does not wait) ----------

  /** Poll until the smart locator resolves to a visible element, then return it. */
  protected async waitSmart(options: SmartLocatorOptions, timeout = 30000): Promise<Locator> {
    await expect
      .poll(async () => this.isVisibleSmart({ ...options, timeout: 500 }), {
        timeout,
        message: `Waiting for ${options.description ?? 'element'}`,
      })
      .toBe(true);
    return this.findSmart(options);
  }

  // ---------- Locators ----------

  protected createContentButton = (): SmartLocatorOptions => ({
    title: 'Create content',
    css: 'span[role="button"][title="Create content"]',
    description: 'CMS toolbar Create (+) button',
  });

  protected menuItem = (text: string): SmartLocatorOptions => ({
    css: `.dijitMenuItem:has-text("${text}")`,
    role: { role: 'menuitem', name: text },
    text,
    description: `menu item "${text}"`,
  });

  private nameInput = (): SmartLocatorOptions => ({
    placeholder: 'Enter a name',
    css: 'input[placeholder="Enter a name"]',
    id: 'add_layout_name-input',
    description: 'Create dialog name input',
  });

  protected static escapeRe(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** Exact-title regex: tree rows carry titles like "..., (Type: Standard Page)", so a substring title match hits hidden rows. */
  protected static exactTitle(value: string): RegExp {
    return new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  }

  protected typeTile = (type: string): SmartLocatorOptions => ({
    title: CmsPageComponent.exactTitle(type),
    css: `[title="${type}"]`,
    xpath: `//*[@title="${type}"]`,
    description: `type tile "${type}"`,
  });

  protected publishButton = (): SmartLocatorOptions => ({
    css: 'button.oui-button--highlight:has-text("Publish")',
    role: { role: 'button', name: /^Publish/ },
    text: 'Publish',
    description: 'Toolbar Publish button',
  });

  // ---------- Navigation ----------

  async navigateToComponent(): Promise<void> {
    await this.navigateTo(CmsPageComponent.urls.dashboard);
    await this.page.waitForLoadState('domcontentloaded');
  }

  /** Context URL of the Start page, captured on the first Edit view of the session (a fresh login lands on Start). */
  private static startContextUrl?: string;

  /**
   * The dashboard has no Create (+) button; go to the Edit view.
   * reset: return to the Start page context. The CMS otherwise restores the last-used content, so a new page
   * would be created as a child of the previous one (nested URL) and Create (+) would offer block/media items
   * inside a block or asset context.
   */
  async openEditView(opts: { reset?: boolean } = {}): Promise<void> {
    const createVisible = await this.isVisibleSmart({ ...this.createContentButton(), timeout: 1000 });
    if (!createVisible || opts.reset) {
      // Leave the SPA first: same-document hash navigation would keep the current content context.
      if (opts.reset) await this.navigateTo(CmsPageComponent.urls.dashboard);
      const target =
        opts.reset && CmsPageComponent.startContextUrl
          ? CmsPageComponent.startContextUrl
          : componentURL.OptimizelyLoginComponent.testData.url;
      await this.navigateTo(target);
      await this.page.waitForLoadState('domcontentloaded');
    }
    await this.waitSmart(this.createContentButton());
    if (!CmsPageComponent.startContextUrl && /#context=epi\.cms\.contentdata:\/\/\/\d+/.test(this.page.url())) {
      CmsPageComponent.startContextUrl = this.page.url();
    }
  }

  // ---------- Create page ----------

  async openCreatePageDialog(): Promise<void> {
    await (await this.waitSmart(this.createContentButton())).click();
    await (await this.waitSmart(this.menuItem('Create Page'))).click();
    await this.waitSmart(this.nameInput());
  }

  async createPage(name: string, pageType: string): Promise<void> {
    await this.openCreatePageDialog();
    await (await this.findSmart(this.nameInput())).fill(name);
    // Scoped to the dialog portal: a previously opened page behind it also has a "Standard Page" titled link.
    const tile = this.page.locator('[data-floating-ui-portal]').getByText(pageType, { exact: true }).first();
    await expect(tile, `page type tile "${pageType}"`).toBeVisible({ timeout: 30000 });
    await tile.click();
    await this.clickSmart({
      css: 'button.oui-button--highlight:has-text("Create")',
      role: { role: 'button', name: /^Create$/ },
      text: 'Create',
      description: 'Create dialog Create button',
    });
    // Register immediately so cleanup still removes the page if a later step fails.
    this.createdPages.push(name);
    await this.verifyPageOpenInEditor(name);
  }

  // ---------- Fields ----------

  /** Visible TinyMCE frame only: the page editor's frame stays in the DOM behind the block view. */
  protected readonly richTextFrame = 'iframe[title="Rich Text Area"]:visible';

  private fieldLocator(field: CmsFieldValue): SmartLocatorOptions {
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
        role: { role: 'heading', name: spec.type },
        text: spec.type,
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

  // ---------- Publish ----------

  /** Publishing is two clicks: the toolbar Publish opens a panel; the panel's own Publish confirms. */
  async publish(): Promise<void> {
    await (await this.waitSmart(this.publishButton())).click();
    await (
      await this.waitSmart({
        // Live DOM: the panel's Publish is a Dojo span[role=button] inside an <li>; the toolbar one sits in .edit-action-panel.
        css: 'li span[role="button"]:has-text("Publish")',
        xpath: '//li//span[@role="button"][contains(., "Publish")]',
        description: 'publish panel Publish button',
      })
    ).click();
  }

  // ---------- Verification ----------

  /** CMS layer: after publishing, the toolbar Publish button is replaced by "Options" only. */
  async verifyPublishedInCms(): Promise<void> {
    await expect
      .poll(async () => this.page.getByRole('button', { name: /^Publish/ }).count(), {
        timeout: 30000,
        message: 'Toolbar Publish button should disappear once the page is published',
      })
      .toBe(0);
    // Guard against a false pass: the editor toolbar must still be rendered.
    expect(await this.isVisibleSmart({ text: 'Options', description: 'toolbar Options button' })).toBe(true);
  }

  async verifyPageOpenInEditor(name: string): Promise<void> {
    const header = await this.waitSmart({
      // No `title` strategy: it resolves first to a hidden node (tree row / preview) and forces a fallback every time.
      css: `.content-info-name span.title[title="${name}"]`,
      xpath: `//span[contains(@class,"title")][@title="${name}"]`,
      description: `editor header for page "${name}"`,
      timeout: 5000,
    }, 45000);
    await expect(header).toBeVisible();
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

  // ---------- Cleanup ----------

  private treeRow = (name: string): SmartLocatorOptions => ({
    title: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')},`),
    css: `div.dijitTreeRow[title^="${name},"]`,
    xpath: `//div[contains(@class,"dijitTreeRow")][starts-with(@title,"${name},")]`,
    description: `content tree row "${name}"`,
    timeout: 1000,
  });

  /**
   * Moves ONE automation-created page to the CMS Trash (recoverable from the Wastebasket).
   * Refuses any page whose name does not start with "QA-Auto".
   * Flow (live DOM): navigation pane -> tree row -> hover -> span.epi-iconContextMenu -> "Move to Trash" -> confirm dialog.
   */
  async deletePage(name: string): Promise<void> {
    if (!CmsPageComponent.DELETABLE_PREFIX.test(name)) {
      throw new Error(`Refusing to delete "${name}": only pages named "QA-Auto*" may be removed by automation.`);
    }
    await this.openEditView();

    if (!(await this.isVisibleSmart(this.treeRow(name)))) {
      await this.clickSmart({
        css: 'span[role="button"][title="Toggle navigation pane"]',
        title: 'Toggle navigation pane',
        description: 'Toggle navigation pane button',
      });
    }
    const row = await this.waitSmart(this.treeRow(name), 20000);
    await row.hover();
    // The menu icon is positioned off-screen until Dojo lays it out; a dispatched click triggers its Dojo handler.
    await row.locator('span.epi-iconContextMenu').first().dispatchEvent('click');
    await (
      await this.waitSmart({
        css: '.dijitMenuItem:has-text("Move to Trash"):visible',
        xpath: '//*[contains(@class,"dijitMenuItem")][contains(.,"Move to Trash")]',
        description: 'tree menu "Move to Trash"',
      })
    ).click();

    const dialog = this.page.locator('div[role="dialog"]:visible');
    await expect(dialog).toContainText(name); // the confirmation must name exactly this page
    await (
      await this.waitSmart({
        css: 'div[role="dialog"] span[role="button"]:has-text("Move to Trash")',
        description: 'confirm dialog "Move to Trash" button',
      })
    ).click();

    await expect
      .poll(async () => this.isVisibleSmart(this.treeRow(name)), {
        timeout: 30000,
        message: `Page "${name}" should disappear from the content tree`,
      })
      .toBe(false);
  }

  /** Deletes every page this instance created (unless CMS_CLEANUP=keep). Never throws: leftovers are returned by name. */
  async cleanupCreatedPages(): Promise<{ deleted: string[]; leftovers: string[] }> {
    const result = { deleted: [] as string[], leftovers: [] as string[] };
    if (!CmsPageComponent.cleanupEnabled) {
      result.leftovers.push(...this.createdPages);
      return result;
    }
    for (const name of this.createdPages) {
      try {
        await this.deletePage(name);
        result.deleted.push(name);
      } catch (error) {
        console.warn(`Cleanup failed for "${name}": ${(error as Error).message.split('\n')[0]}`);
        result.leftovers.push(name);
      }
    }
    return result;
  }
}
