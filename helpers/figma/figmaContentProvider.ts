import * as fs from 'fs';
import * as path from 'path';
import { fetchFigmaNodes, findTextNodesWithColors } from '../utils/figmaAPI';

/** Component id (CMS_COMPONENT_VARIATIONS id) -> CMS field label -> design text. */
export interface DesignContent {
  source: string;
  components: Record<string, Record<string, string>>;
}

interface FigmaMapping {
  components: Record<string, { nodeId: string; fields: Record<string, string> }>;
}

const ROOT = path.resolve(__dirname, '../../data/figma');
const SNAPSHOT = path.join(ROOT, 'design-content.snapshot.json');
const MAPPING = path.join(ROOT, 'figma-mapping.json');

/**
 * Supplies design-driven content for component authoring.
 *  - sync(): reads TEXT layers from Figma (existing helpers/utils/figmaAPI.ts; needs FIGMA_TOKEN + FIGMA_FILE_ID)
 *    for every component that has a nodeId in figma-mapping.json and rewrites the snapshot.
 *  - contentFor(): what tests use. Reads the committed snapshot, so test runs never depend on Figma availability.
 * The shipped snapshot is a labelled PLACEHOLDER until a sync has been run against the real design.
 */
export class FigmaContentProvider {
  static loadSnapshot(): DesignContent {
    return JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')) as DesignContent;
  }

  static contentFor(componentId: string): Record<string, string> {
    return FigmaContentProvider.loadSnapshot().components[componentId] ?? {};
  }

  /** Pulls text from Figma into the snapshot. Components without a nodeId keep their current snapshot values. */
  static async sync(): Promise<{ updated: string[]; skipped: string[]; missingLayers: string[] }> {
    const mapping = JSON.parse(fs.readFileSync(MAPPING, 'utf8')) as FigmaMapping;
    const snapshot = FigmaContentProvider.loadSnapshot();
    const updated: string[] = [];
    const skipped: string[] = [];
    const missingLayers: string[] = [];

    for (const [id, entry] of Object.entries(mapping.components)) {
      if (!entry.nodeId) {
        skipped.push(id);
        continue;
      }
      const [node] = await fetchFigmaNodes([entry.nodeId]);
      const texts = findTextNodesWithColors(node.document);
      const byLayer = new Map(texts.map((t) => [t.path.split(' > ').pop()!.trim().toLowerCase(), t.content]));
      const values: Record<string, string> = { ...(snapshot.components[id] ?? {}) };
      for (const [label, layer] of Object.entries(entry.fields)) {
        const text = byLayer.get(layer.toLowerCase());
        if (text) values[label] = text;
        else missingLayers.push(`${id}:${layer}`);
      }
      snapshot.components[id] = values;
      updated.push(id);
    }
    if (updated.length) {
      snapshot.source = `figma file ${process.env.FIGMA_FILE_ID ?? ''} synced ${new Date().toISOString()}`;
      fs.writeFileSync(SNAPSHOT, JSON.stringify(snapshot, null, 2) + '\n');
    }
    return { updated, skipped, missingLayers };
  }
}
