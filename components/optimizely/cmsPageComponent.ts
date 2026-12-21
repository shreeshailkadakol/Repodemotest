import { Page, Browser, BrowserContext, Locator, expect } from '@playwright/test';
import { BasePage } from '../../helpers/utils/basePage';
import { SmartLocatorOptions } from '../../helpers/ai/smartLocator';
import { componentURL } from '../../data/componentURL';

export interface CmsPageSpec {
  pageType: string;
  name: string;
}

/**
 * Optimizely CMS page-creation component.
 *
 * DOM Structure (from live inspection; the editor is Dojo + React with NO data-qa/data-testid):
 * - Create (+):        span[role="button"][title="Create content"] -> menu .dijitMenuItem "Create Page"
 * - Create dialog:     input[placeholder="Enter a name"], type tiles [title="<Page type>"],
 *                      button.oui-button--highlight "Create"
 * Dojo ids (uniqName_*, dijit_form_*) are generated per session and are NOT used.
 */
export class CmsPageComponent extends BasePage {
  /** Pages created by THIS instance (one per test); cleanup only ever touches these. */
  readonly createdPages: string[] = [];

  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  // ---------- URLs / naming ----------

  /**
   * Test data is ALWAYS retained: cleanup is disabled for every run, however tests are started (npm script or
   * `npx playwright test`), and CMS_CLEANUP is ignored. Re-enabling deletion requires a deliberate code change here.
   */
  static get cleanupEnabled(): boolean {
    return false;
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

  /** Page is live: URL returns 200 and shows the page name. */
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

  /** Deletes every page this instance created (inactive: cleanup is always disabled). Never throws: leftovers are returned by name. */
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
