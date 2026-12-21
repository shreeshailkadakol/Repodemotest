import { Page, Browser, BrowserContext, expect } from '@playwright/test';
import { CmsAuthoringComponent, CmsComponentSpec, CmsFieldValue, CmsPageSpec } from './cmsAuthoringComponent';
import { CmsSharedBlockComponent } from './cmsSharedBlockComponent';
import { CMS_COMPONENT_VARIATIONS, HeroBannerData } from '../../data/cmsComponentVariations';

/**
 * Hero Banner authoring, as a standalone block or inline on a page. The Hero Banner is the CMS Jumbotron block (image, large heading,
 * small heading, button text, button link). Reuses shared-block creation, editing and publishing from the base
 * classes; this class only adds the Hero Banner data mapping.
 */
export class CmsHeroBannerComponent extends CmsSharedBlockComponent {
  constructor(page: Page, browser: Browser, context: BrowserContext) {
    super(page, browser, context);
  }

  /** Published markup of the Hero Banner wrapper (verified live). */
  static readonly WRAPPER = 'div.block.jumbotronblock';

  /** Maps the factory data onto the Jumbotron catalogue entry, so field names are never duplicated here. */
  static buildSpec(data: HeroBannerData, token: string): CmsComponentSpec {
    const jumbotron = CMS_COMPONENT_VARIATIONS.find((v) => v.id === 'jumbotron')!;
    const value = (propertyName: string | undefined, kind?: string): string => {
      const map: Record<string, string> = {
        heading: data.heading,
        subHeading: data.description,
        buttonText: data.ctaText,
      };
      if (kind === 'link') return data.ctaUrl;
      if (kind === 'image') return data.imageFile;
      return map[propertyName ?? ''] ?? '';
    };
    return {
      type: jumbotron.type,
      target: jumbotron.target,
      name: `${data.componentName} ${token}`,
      frontendSelector: CmsHeroBannerComponent.WRAPPER,
      // afterCreate comes from the catalogue: required fields go on the create form, the rest in the block editor.
      fields: jumbotron.fields.map((f) => ({ ...f, value: value(f.propertyName, f.kind) })),
    };
  }

  /** Revised heading / description / CTA text for the modify step; image and CTA URL stay as authored. */
  static updatedData(data: HeroBannerData, token: string): HeroBannerData {
    return {
      ...data,
      heading: `Updated ${data.heading} ${token}`,
      description: `Updated: ${data.description} ${token}`,
      ctaText: `${data.ctaText} Today ${token}`,
    };
  }

  /** Text fields of the spec (the image is chosen in a picker and has no readable saved value). */
  static textFields(component: CmsComponentSpec): CmsFieldValue[] {
    return component.fields.filter((f) => f.kind !== 'image');
  }

  /** Creates the Hero Banner as a standalone shared block, publishes it, and reads the saved fields back. */
  async authorHeroBanner(component: CmsComponentSpec): Promise<void> {
    await this.openEditView({ reset: true });
    await this.createSharedBlock(component);
    // createSharedBlock leaves the published block open in the editor: read the saved fields back from it.
    for (const f of CmsHeroBannerComponent.textFields(component)) await this.verifyFieldSaved(f);
  }

  /** Edits heading, description and CTA text of the block open in the editor (as left by authorHeroBanner), reads each back, and republishes it. */
  async modifyHeroBanner(componentName: string, updated: HeroBannerData): Promise<void> {
    const editable = ['heading', 'subHeading', 'buttonText'];
    const fields = CmsHeroBannerComponent.buildSpec(updated, '').fields.filter((f) => editable.includes(f.propertyName ?? ''));
    expect(fields, 'editable Hero Banner fields found in the catalogue').toHaveLength(editable.length);
    await this.configureOpenBlock(componentName, fields);
    await this.publish();
    await this.verifyPublishedInCms();
  }

  // ---------- Page flow: create page, author Hero Banner inline, publish, validate on the frontend ----------

  /** Page spec with the Hero Banner as an inline block (all fields are set on the create form). */
  static buildPageSpec(data: HeroBannerData, token: string): { page: CmsPageSpec; component: CmsComponentSpec } {
    const block = CmsHeroBannerComponent.buildSpec(data, token);
    const component: CmsComponentSpec = { ...block, fields: block.fields.map((f) => ({ ...f, afterCreate: false })) };
    return { page: { pageType: 'Standard Page', name: `${data.pageName} ${token}`, fields: [], components: [component] }, component };
  }

  /** Create the page under Start and author the Hero Banner in its content area; verifies it is attached. */
  async authorHeroBannerPage(spec: CmsPageSpec): Promise<void> {
    await this.openEditView({ reset: true });
    await this.authorPage(spec);
    await this.verifyComponentInArea(spec.components[0]);
  }

