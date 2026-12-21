import { CmsComponentSpec, CmsFieldValue } from '../components/optimizely/cmsAuthoringComponent';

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
    // Hero Banner. Live Jumbotron: required Button text + Button link on the create form; Image, Large heading and
    // Small heading are optional and are set in the block editor after creation (afterCreate).
    id: 'jumbotron',
    type: 'Jumbotron',
    target: 'Large content area',
    fields: [
      { label: 'Button text', propertyName: 'buttonText', kind: 'text', value: 'QA Go {token}', required: true },
      { label: 'Button link', kind: 'link', value: 'https://example.com/qa-auto-{token}', required: true },
      { label: 'Large heading', propertyName: 'heading', kind: 'text', value: 'QA Hero Heading {token}', afterCreate: true },
      { label: 'Small heading', propertyName: 'subHeading', kind: 'textarea', value: 'QA hero description {token}', afterCreate: true },
      { label: 'Image', kind: 'image', value: 'logotype.png', afterCreate: true },
    ],
    frontendSelector: 'div.block.jumbotronblock',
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
 * Display options a content-area item can be shown as (live: item menu "Display As"). The published wrapper carries
 * the option as a CSS class, e.g. `div.block.narrow.teaserblock`. This is the only per-instance variation the CMS
 * offers: it changes the usage on one page, never the shared block.
 */
export const DISPLAY_VARIATIONS: { option: 'Full' | 'Wide' | 'Half' | 'Narrow'; cssClass: string }[] = [
  { option: 'Full', cssClass: 'full' },
  { option: 'Wide', cssClass: 'wide' },
  { option: 'Half', cssClass: 'half' },
  { option: 'Narrow', cssClass: 'narrow' },
];

/**
 * Variations requested by name vs what the current CMS implements (verified against the live block catalogue:
 * Button, Contact, Page List, Teaser, Editorial, Jumbotron, Testblock). `catalogueId` points at the supported
 * block that covers the request; entries without one are reported as unsupported (never invented).
 */
export interface RequestedVariation {
  family: 'Banner' | 'Card' | 'Text';
  name: string;
  /** CMS_COMPONENT_VARIATIONS id that implements it, if any. */
  catalogueId?: string;
  /** Why it is unsupported / how the mapping is meant. */
  note: string;
}

export const REQUESTED_VARIATIONS: RequestedVariation[] = [
  { family: 'Banner', name: 'Hero Banner', catalogueId: 'jumbotron', note: 'Jumbotron block: image, heading, description, CTA' },
  { family: 'Banner', name: 'Text-Only Banner', note: 'No block type: Jumbotron has no text-only mode' },
  { family: 'Banner', name: 'Promotional Banner', note: 'No block type or property' },
  { family: 'Card', name: 'Horizontal Card', note: 'No layout property; Teaser only has display options Full/Wide/Half/Narrow' },
  { family: 'Card', name: 'Vertical Card', note: 'No layout property; Teaser only has display options Full/Wide/Half/Narrow' },
  { family: 'Card', name: 'Featured Card', note: 'No featured property on Teaser' },
  { family: 'Text', name: 'Plain Text', note: 'Editorial is rich text only; no plain-text block' },
  { family: 'Text', name: 'Rich Text', catalogueId: 'editorial', note: 'Editorial block (TinyMCE rich text)' },
  { family: 'Text', name: 'Two-Column Text', note: 'No column property on Editorial' },
];

/**
 * Hero Banner sample data (test data factory). Names are suffixed with a per-run token and prefixed "QA-Auto" so
 * every run is unique and automation cleanup can recognise it. Field names follow the live Jumbotron block.
 */
export const HERO_BANNER_DATA = {
  pageName: 'QA-Auto Playwright Hero Banner Test Page',
  componentName: 'QA-Auto Automation Hero Banner',
  heading: 'Welcome to Our Website',
  description: 'Explore our latest products and services',
  ctaText: 'Explore Now',
  ctaUrl: '/products',
  /** Existing asset in the CMS library (Media > For All Applications). */
  imageFile: 'logotype.png',
  /**
   * Requested "Image Right" layout. The Jumbotron has no layout/position property (live editor: Image, Image
   * description, Large heading, Small heading, Button text, Button link), so it cannot be configured.
   */
  requestedVariation: { name: 'Image Right', supported: false, reason: 'Jumbotron has no image-position / layout property' },
};

export type HeroBannerData = typeof HERO_BANNER_DATA;
