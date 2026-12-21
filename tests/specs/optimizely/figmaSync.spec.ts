import { test, expect } from '@playwright/test';
import { FigmaContentProvider } from '../../../helpers/figma/figmaContentProvider';

// Not part of the CMS suites: `npm run figma:sync` refreshes data/figma/design-content.snapshot.json from Figma.
// Requires FIGMA_TOKEN + FIGMA_FILE_ID in .env and nodeId values in data/figma/figma-mapping.json.
test('@FigmaSync refresh design content snapshot from Figma', async () => {
  test.skip(!process.env.FIGMA_TOKEN || !process.env.FIGMA_FILE_ID, 'FIGMA_TOKEN / FIGMA_FILE_ID not configured');
  const result = await FigmaContentProvider.sync();
  console.log('Figma sync:', JSON.stringify(result));
  expect(result.missingLayers, 'mapped Figma text layers not found').toEqual([]);
});
