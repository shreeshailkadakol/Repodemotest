import { CmsComponentSpec, CmsFieldValue } from '../components/optimizely/cmsPageComponent';

/**
 * Data-driven catalogue of Optimizely CMS block types ("variations") the framework can author and validate.
 * Adding a variation = adding one entry here; no new code is needed in the page objects or specs.
 *
 * `{token}` in a field value is replaced with a per-run token so every value is unique and the frontend
 * assertions cannot be satisfied by stale content from an earlier run.
 */
export interface CmsComponentVariation {
  /** Short id used in test titles, e.g. 'editorial'. */
  id: string;
  /** Block type card title in the "Create Shared Block" view. */
  type: string;
  target: string;
  fields: CmsFieldValue[];
  /** CSS the block renders with on the published page (from the published HTML). */
  frontendSelector?: string;
  /** false = property names / markup not yet confirmed by live DOM inspection (run playwright-dom-inspection first). */
  verified: boolean;
  /** Tags appended to the test title. */
  tags?: string[];
}

export const CMS_COMPONENT_VARIATIONS: CmsComponentVariation[] = [
  {
    id: 'editorial',
    type: 'Editorial',
    target: 'Large content area',
    fields: [{ label: 'Main body', kind: 'richtext', value: 'QA editorial body {token}' }],
    frontendSelector: 'div.block.editorialblock',
    verified: true,
  },
  {
    id: 'teaser-text',
    type: 'Teaser',
    target: 'Large content area',
    fields: [
      { label: 'Heading', propertyName: 'heading', kind: 'text', value: 'QA Teaser Heading {token}', required: true },
      { label: 'Text', propertyName: 'text', kind: 'textarea', value: 'QA teaser text {token}', required: true },
      { label: 'Image', kind: 'image', value: 'logotype.png', required: true },
    ],
    frontendSelector: 'div.block.teaserblock',
    verified: true,
  },
  {
    // Live "Create Shared Block: Jumbotron" form: required Button text + Button link only (no Sub heading / Heading).
    id: 'jumbotron',
    type: 'Jumbotron',
    target: 'Large content area',
    fields: [
      { label: 'Button text', propertyName: 'buttonText', kind: 'text', value: 'QA Go {token}', required: true },
      { label: 'Button link', kind: 'link', value: 'https://example.com/qa-auto-{token}', required: true },
    ],
    verified: true,
    tags: ['@Link'],
  },
  {
    // Live "Create Shared Block: Button" form: labels are "ButtonText" and "ButtonLink" (both required).
    id: 'button-link',
    type: 'Button',
    target: 'Large content area',
    fields: [
      { label: 'ButtonText', propertyName: 'buttonText', kind: 'text', value: 'QA Button {token}', required: true },
      { label: 'ButtonLink', kind: 'link', value: 'https://example.com/qa-auto-btn-{token}', required: true },
    ],
    verified: true,
    tags: ['@Link'],
  },
];

/** Replaces `{token}` in every field value so the values are unique per run. */
export function resolveFields(fields: CmsFieldValue[], token: string): CmsFieldValue[] {
  return fields.map((f) => ({ ...f, value: f.value.replace(/\{token\}/g, token) }));
}

/** Builds an authorable CmsComponentSpec from a catalogue entry. `name` is the shared-block name. */
export function buildComponentSpec(
  variation: CmsComponentVariation,
  blockName: string,
  token: string,
  overrides: Partial<CmsComponentSpec> = {}
): CmsComponentSpec {
  return {
    type: variation.type,
    target: variation.target,
    name: blockName,
    fields: resolveFields(variation.fields, token),
    frontendSelector: variation.frontendSelector,
    ...overrides,
  };
}

/** Short unique token for field values. */
export function runToken(): string {
  return Date.now().toString(36).toUpperCase();
}

/**
 * Requested "Promotional Banner" theme / layout variations. NONE exist in the current CMS: the block catalogue
 * (docs/optimizely/dom-inspection-optimizely-cms-page.md) has Button, Contact, Page List, Teaser, Editorial,
 * Jumbotron and Testblock only, and Teaser exposes just Heading / Text / Image. They are listed here so the E2E
 * reports them explicitly as unsupported. Flip `supported` only after a live DOM inspection finds a real property.
 */
export const BANNER_VARIATIONS: { id: string; label: string; supported: boolean; reason: string }[] = [
  { id: 'light', label: 'Light Theme', supported: false, reason: 'No theme property on any block type' },
  { id: 'dark', label: 'Dark Theme', supported: false, reason: 'No theme property on any block type' },
  { id: 'image-left', label: 'Image Left', supported: false, reason: 'No image-position property on any block type' },
];
