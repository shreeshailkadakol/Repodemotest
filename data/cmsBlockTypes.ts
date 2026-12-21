/**
 * Test Data Factory for Optimizely CMS block types (Settings -> Content Types -> Create New... -> Block Type).
 *
 * Every rule below was OBSERVED on the live CMS dialog (nothing is assumed):
 *  - Name* : must begin with a letter, then letters/digits/underscore only. Space, '-', '@', '#', '!' and a
 *            leading digit are rejected with: "Name" must begin with a letter and only contain alphanumeric
 *            characters (a-z, A-Z, 0-9), and '_'.
 *  - Empty / whitespace-only Name: Create stays disabled; whitespace shows "Name" cannot be empty.
 *  - Max length: the input itself stops at 255 characters (maxlength); there is no error message.
 *  - Duplicate Name: NOT validated client-side; the server rejects on Create with
 *            "The name <Name> is already in use by another content type."
 *  - Display name / Description: optional. "Signout Button" (with a space) is therefore a DISPLAY name; the
 *            technical Name is SignoutButton.
 *  - Property Name uses the same rule; Save is disabled until Name and Text Type are set.
 */

export const NAME_RULE_MESSAGE =
  /must begin with a letter and only contain alphanumeric characters \(a-z, A-Z, 0-9\), and '_'/;
export const NAME_EMPTY_MESSAGE = /"Name" cannot be empty\./;
export const NAME_MAX_LENGTH = 255;

export interface BlockPropertyData {
  /** Technical property name (the input `name` in the block editor). */
  name: string;
  /** Label shown to editors. */
  displayName: string;
  /** Text Type dropdown entry. Only the "Text" property type is automated. */
  textType: 'String (<= 255)' | 'Long string (>255)' | 'XHTML string (>255)';
  required: boolean;
}

export interface BlockTypeData {
  name: string;
  displayName: string;
  description: string;
  properties: BlockPropertyData[];
}

/** The requested block type. Properties are chosen from the options this CMS offers for a Text property. */
export const SIGNOUT_BUTTON: BlockTypeData = {
  name: 'SignoutButton',
  displayName: 'Signout Button',
  description: 'Playwright automation: button that signs the visitor out.',
  properties: [
    { name: 'ButtonText', displayName: 'Button text', textType: 'String (<= 255)', required: true },
    { name: 'ButtonUrl', displayName: 'Button URL', textType: 'String (<= 255)', required: false },
  ],
};

export interface InvalidNameCase {
  id: string;
  title: string;
  value: string;
  /** Observed inline message, or null when the CMS shows none (Create is simply disabled). */
  message: RegExp | null;
}

/** Invalid Name values that the CMS actually rejects (observed). */
export const INVALID_NAME_CASES: InvalidNameCase[] = [
  { id: 'empty', title: 'empty name', value: '', message: null },
  { id: 'whitespace', title: 'whitespace-only name', value: '   ', message: NAME_EMPTY_MESSAGE },
  { id: 'space', title: 'name containing a space', value: 'Signout Button', message: NAME_RULE_MESSAGE },
  { id: 'special', title: 'name with special characters', value: 'Sign@out#Button!', message: NAME_RULE_MESSAGE },
  { id: 'dash', title: 'name with a hyphen', value: 'Signout-Button', message: NAME_RULE_MESSAGE },
  { id: 'digit', title: 'name starting with a digit', value: '1SignoutButton', message: NAME_RULE_MESSAGE },
];

/** Valid names that must be accepted (boundary values). */
export const VALID_NAME_CASES = [
  { id: 'underscore', title: 'letters, digits and underscore', value: 'Signout_Button_2' },
  { id: 'maxlength', title: `exactly ${NAME_MAX_LENGTH} characters`, value: 'A'.repeat(NAME_MAX_LENGTH) },
];

/** Invalid property Name values (same observed rule as the content type Name). */
export const INVALID_PROPERTY_NAME_CASES: InvalidNameCase[] = [
  // Untouched empty field: Save is disabled, the message only appears after a value was typed and cleared.
  { id: 'empty', title: 'empty property name', value: '', message: null },
  { id: 'space', title: 'property name with a space', value: 'Button Text', message: NAME_RULE_MESSAGE },
  { id: 'special', title: 'property name with special characters', value: 'Button@Text', message: NAME_RULE_MESSAGE },
  { id: 'digit', title: 'property name starting with a digit', value: '1Btn', message: NAME_RULE_MESSAGE },
];

/** A throw-away type name for cancel tests: nothing may ever be created under it. */
export function throwawayTypeName(prefix = 'QAAutoType'): string {
  return `${prefix}${Date.now()}`;
}

/** Shared block instance data for the Signout Button type (Create Shared Block flow). */
export function signoutBlockInstance(token: string) {
  return {
    buttonText: `Sign out ${token}`,
    buttonUrl: '/signout',
    updatedButtonText: `Signed out ${token}`,
  };
}
