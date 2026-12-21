import { test, expect } from '@playwright/test';
import { CmsContentTypeComponent } from '../../../components/optimizely/cmsContentTypeComponent';
import { CmsComponentSpec, CmsPageSpec } from '../../../components/optimizely/cmsAuthoringComponent';
import { OptimizelyLoginComponent } from '../../../components/optimizely/optimizelyLoginComponent';
import {
  INVALID_NAME_CASES,
  INVALID_PROPERTY_NAME_CASES,
  NAME_MAX_LENGTH,
  SIGNOUT_BUTTON,
  VALID_NAME_CASES,
  signoutBlockInstance,
  throwawayTypeName,
} from '../../../data/cmsBlockTypes';
import { runToken } from '../../../data/cmsComponentVariations';
import { attachSpec, finishCmsTest, openCmsEditView } from '../../../helpers/utils/cmsSession';

// Block TYPES are schema: they are created in the QA/sandbox CMS and RETAINED (never touching other types).
// Created content types are always retained (cleanup is disabled).
test.use({ viewport: { width: 1920, height: 1080 } });

const T = SIGNOUT_BUTTON;

test.describe('Optimizely CMS block type "Signout Button" @CmsBlockType', () => {
  // One shared content type (idempotently created by the first test that needs it): no parallel create races.
  test.describe.configure({ mode: 'serial' });
  let cms: CmsContentTypeComponent | undefined;

  test.beforeEach(async ({ page, browser, context }) => {
    cms = await openCmsEditView(CmsContentTypeComponent, page, browser, context);
  });

  test.afterEach(async ({ page }, testInfo) => {
    await finishCmsTest(cms, page, testInfo); // pages, blocks, assets, folders, then content types
  });

  // ---------------------------------------------------------------- positive

  test('TC-BT01: Dashboard -> Content Types -> Create New -> Block Type opens the creation form @Functional', async () => {
    await test.step('Content Types page opens after login', async () => {
      await cms!.openContentTypes();
      await cms!.verifyContentTypesPage();
    });
    await test.step('Create New... is accessible and offers Block Type', async () => {
      await cms!.openCreateNewMenu();
      await cms!.verifyCreateNewMenu();
    });
    await test.step('Block Type is selectable and the form displays', async () => {
      await cms!.selectBlockType();
      await cms!.verifyCreateBlockTypeForm();
    });
    await test.step('Close the form without creating anything', () => cms!.cancelCreate());
  });

  test('TC-BT02: create "Signout Button", it is listed as a Block type and can be reopened @Functional', async ({}, testInfo) => {
    test.setTimeout(240000);
    await attachSpec(testInfo, 'block-type', T);
    await cms!.openContentTypes();
    const existed = await cms!.hasType(T.displayName);
    if (existed) {
      testInfo.annotations.push({
        type: 'info',
        description: `"${T.displayName}" already existed from an earlier retained run; the create step is verified by TC-BT02 only on a clean CMS (cleanup is disabled, so it is not reset).`,
      });
    } else {
      await test.step('Create with valid Name, Display name and Description', () => cms!.createBlockType(T));
    }
    await test.step('Appears in the Content Types list as a Block', () => cms!.verifyTypeListed(T.displayName, 'Block'));
    await test.step('Can be opened again', async () => {
      await cms!.openContentType(T.displayName);
      await cms!.openSettingsTab();
      await expect(cms!.settingsName()).toHaveValue(T.name);
      await expect(cms!.settingsDisplayName()).toHaveValue(T.displayName);
    });
  });

  test('TC-BT03: configure the properties of "Signout Button" and verify they persist @Functional', async ({}, testInfo) => {
    test.setTimeout(300000);
    await cms!.ensureBlockType(T);
    await cms!.openContentType(T.displayName);
    const added = await cms!.ensureProperties(T.properties);
    testInfo.annotations.push({ type: 'properties-added', description: added.join(', ') || 'none (already present)' });
    await cms!.openContentType(T.displayName); // reload from the server
    for (const p of T.properties) {
      await test.step(`Property ${p.name} is listed and saved as configured`, async () => {
        await cms!.verifyPropertyListed(p);
        await cms!.verifyPropertySaved(p);
      });
    }
  });

  test('TC-BT04: edit "Signout Button" (description) and the change persists @Functional', async () => {
    test.setTimeout(240000);
    await cms!.ensureBlockType(T);
    const text = `${T.description} (edited ${runToken()})`;
    await cms!.openContentType(T.displayName);
    await cms!.openSettingsTab();
    await cms!.settingsDescription().fill(text);
    await cms!.saveSettings();
    await cms!.openContentType(T.displayName);
    await cms!.openSettingsTab();
    await expect(cms!.settingsDescription()).toHaveValue(text);
    // restore the baseline description so the type stays tidy
    await cms!.settingsDescription().fill(T.description);
    await cms!.saveSettings();
  });

  // ---------------------------------------------------------------- negative (rules observed on the live form)

  for (const c of INVALID_NAME_CASES) {
    test(`TC-BT10-${c.id}: ${c.title} is rejected @Negative`, async () => {
      await cms!.openContentTypes();
      await cms!.openCreateBlockTypeDialog();
      await cms!.fillBlockTypeForm({ name: c.value, displayName: T.displayName });
      expect(await cms!.isCreateEnabled(), 'Create must stay disabled').toBe(false);
      if (c.message) await expect.poll(() => cms!.nameValidationMessage()).toMatch(c.message);
      await cms!.cancelCreate();
    });
  }

  test(`TC-BT11: a name longer than ${NAME_MAX_LENGTH} characters is cut at the limit (no error is shown) @Negative`, async () => {
    await cms!.openContentTypes();
    await cms!.openCreateBlockTypeDialog();
    await cms!.fillBlockTypeForm({ name: 'A'.repeat(NAME_MAX_LENGTH + 45) });
    await expect(cms!.nameField).toHaveValue('A'.repeat(NAME_MAX_LENGTH));
    expect(await cms!.nameValidationMessage()).toBe('');
    await cms!.cancelCreate();
  });

  for (const c of VALID_NAME_CASES) {
    test(`TC-BT11-${c.id}: ${c.title} is accepted by the form (not submitted) @Functional`, async () => {
      await cms!.openContentTypes();
      await cms!.openCreateBlockTypeDialog();
      await cms!.fillBlockTypeForm({ name: c.value });
      expect(await cms!.isCreateEnabled()).toBe(true);
      expect(await cms!.nameValidationMessage()).toBe('');
      await cms!.cancelCreate();
    });
  }

  test('TC-BT12: a duplicate name is rejected by the server and no second type is created @Negative', async () => {
    test.setTimeout(240000);
    await cms!.ensureBlockType(T);
    await cms!.openContentTypes();
    await cms!.openCreateBlockTypeDialog();
    await cms!.fillBlockTypeForm({ name: T.name, displayName: 'Signout Button duplicate attempt' });
    // The CMS does not flag duplicates while typing: the rejection happens on Create.
    expect(await cms!.isCreateEnabled()).toBe(true);
    await cms!.submitCreate();
    await expect(cms!.serverError()).toBeVisible({ timeout: 15000 });
    await cms!.verifyTypeNotListed('Signout Button duplicate attempt');
  });

  test('TC-BT13: missing mandatory Name (only Display name and Description filled) cannot be created @Negative', async () => {
    await cms!.openContentTypes();
    await cms!.openCreateBlockTypeDialog();
    await cms!.fillBlockTypeForm({ displayName: T.displayName, description: T.description });
    expect(await cms!.isCreateEnabled()).toBe(false);
    await cms!.cancelCreate();
  });

  test('TC-BT14: invalid property configuration is blocked @Negative', async () => {
    test.setTimeout(300000);
    await cms!.ensureBlockType(T);
    await cms!.openContentType(T.displayName);
    await test.step('Text property without Name and Text Type cannot be saved', async () => {
      await cms!.openAddPropertyForm();
      expect(await cms!.propertySaveEnabled()).toBe(false);
      await cms!.cancelPropertyForm();
    });
    for (const c of INVALID_PROPERTY_NAME_CASES) {
      await test.step(`${c.title} is rejected`, async () => {
        await cms!.openAddPropertyForm();
        await cms!.fillPropertyForm({ textType: 'String (<= 255)', name: c.value });
        expect(await cms!.propertySaveEnabled(), 'Save must stay disabled').toBe(false);
        if (c.message) await expect.poll(() => cms!.propertyNameMessage()).toMatch(c.message);
        await cms!.cancelPropertyForm();
      });
    }
  });

  test('TC-BT15: cancelling the creation creates nothing @Negative', async () => {
    const name = throwawayTypeName();
    await cms!.openContentTypes();
    await cms!.openCreateBlockTypeDialog();
    await cms!.fillBlockTypeForm({ name, displayName: name, description: 'cancelled by automation' });
    expect(await cms!.isCreateEnabled()).toBe(true);
    await cms!.cancelCreate();
    await cms!.verifyTypeNotListed(name);
  });

  // The environment's restricted account is not configured here, so this is declared (not faked) until
  // OPTIMIZELY_CMS_RESTRICTED_USERNAME / _PASSWORD point at a non-admin editor account.
  const restricted = process.env.OPTIMIZELY_CMS_RESTRICTED_USERNAME && process.env.OPTIMIZELY_CMS_RESTRICTED_PASSWORD;
  (restricted ? test : test.skip)(
    'TC-BT16: a user without admin rights cannot create a block type @Security @Negative',
    async ({ browser }) => {
      const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1920, height: 1080 } });
      const page = await context.newPage();
      try {
        const login = new OptimizelyLoginComponent(page, browser, context);
        await login.navigateToComponent();
        await login.login(process.env.OPTIMIZELY_CMS_RESTRICTED_USERNAME!, process.env.OPTIMIZELY_CMS_RESTRICTED_PASSWORD!);
        await page.goto(CmsContentTypeComponent.contentTypesUrl);
        await expect(page.getByRole('button', { name: /^Create New\.\.\.$/ })).toHaveCount(0, { timeout: 30000 });
      } finally {
        await context.close();
      }
    }
  );

  // ---------------------------------------------------------------- shared block instance of the new type

  test('TC-BT20: shared "Signout Button" block created, published, reused on two pages and edited once @Functional', async ({}, testInfo) => {
    test.setTimeout(900000);
    await cms!.ensureBlockType(T);
    await cms!.openEditView({ reset: true }); // leave the Settings admin and return to the editor

    const token = runToken();
    const data = signoutBlockInstance(token);
    const base = CmsContentTypeComponent.uniqueName();
    const blockName = `${base}-signout`;
    const block: CmsComponentSpec = {
      type: T.displayName,
      target: 'Large content area',
      name: blockName,
      fields: [
        { label: 'Button text', propertyName: 'buttonText', kind: 'text', value: data.buttonText, required: true },
        { label: 'Button URL', propertyName: 'buttonUrl', kind: 'text', value: data.buttonUrl, afterCreate: true },
      ],
    };
    const pageNames = [`${base}-pageA`, `${base}-pageB`];
    await attachSpec(testInfo, 'signout-shared-block', { block, pageNames, data });

    await test.step('Create the shared block instance, populate the required field and publish', () =>
      cms!.createSharedBlock(block));

    for (const name of pageNames) {
      await test.step(`Add the same block to page ${name}`, async () => {
        await cms!.openEditView({ reset: true });
        const spec: CmsPageSpec = { pageType: 'Standard Page', name, fields: [], components: [] };
        await cms!.createPage(spec.name, spec.pageType);
        await cms!.addSharedBlockToPage(block.target, blockName);
        await cms!.publish();
        await cms!.verifyPublishedInCms();
      });
    }

    await test.step('The block is displayed in the editor content area of the last page', () =>
      cms!.verifyComponentInArea(block));

    await test.step('Edit the shared block once and publish', async () => {
      await cms!.openEditView();
      await cms!.updateSharedBlock(blockName, { ...block.fields[0], value: data.updatedButtonText });
    });

    await test.step('Both published pages render the block container (one instance each)', () =>
      cms!.verifyBlockWrapperOnPages(pageNames));
    testInfo.annotations.push({
      type: 'finding',
      description:
        'A block type created in the CMS admin has no view template, so the published page renders an empty div.block.blockdata: the Button text is saved and published in the CMS but not displayed on the frontend. A developer-supplied view is needed for visible output.',
    });
  });
});
