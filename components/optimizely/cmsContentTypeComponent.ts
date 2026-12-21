import { Page, Browser, BrowserContext, Locator, expect } from '@playwright/test';
import { CmsSharedBlockComponent } from './cmsSharedBlockComponent';
import { BlockPropertyData, BlockTypeData } from '../../data/cmsBlockTypes';

/**
 * Optimizely CMS admin: Settings -> Content Types (React admin UI, no data-qa/data-testid).
 * Extends CmsSharedBlockComponent so the same page object also creates/reuses shared block INSTANCES of the type.
 *
 * Verified live DOM:
 *  - list:    #/ContentTypes, "Create New..." button -> menu (Page Type, Block Type, Media Type, ...) -> dialog
 *  - dialog:  "Create New Block Type": #content-type-name*, #content-type-display-name, #content-type-description,
 *             Cancel / Create (disabled until Name is valid). Inline error under Name; duplicate is a server error.
 *  - editor:  #/ContentTypes/edit-content-type/<id> with tabs Properties / Contracts / Mappings / Details /
 *             Child Content Types / Permissions / Settings. Add Property -> type tiles -> "Configure Property" panel.
 *  - Settings tab: Name, Display name, Description, Delete Content Type, Cancel, Save.
 * Menu items and tabs are anchors/divs without href/role, so they are located by exact text.
 */
export class CmsContentTypeComponent extends CmsSharedBlockComponent {
  /** Content types created by THIS instance (deletion code is inactive: cleanup is disabled). */
  readonly createdContentTypes: string[] = [];
  /** Technical name -> display name (the list shows the display name). */
  private readonly createdTypeDisplay = new Map<string, string>();

  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  static get contentTypesUrl(): string {
    return `${new URL(CmsContentTypeComponent.urls.dashboard).origin}/Optimizely/Settings/default#/ContentTypes`;
  }

  /** Only automation-owned content types may ever be deleted. */
  private static readonly DELETABLE_TYPES = /^(SignoutButton|QAAutoType\d+)$/;

  // ---------- Locators ----------

  private createNewButton = () => this.page.getByRole('button', { name: /^Create New\.\.\.$/ });
  /** The Create dialog is the container of the Name input. */
  private ctDialog = () => this.page.locator('[role="dialog"], [data-floating-ui-portal] > div', { has: this.page.locator('#content-type-name') }).last();
  private ctNameInput = () => this.page.locator('#content-type-name');
  get nameField(): Locator {
    return this.ctNameInput();
  }
  private displayNameInput = () => this.page.locator('#content-type-display-name');
  private descriptionInput = () => this.page.locator('#content-type-description');
  private dialogButton = (name: 'Create' | 'Cancel') => this.page.getByRole('button', { name, exact: true }).last();
  private typeAnchor = (displayName: string) => this.page.locator('a', { hasText: new RegExp(`^${CmsContentTypeComponent.escapeRe(displayName)}$`) });
  private listRow = (displayName: string) =>
    this.typeAnchor(displayName).first().locator('xpath=ancestor::*[self::tr or @role="row"][1]');

  // ---------- Navigation ----------

  /** Content Types list (admin Settings). Requires an authenticated session (openCmsEditView logs in). */
  async openContentTypes(): Promise<void> {
    await this.page.goto(CmsContentTypeComponent.contentTypesUrl);
    await expect(this.createNewButton(), 'Content Types page with the "Create New..." button').toBeVisible({ timeout: 30000 });
  }

