import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DRIVE_PC_IMAGE_SCAN_UPLOAD_APP_RESOURCE_TYPE,
  DRIVE_PC_IMAGE_SCAN_UPLOAD_SCENE,
  DRIVE_PC_IMAGE_SCAN_UPLOAD_SOURCE,
  DRIVE_PC_UPLOAD_DECLARATIONS,
} from 'sdkwork-drive-pc-core';

interface DeclaredUpload {
  appResourceIdKind: string;
  appResourceType: string;
  purpose: string;
  retention: string;
  scene: string;
  source: string;
  uploadProfileCode: string;
}

interface UploadDeclarationSpec {
  appId: string;
  declarations: DeclaredUpload[];
}

const declaredSpec = JSON.parse(
  readFileSync(fileURLToPath(new URL('../../specs/upload.declaration.json', import.meta.url)), 'utf8'),
) as UploadDeclarationSpec;

/**
 * Guards the app upload declaration (`DRIVE_SPEC.md` §18): the code constants and
 * the declared specification file must describe the same upload purposes, so a
 * renamed scene or registry value cannot silently diverge from the declaration.
 */
describe('application upload declaration', () => {
  it('code constants match the declared specification file', () => {
    expect(declaredSpec.appId).toBe('sdkwork-drive-pc');
    const declared = declaredSpec.declarations.map((entry) => ({
      appResourceIdKind: entry.appResourceIdKind,
      appResourceType: entry.appResourceType,
      purpose: entry.purpose,
      retention: entry.retention,
      scene: entry.scene,
      source: entry.source,
      uploadProfileCode: entry.uploadProfileCode,
    }));
    expect(declared).toEqual(DRIVE_PC_UPLOAD_DECLARATIONS.map((entry) => ({ ...entry })));
  });

  it('declares the scan-upload purpose used by the phone pages', () => {
    const scanUpload = DRIVE_PC_UPLOAD_DECLARATIONS.find(
      (entry) => entry.appResourceType === DRIVE_PC_IMAGE_SCAN_UPLOAD_APP_RESOURCE_TYPE,
    );
    expect(scanUpload).toBeDefined();
    expect(scanUpload?.scene).toBe(DRIVE_PC_IMAGE_SCAN_UPLOAD_SCENE);
    expect(scanUpload?.source).toBe(DRIVE_PC_IMAGE_SCAN_UPLOAD_SOURCE);
    expect(scanUpload?.uploadProfileCode).toBe('image');
  });
});
