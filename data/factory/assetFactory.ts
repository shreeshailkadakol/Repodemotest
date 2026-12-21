import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { PreparedAsset } from '../../components/optimizely/cmsAssetComponent';
import { CmsPageComponent } from '../../components/optimizely/cmsPageComponent';

/** Test Data Factory for assets and folders. */
export class AssetFactory {
  /** Local image uploaded by the asset tests (copied to a unique QA-Auto name by CmsAssetComponent.prepareAsset). */
  static readonly fixturePath = path.resolve(__dirname, '../assets/qa-auto-asset.png');

  /** Image that already exists in the CMS library (Media > For All Applications): referenced, never uploaded. */
  static readonly existingImage = 'logotype.png';

  /** Unique folder name; QA-Auto-prefixed so only automation-owned folders can be cleaned up. */
  static folderName(): string {
    return CmsPageComponent.uniqueName('QA-Auto-folder');
  }

  /**
   * Upload cases with the outcome OBSERVED on the live CMS (Media > For All Applications):
   *  - the CMS does not validate type or content: .txt, a 0-byte .png and a text file named .png are all "Uploaded";
   *  - a 31 MB file is rejected with status "Failed" (request size limit) and no asset is created.
   * Nothing here is assumed invalid unless the CMS enforced it.
   */
  static readonly UPLOAD_CASES: UploadCase[] = [
    { id: 'text-file', title: 'a .txt file', suffix: 'note.txt', bytes: () => Buffer.from('qa text file'), expected: 'Uploaded' },
    { id: 'empty-file', title: 'a 0-byte .png', suffix: 'empty.png', bytes: () => Buffer.alloc(0), expected: 'Uploaded' },
    { id: 'fake-image', title: 'a text file named .png', suffix: 'fake.png', bytes: () => Buffer.from('this is not a png'), expected: 'Uploaded' },
    { id: 'oversized', title: 'a 31 MB file', suffix: 'big.png', bytes: () => Buffer.alloc(31 * 1024 * 1024, 1), expected: 'Failed' },
  ];

  /** Writes the case's file to the OS temp dir under a unique QA-Auto name and returns its description. */
  static buildUploadFile(c: UploadCase): PreparedAsset {
    const fileName = `${CmsPageComponent.uniqueName()}-${c.suffix}`;
    const filePath = path.join(os.tmpdir(), fileName);
    const data = c.bytes();
    fs.writeFileSync(filePath, data);
    return { filePath, fileName, sizeBytes: data.length, mimeType: 'application/octet-stream' };
  }
}

export interface UploadCase {
  id: string;
  title: string;
  suffix: string;
  bytes: () => Buffer;
  expected: 'Uploaded' | 'Failed';
}