  async verifyContentTypesPage(): Promise<void> {
    await expect(this.page).toHaveURL(/Settings\/default#\/ContentTypes/);
    await expect(this.page.getByRole('columnheader', { name: 'Display name' })).toBeVisible();
    await expect(this.createNewButton()).toBeVisible();
  }

  // ---------- Create New -> Block Type ----------

  /** Opens the Create New... menu and returns the menu entry labels (Page Type, Block Type, ...). */
  async openCreateNewMenu(): Promise<string[]> {
    await this.createNewButton().click();
    const block = this.page.getByText('Block Type', { exact: true });
    await expect(block.first(), 'Create New menu entry "Block Type"').toBeVisible({ timeout: 15000 });
    return ['Page Type', 'Block Type', 'Media Type']; // asserted individually by verifyCreateNewMenu
  }

  async verifyCreateNewMenu(): Promise<void> {
    for (const entry of ['Page Type', 'Block Type', 'Media Type']) {
      await expect(this.page.getByText(entry, { exact: true }).first()).toBeVisible();
    }
  }

  /**
   * Clicks the Block Type entry. The menu animates in and the entry only reacts to a real mouse press on its label
   * area once it stopped moving, so wait for a stable bounding box (no fixed sleep) and press with the mouse.
   */
  async selectBlockType(): Promise<void> {
    const entry = this.page.getByText('Block Type', { exact: true }).first();
    let last = '';
    await expect
      .poll(async () => {
        const b = await entry.boundingBox();
        const now = b ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)}` : '';
        const stable = now !== '' && now === last;
        last = now;
        return stable;
      }, { timeout: 15000, intervals: [300], message: 'Create New menu to finish opening' })
      .toBe(true);
    const box = (await entry.boundingBox())!;
    await this.page.mouse.move(box.x + 20, box.y + 5);
    await this.page.mouse.down();
    await this.page.mouse.up();
    await expect(this.ctNameInput(), 'Create New Block Type dialog (Name input)').toBeVisible({ timeout: 15000 });
  }

  async openCreateBlockTypeDialog(): Promise<void> {
    await this.openCreateNewMenu();
    await this.selectBlockType();
  }

  async verifyCreateBlockTypeForm(): Promise<void> {
    await expect(this.page.getByText('Create New Block Type', { exact: true })).toBeVisible();
    await expect(this.ctNameInput()).toBeEditable();
    await expect(this.displayNameInput()).toBeEditable();
    await expect(this.descriptionInput()).toBeEditable();
    await expect(this.dialogButton('Cancel')).toBeEnabled();
    await expect(this.dialogButton('Create'), 'Create stays disabled until a valid Name is entered').toBeDisabled();
    await expect(this.page.getByText('* Required field')).toBeVisible();
  }

  async fillBlockTypeForm(data: Partial<Pick<BlockTypeData, 'name' | 'displayName' | 'description'>>): Promise<void> {
    if (data.name !== undefined) await this.ctNameInput().fill(data.name);
    if (data.displayName !== undefined) await this.displayNameInput().fill(data.displayName);
    if (data.description !== undefined) await this.descriptionInput().fill(data.description);
  }

  /** Inline validation text of the dialog (empty string if none). */
  async nameValidationMessage(): Promise<string> {
    const text = (await this.page.locator('body').textContent()) ?? '';
    const m = text.match(/"Name" (must begin with a letter[^.]*\.|cannot be empty\.)/);
    return m ? `"Name" ${m[1]}` : '';
  }

  /** Server-side rejection banner shown on the list page after Create (e.g. duplicate name). */
  serverError(): Locator {
    return this.page.getByText(/is already in use by another content type\./);
  }

  async isCreateEnabled(): Promise<boolean> {
    return this.dialogButton('Create').isEnabled();
  }

  async submitCreate(): Promise<void> {
    await this.dialogButton('Create').click();
  }

  async cancelCreate(): Promise<void> {
    await this.dialogButton('Cancel').click();
    await expect(this.ctNameInput()).toHaveCount(0);
  }

  /** Create New -> Block Type -> fill -> Create. Lands on the new type's editor. */
  async createBlockType(data: Pick<BlockTypeData, 'name' | 'displayName' | 'description'>): Promise<void> {
    await this.openCreateBlockTypeDialog();
    await this.fillBlockTypeForm(data);
    await expect(this.dialogButton('Create')).toBeEnabled();
    await this.submitCreate();
    await expect(this.page).toHaveURL(/edit-content-type\/\d+/, { timeout: 30000 });
    this.createdContentTypes.push(data.name);
    this.createdTypeDisplay.set(data.name, data.displayName || data.name);
    await expect(this.page.getByRole('heading', { name: data.displayName || data.name }).or(this.page.getByText(data.displayName || data.name, { exact: true }).first())).toBeVisible();
  }

  /**
   * Idempotent: creates the block type (and its properties) only when it is missing, so reruns against a CMS that
   * retained an earlier run still work. Returns whether this call created it.
   */
  async ensureBlockType(data: BlockTypeData): Promise<'created' | 'existing'> {
    const exists = await this.hasType(data.displayName);
    if (exists) {
      await this.openContentType(data.displayName);
    } else {
      await this.createBlockType(data);
    }
    await this.ensureProperties(data.properties);
    return exists ? 'existing' : 'created';
  }

  // ---------- List ----------

  async hasType(displayName: string): Promise<boolean> {
    await this.openContentTypes();
    await this.page.getByRole('columnheader', { name: 'Display name' }).waitFor();
    return (await this.typeAnchor(displayName).count()) > 0;
  }

  async verifyTypeListed(displayName: string, kind = 'Block'): Promise<void> {
    await this.openContentTypes();
    await expect(this.typeAnchor(displayName).first(), `"${displayName}" in the Content Types list`).toBeVisible({ timeout: 30000 });
    await expect(this.listRow(displayName), `"${displayName}" is listed as type ${kind}`).toContainText(kind);
  }

  async verifyTypeNotListed(displayName: string): Promise<void> {
    await this.openContentTypes();
    await expect(this.page.getByRole('columnheader', { name: 'Display name' })).toBeVisible();
    await expect(this.typeAnchor(displayName)).toHaveCount(0);
  }

  async openContentType(displayName: string): Promise<void> {
    await this.openContentTypes();
    await this.typeAnchor(displayName).first().click();
    await expect(this.page).toHaveURL(/edit-content-type\/\d+/, { timeout: 30000 });
    await expect(this.page.getByText('Add Property').first()).toBeVisible({ timeout: 30000 });
  }

  // ---------- Properties ----------

  private propertyPanel = () =>
    this.page.locator('xpath=//*[@id="property-details-displayName"]/ancestor::*[.//*[normalize-space(text())="Text Type"]][1]');

  async addTextProperty(p: BlockPropertyData): Promise<void> {
    await this.openAddPropertyForm();
    await this.fillPropertyForm(p);
    await this.saveProperty();
    await this.cancelPropertyForm(); // the panel stays open on the saved property; close it before the next action
  }

  /** Add Property -> Text tile -> "Configure Property" panel. */
  async openAddPropertyForm(): Promise<void> {
    if (await this.page.getByText('Configure Property').isVisible()) await this.cancelPropertyForm();
    await this.page.getByText('Add Property').first().click();
    const text = this.page.getByText('Text', { exact: true }).first();
    await expect(text, 'Text property type tile').toBeVisible();
    await text.click();
    await expect(this.page.getByText('Configure Property')).toBeVisible();
  }

  private propertyNameInput = () => this.page.locator('xpath=//*[normalize-space(text())="Configure Property"]/following::input[@type="text"][1]');

  async fillPropertyForm(p: Partial<BlockPropertyData>): Promise<void> {
    if (p.textType) {
      await this.page.getByText('Select Text Type').click();
      await this.page.getByText(p.textType, { exact: true }).click();
    }
    if (p.name !== undefined) {
      await this.propertyNameInput().fill(p.name);
      await this.propertyNameInput().blur();
    }
    if (p.required !== undefined) {
      const box = this.page.getByLabel('Value must be entered');
      if (p.required) await box.check();
      else await box.uncheck();
    }
    if (p.displayName !== undefined) await this.page.locator('#property-details-displayName').fill(p.displayName);
  }

  async propertySaveEnabled(): Promise<boolean> {
    return this.page.getByRole('button', { name: 'Save', exact: true }).isEnabled();
  }

  async propertyNameMessage(): Promise<string> {
    return this.nameValidationMessage();
  }

  async saveProperty(): Promise<void> {
    await this.page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(this.page.getByText('Property saved')).toBeVisible({ timeout: 15000 });
  }

  async cancelPropertyForm(): Promise<void> {
    await this.page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(this.page.getByText('Configure Property')).toHaveCount(0);
  }

  async verifyPropertyListed(p: BlockPropertyData): Promise<void> {
    const row = this.page.locator('button', { hasText: p.displayName }).filter({ hasText: 'Type: String' });
    await expect(row.first(), `property "${p.displayName}" listed`).toBeVisible({ timeout: 15000 });
  }

  /** Opens a saved property and checks name / required / display name round-trip. */
  async verifyPropertySaved(p: BlockPropertyData): Promise<void> {
    await this.page.locator('button', { hasText: p.displayName }).filter({ hasText: 'Type: String' }).first().click();
    await expect(this.propertyNameInput()).toHaveValue(p.name);
    await expect(this.page.locator('#property-details-displayName')).toHaveValue(p.displayName);
    const box = this.page.getByLabel('Value must be entered');
    if (p.required) await expect(box).toBeChecked();
    else await expect(box).not.toBeChecked();
    await this.cancelPropertyForm();
  }

  async hasProperty(displayName: string): Promise<boolean> {
    return (await this.page.locator('button', { hasText: displayName }).filter({ hasText: 'Type: ' }).count()) > 0;
  }

  /** Adds the configured properties that the type does not have yet (idempotent). */
  async ensureProperties(props: BlockPropertyData[]): Promise<string[]> {
    const added: string[] = [];
    for (const p of props) {
      if (await this.hasProperty(p.displayName)) continue;
      await this.addTextProperty(p);
      added.push(p.name);
    }
    return added;
  }

  // ---------- Frontend ----------

  /**
   * A block type created in the CMS admin UI has NO view template in the site code ("From code: No"), so the
   * published page renders only the generic block wrapper `div.block.blockdata` (verified live: empty, no text).
   * This asserts what IS observable: every page returns 200 and carries exactly one rendered block wrapper.
   */
  async verifyBlockWrapperOnPages(pageNames: string[]): Promise<void> {
    for (const name of pageNames) {
      const url = CmsContentTypeComponent.publishedUrl(name);
      await expect
        .poll(async () => (await this.page.request.get(url)).status(), { timeout: 60000, message: `${url} should return 200` })
        .toBe(200);
      await this.navigateTo(url);
      await expect(this.page.locator('div.block.blockdata'), `block wrapper on "${name}"`).toHaveCount(1);
    }
  }

  // ---------- Settings tab (edit) ----------

  async openSettingsTab(): Promise<void> {
    await this.page.getByText('Settings', { exact: true }).last().click();
    await expect(this.page).toHaveURL(/edit-content-type\/\d+\/settings/);
    await expect(this.page.getByText('Delete Content Type').first()).toBeVisible();
  }

  settingsDescription = () => this.page.locator('textarea:visible').first();
  settingsDisplayName = () => this.page.locator('input[name="Display name"], input[id="Display name"]');
  settingsName = () => this.page.locator('input[name="Name"], input[id="Name"]');

  async saveSettings(): Promise<void> {
    await this.page.getByRole('button', { name: 'Save', exact: true }).click();
  }

  // ---------- Delete (cleanup only) ----------

  /** Deletes an automation-owned content type via Settings -> Delete Content Type. Refuses any other name. */
  async deleteContentType(name: string, displayName: string): Promise<void> {
    if (!CmsContentTypeComponent.DELETABLE_TYPES.test(name)) {
      throw new Error(`Refusing to delete content type "${name}": only automation-owned types may be deleted.`);
    }
    await this.openContentType(displayName);
    await this.openSettingsTab();
    await expect(this.page.getByText(`This will permanently remove '${name}' content type`)).toBeVisible();
    await this.page.getByRole('button', { name: 'Delete Content Type' }).click();
    const confirm = this.page.getByRole('button', { name: /^(Delete|Yes|OK|Confirm)/ }).last();
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await this.verifyTypeNotListed(displayName);
  }

  /** Inactive (cleanup is disabled): would remove types created by this instance. Never throws. */
  async cleanupCreatedContentTypes(): Promise<{ deleted: string[]; leftovers: string[] }> {
    const deleted: string[] = [];
    const leftovers: string[] = [];
    for (const name of this.createdContentTypes) {
      if (!CmsContentTypeComponent.cleanupEnabled) {
        leftovers.push(name);
        continue;
      }
      try {
        await this.deleteContentType(name, this.createdTypeDisplay.get(name) ?? name);
        deleted.push(name);
      } catch {
        leftovers.push(name);
      }
    }
    return { deleted, leftovers };
  }
}
