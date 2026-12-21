import { CmsComponentSpec, CmsFieldValue, CmsPageSpec } from '../../components/optimizely/cmsAuthoringComponent';
import { CmsPageComponent } from '../../components/optimizely/cmsPageComponent';
import { runToken } from '../cmsComponentVariations';
import { Seed } from './seed';

/** Page types this CMS offers that the framework authors. Add a new one here, not in specs. */
export const PAGE_TYPES = { standard: 'Standard Page', start: 'Start Page', news: 'News Page' } as const;
export type PageTypeName = (typeof PAGE_TYPES)[keyof typeof PAGE_TYPES];

export const BODY_FIELD_LABEL = 'Main body';

export interface InvalidPageCase {
  id: string;
  title: string;
  name: string;
}

/** Page names the Create dialog rejects (Create stays disabled; verified live in cmsComponents.spec). */
export const INVALID_PAGE_NAME_CASES: InvalidPageCase[] = [
  { id: 'empty', title: 'empty page name', name: '' },
  { id: 'whitespace', title: 'whitespace-only page name', name: '   ' },
];

/** Test Data Factory for pages: valid / invalid / updated / random. */
export class PageFactory {
  /** Standard page with a rich-text body and optional components. Name is QA-Auto-prefixed so cleanup recognises it. */
  static valid(opts: { name?: string; pageType?: PageTypeName; body?: string; components?: CmsComponentSpec[]; token?: string } = {}): CmsPageSpec {
    const token = opts.token ?? runToken();
    const name = opts.name ?? CmsPageComponent.uniqueName();
    const fields: CmsFieldValue[] =
      opts.body === '' ? [] : [{ label: BODY_FIELD_LABEL, kind: 'richtext', value: opts.body ?? `QA body ${token}` }];
    return { pageType: opts.pageType ?? PAGE_TYPES.standard, name, fields, components: opts.components ?? [] };
  }

  /** Same page but with seeded random body text (replay with TEST_DATA_SEED). */
  static random(salt = 'page'): CmsPageSpec {
    return PageFactory.valid({ body: `QA ${Seed.words(Seed.rng(salt), 4)}` });
  }

  static invalid(c: InvalidPageCase, pageType: PageTypeName = PAGE_TYPES.standard): { pageType: PageTypeName; name: string } {
    return { pageType, name: c.name };
  }

  /** Page whose body differs from `spec` (and does not contain the old text). */
  static updated(spec: CmsPageSpec, token: string = runToken()): { spec: CmsPageSpec; from: string; to: string } {
    const body = spec.fields.find((f) => f.label === BODY_FIELD_LABEL);
    const from = body?.value ?? '';
    const to = `Revised body ${token}`;
    const fields = spec.fields.map((f) => (f.label === BODY_FIELD_LABEL ? { ...f, value: to } : f));
    return { spec: { ...spec, fields }, from, to };
  }
}
