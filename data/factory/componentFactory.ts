import { CmsComponentSpec, CmsFieldValue } from '../../components/optimizely/cmsAuthoringComponent';
import { FigmaContentProvider } from '../../helpers/figma/figmaContentProvider';
import { CMS_COMPONENT_VARIATIONS, buildComponentSpec, runToken } from '../cmsComponentVariations';
import { Seed } from './seed';

/** Components the factory can build. Values are CMS_COMPONENT_VARIATIONS ids. */
export const COMPONENT_KINDS = ['editorial', 'teaser-text', 'jumbotron', 'button-link'] as const;
export type ComponentKind = (typeof COMPONENT_KINDS)[number];

export interface FieldChange {
  label: string;
  from: string;
  to: string;
}

const TEXT_KINDS = new Set(['text', 'textarea', 'richtext']);

/**
 * Test Data Factory for CMS components. One place for reusable valid / invalid / updated data:
 *  - valid():    full spec; text values come from the design snapshot (Figma) when available, else the catalogue.
 *  - required(): labels the CMS marks mandatory (negative tests omit them).
 *  - updated():  a modified copy (text fields only) plus the list of changes, for modify-and-revalidate tests.
 */
export class ComponentFactory {
  static variation(kind: ComponentKind) {
    const v = CMS_COMPONENT_VARIATIONS.find((c) => c.id === kind);
    if (!v) throw new Error(`Unknown component kind "${kind}"`);
    return v;
  }

  static valid(
    kind: ComponentKind,
    opts: { name: string; token?: string; useDesign?: boolean; overrides?: Record<string, string> }
  ): CmsComponentSpec {
    const token = opts.token ?? runToken();
    const spec = buildComponentSpec(ComponentFactory.variation(kind), opts.name, token);
    const design = opts.useDesign === false ? {} : FigmaContentProvider.contentFor(kind);
    spec.fields = spec.fields.map((f) => {
      const value = opts.overrides?.[f.label] ?? (TEXT_KINDS.has(f.kind) ? design[f.label] : undefined);
      return value ? { ...f, value } : f;
    });
    return spec;
  }

  /** Same as valid() but every text field gets seeded random words (replay with TEST_DATA_SEED). */
  static random(kind: ComponentKind, opts: { name: string }): CmsComponentSpec {
    const spec = ComponentFactory.valid(kind, { name: opts.name, useDesign: false });
    const rng = Seed.rng(kind);
    spec.fields = spec.fields.map((f) => (TEXT_KINDS.has(f.kind) ? { ...f, value: `QA ${Seed.words(rng, 3)} ${runToken()}` } : f));
    return spec;
  }

  /**
   * Negative data: a copy of the valid spec with one REQUIRED property left out. The CMS blocks creation
   * (Create stays unavailable), so the spec's `omit` list is what the authoring helper skips.
   */
  static invalid(kind: ComponentKind, name: string): { spec: CmsComponentSpec; omit: string }[] {
    return ComponentFactory.required(kind).map((omit) => ({ spec: ComponentFactory.valid(kind, { name }), omit }));
  }

  static required(kind: ComponentKind): string[] {
    return ComponentFactory.variation(kind).fields.filter((f) => f.required).map((f) => f.label);
  }

  /** Modified copy of `spec`: every text field gets a new value that does not contain the old one. */
  static updated(spec: CmsComponentSpec, token: string = runToken()): { spec: CmsComponentSpec; fields: CmsFieldValue[]; changes: FieldChange[] } {
    const changes: FieldChange[] = [];
    const fields = spec.fields.map((f) => {
      if (!TEXT_KINDS.has(f.kind)) return f;
      const to = `Revised ${f.label} ${token}`;
      changes.push({ label: f.label, from: f.value, to });
      return { ...f, value: to };
    });
    const changed = fields.filter((f) => changes.some((c) => c.label === f.label));
    return { spec: { ...spec, fields }, fields: changed, changes };
  }
}
