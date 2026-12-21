import { CmsPageComponent } from '../../components/optimizely/cmsPageComponent';

export interface CleanupResult {
  deleted: string[];
  retained: string[];
}

interface TypeCleaner {
  cleanupCreatedContentTypes(): Promise<{ deleted: string[]; leftovers: string[] }>;
}

/**
 * Single place that decides what happens to test-created content after a test.
 * Every page object records what it created (pages, shared blocks, assets, folders, content types); this drains them
 * in dependency order: pages -> blocks / assets -> folders (all inside cleanupCreatedPages) -> content types.
 * Policy: ALWAYS RETAINED (cleanup disabled; CMS_CLEANUP ignored). If ever re-enabled, only automation-owned names
 * (QA-Auto*, SignoutButton, QAAutoType*): each delete method refuses anything else. Never throws.
 */
export class CleanupRegistry {
  static async drain(cms: CmsPageComponent): Promise<CleanupResult> {
    const result: CleanupResult = { deleted: [], retained: [] };
    const items = await cms.cleanupCreatedPages();
    result.deleted.push(...items.deleted);
    result.retained.push(...items.leftovers);
    const types = (cms as unknown as Partial<TypeCleaner>).cleanupCreatedContentTypes;
    if (types) {
      const t = await types.call(cms);
      result.deleted.push(...t.deleted.map((n) => `content type ${n}`));
      result.retained.push(...t.leftovers.map((n) => `content type ${n}`));
    }
    return result;
  }
}
