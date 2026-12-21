import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import { ComponentFactory, COMPONENT_KINDS, PageFactory, AssetFactory, Seed, INVALID_PAGE_NAME_CASES } from '../../../data/factory';

// Pure unit tests: no browser, no CMS. They guard the Test Data Factory contract the CMS specs rely on.
test.describe('Test Data Factory @DataFactory', () => {
  test('DF01: valid() builds a complete spec for every component kind', () => {
    for (const kind of COMPONENT_KINDS) {
      const spec = ComponentFactory.valid(kind, { name: `QA-Auto-x-${kind}`, token: 'T1' });
      expect(spec.name).toBe(`QA-Auto-x-${kind}`);
      expect(spec.fields.length, kind).toBeGreaterThan(0);
      for (const label of ComponentFactory.required(kind)) expect(spec.fields.some((f) => f.label === label), `${kind}:${label}`).toBe(true);
      expect(JSON.stringify(spec), 'no unresolved token').not.toContain('{token}');
    }
  });

  test('DF02: design (Figma snapshot) text overrides catalogue text; useDesign:false keeps the catalogue', () => {
    const withDesign = ComponentFactory.valid('jumbotron', { name: 'n', token: 'T' });
    const without = ComponentFactory.valid('jumbotron', { name: 'n', token: 'T', useDesign: false });
    expect(withDesign.fields.find((f) => f.label === 'Large heading')!.value).toBe('Welcome to Our Website');
    expect(without.fields.find((f) => f.label === 'Large heading')!.value).toContain('QA Hero Heading T');
  });

  test('DF03: updated() changes every text field and the old value is not contained in the new one', () => {
    const spec = ComponentFactory.valid('teaser-text', { name: 'n', token: 'T' });
    const u = ComponentFactory.updated(spec, 'U');
    expect(u.changes.length).toBeGreaterThan(0);
    for (const c of u.changes) {
      expect(c.to).not.toContain(c.from);
      expect(u.spec.fields.find((f) => f.label === c.label)!.value).toBe(c.to);
    }
    expect(u.spec.fields.find((f) => f.kind === 'image')!.value).toBe(spec.fields.find((f) => f.kind === 'image')!.value);
  });

  test('DF04: invalid() yields one case per required field, each omitting exactly that field', () => {
    for (const kind of COMPONENT_KINDS) {
      const cases = ComponentFactory.invalid(kind, 'n');
      expect(cases.map((c) => c.omit)).toEqual(ComponentFactory.required(kind));
    }
  });

  test('DF05: seeded random data is reproducible for a seed and differs per salt', () => {
    const a = Seed.words(Seed.rng('x'), 5);
    expect(Seed.words(Seed.rng('x'), 5)).toBe(a);
    expect(Seed.words(Seed.rng('y'), 5)).not.toBe(a);
    expect(Seed.label).toMatch(/^TEST_DATA_SEED=\d+$/);
    expect(ComponentFactory.random('editorial', { name: 'n' }).fields[0].value).toMatch(/^QA [a-z ]+ [A-Z0-9]+$/);
  });

  test('DF06: pages and assets: valid / invalid / updated / unique names', () => {
    const page = PageFactory.valid({ token: 'T' });
    expect(page.pageType).toBe('Standard Page');
    expect(page.name).toMatch(/^QA-Auto-\d+$/);
    const u = PageFactory.updated(page, 'U');
    expect(u.to).not.toContain(u.from);
    expect(PageFactory.valid({ body: '' }).fields).toEqual([]);
    expect(INVALID_PAGE_NAME_CASES.map((c) => c.id)).toEqual(['empty', 'whitespace']);
    expect(AssetFactory.folderName()).toMatch(/^QA-Auto-folder-\d+$/);
    expect(AssetFactory.fixturePath).toMatch(/qa-auto-asset\.png$/);
  });

  test('DF07: upload cases build real temp files with the observed expected outcomes', () => {
    expect(AssetFactory.UPLOAD_CASES.map((c) => `${c.id}:${c.expected}`)).toEqual([
      'text-file:Uploaded', 'empty-file:Uploaded', 'fake-image:Uploaded', 'oversized:Failed',
    ]);
    const small = AssetFactory.buildUploadFile(AssetFactory.UPLOAD_CASES[0]);
    expect(small.fileName).toMatch(/^QA-Auto-\d+-note\.txt$/);
    expect(small.sizeBytes).toBe(12);
    expect(fs.existsSync(small.filePath)).toBe(true);
    fs.rmSync(small.filePath, { force: true });
  });
});