  /**
   * Opens the published page and validates the Hero Banner: visible, heading, description, CTA text + href, hero image
   * loads (served 200 as an image), the CTA navigates to its target, and the page raised no console errors or failed
   * same-origin requests.
   */
  async verifyHeroBannerOnFrontend(pageName: string, data: HeroBannerData): Promise<void> {
    const errors: string[] = [];
    this.page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`));
    this.page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    this.page.on('response', (r) => {
      if (r.status() >= 400 && new URL(r.url()).origin === new URL(this.page.url() || r.url()).origin) {
        errors.push(`${r.status()} ${r.url()}`);
      }
    });

    const url = CmsAuthoringComponent.publishedUrl(pageName);
    await expect
      .poll(async () => (await this.page.request.get(url)).status(), { timeout: 60000, message: `${url} should return 200` })
      .toBe(200);
    await this.navigateTo(url);
    // After a publish the site may serve cached output briefly: reload until the expected heading is rendered.
    await expect
      .poll(
        async () => {
          const text = await this.page.locator(CmsHeroBannerComponent.WRAPPER).first().locator('h1').textContent({ timeout: 5000 }).catch(() => null);
          if (text?.trim() !== data.heading) await this.page.reload({ waitUntil: 'domcontentloaded' });
          return text?.trim();
        },
        { timeout: 60000, message: `Hero Banner heading should become "${data.heading}"` }
      )
      .toBe(data.heading);
    await expect(this.page.locator('h1').first(), 'page title').toContainText(pageName, { ignoreCase: true });

    const banner = this.page.locator(CmsHeroBannerComponent.WRAPPER).first();
    await expect(banner, 'Hero Banner is visible').toBeVisible();
    // textContent: the site's CSS may upper-case the visible text
    await expect(banner.locator('h1')).toHaveText(data.heading);
    await expect(banner.locator('p')).toHaveText(data.description);
    const cta = banner.locator('a.btn').first();
    await expect(cta, 'CTA button text').toHaveText(data.ctaText);
    await expect(cta, 'CTA points to the authored URL').toHaveAttribute('href', data.ctaUrl);

    const html = await banner.evaluate((el) => el.outerHTML);
    const imageUrl = /background-image:\s*url\(['"]?([^'")]+)/i.exec(html)?.[1];
    expect(imageUrl, 'hero image is set as the banner background').toBeTruthy();
    expect(imageUrl!.toLowerCase()).toContain(data.imageFile.replace(/\.[a-z0-9]+$/i, '').toLowerCase());
    const served = await this.page.request.get(new URL(imageUrl!, this.page.url()).toString());
    expect(served.status(), `GET ${imageUrl}`).toBe(200);
    expect(served.headers()['content-type'] ?? '', 'hero image content type').toContain('image/');

    expect(errors, `unexpected rendering errors:\n${errors.join('\n')}`).toEqual([]);

    // Button navigation: clicking the CTA leaves the page for the authored target.
    await Promise.all([this.page.waitForURL((u) => u.pathname.replace(/\/$/, '') === data.ctaUrl.replace(/\/$/, '')), cta.click()]);
    expect(new URL(this.page.url()).pathname.replace(/\/$/, ''), 'CTA navigated to its target').toBe(data.ctaUrl.replace(/\/$/, ''));
  }

  /** Edits the Hero Banner block placed on the page (heading, description, CTA text), reads each back, republishes it. */
  async modifyHeroBannerOnPage(pageName: string, componentName: string, updated: HeroBannerData): Promise<void> {
    const editable = ['heading', 'subHeading', 'buttonText'];
    const fields = CmsHeroBannerComponent.buildSpec(updated, '').fields.filter((f) => editable.includes(f.propertyName ?? ''));
    expect(fields, 'editable Hero Banner fields found in the catalogue').toHaveLength(editable.length);
    await this.openEditView();
    await this.waitSmart({
      css: `.content-info-name span.title[title="${pageName}"]`,
      xpath: `//span[contains(@class,"title")][@title="${pageName}"]`,
      description: `editor header for page "${pageName}"`,
    });
    const row = this.page.locator('.dijitTreeRow', { hasText: componentName }).first();
    await expect(row, `Hero Banner "${componentName}" in the content area`).toBeVisible({ timeout: 30000 });
    await row.hover();
    await row.locator('.epi-iconContextMenu').click();
    await this.page.locator('.dijitMenuItem:visible', { hasText: /^\s*Edit\s*\+?\s*$/ }).first().click();
    await this.configureOpenBlock(componentName, fields);
    await this.publish();
    await this.verifyPublishedInCms();
  }
}
