import { Page, expect } from '@playwright/test';
import { CmsComponentSpec, CmsFieldValue } from '../../components/optimizely/cmsAuthoringComponent';

const TEXT = new Set(['text', 'textarea', 'richtext']);

/**
 * Validates an authored component on the PUBLISHED page: content, links, images and basic behaviour.
 * Scoped to the component's wrapper (frontendSelector) when it has one, so site chrome cannot satisfy a check.
 * Uses textContent (CSS text-transform changes innerText) and reloads while the site cache catches up.
 */
export class CmsComponentValidator {
  constructor(private readonly page: Page) {}

  private scope(spec: CmsComponentSpec) {
    return spec.frontendSelector ? this.page.locator(spec.frontendSelector).first() : this.page.locator('body');
  }

  private rendered(spec: CmsComponentSpec): CmsFieldValue[] {
    return spec.fields.filter((f) => f.rendersOnFrontend !== false);
  }

  /** Every rendered text value is present in the component; links, image and behaviour are checked afterwards. */
  async verifyRendered(url: string, spec: CmsComponentSpec): Promise<void> {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    const texts = this.rendered(spec).filter((f) => TEXT.has(f.kind));
    await expect
      .poll(
        async () => {
          await this.page.reload({ waitUntil: 'domcontentloaded' });
          const body = (await this.scope(spec).textContent().catch(() => '')) ?? '';
          return texts.filter((f) => !body.includes(f.value)).map((f) => f.label);
        },
        { timeout: 60000, message: `"${spec.name}" (${spec.type}) should show its authored text on ${url}` }
      )
      .toEqual([]);

    for (const f of this.rendered(spec).filter((x) => x.kind === 'link')) await this.verifyLink(spec, f);
    for (const f of this.rendered(spec).filter((x) => x.kind === 'image')) await this.verifyImage(spec, f);
  }

  /** Link renders as an anchor to the authored URL and the target is reachable (same-origin targets: HTTP < 400). */
  private async verifyLink(spec: CmsComponentSpec, f: CmsFieldValue): Promise<void> {
    const a = this.scope(spec).locator(`a[href*="${f.value}"]`).first();
    await expect(a, `link "${f.label}" -> ${f.value}`).toBeVisible();
    const href = (await a.getAttribute('href')) ?? '';
    const target = new URL(href, this.page.url());
    if (target.origin === new URL(this.page.url()).origin) {
      expect((await this.page.request.get(target.toString())).status(), `GET ${target}`).toBeLessThan(400);
    }
  }

  /** Image is served (HTTP 200) whether the block renders <img> or a CSS background. */
  private async verifyImage(spec: CmsComponentSpec, f: CmsFieldValue): Promise<void> {
    const stem = f.value.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
    const html = await this.scope(spec).evaluate((el) => el.outerHTML);
    const src = /background-image:\s*url\(['"]?([^'")]+)/i.exec(html)?.[1] ?? /<img[^>]+src="([^"]+)"/i.exec(html)?.[1];
    expect(src?.toLowerCase(), `image "${f.value}" of "${spec.name}"`).toContain(stem);
    expect((await this.page.request.get(new URL(src!, this.page.url()).toString())).status()).toBe(200);
  }

  /** Superseded values must be gone from the page after a modification. */
  async verifyAbsent(url: string, values: string[]): Promise<void> {
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    const body = (await this.page.locator('body').textContent()) ?? '';
    for (const v of values) expect(body, `old value "${v}" must be gone`).not.toContain(v);
  }
}
