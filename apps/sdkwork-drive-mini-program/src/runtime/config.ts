/**
 * Deployment configuration for the Drive scan-upload mini program.
 *
 * The Drive web/API origin is deployment-specific, so the build injects it
 * (`SDKWORK_DRIVE_MP_API_BASE_URL`). An empty value makes the page fail closed
 * with an explicit message instead of calling a guessed origin.
 */

/** Resolved at build time by `scripts/build-mini-program.mjs`. */
declare const __DRIVE_MP_API_BASE_URL__: string;
declare const __DRIVE_MP_IAM_API_BASE_URL__: string;

export const DRIVE_MP_API_BASE_URL: string =
  typeof __DRIVE_MP_API_BASE_URL__ === 'string' ? __DRIVE_MP_API_BASE_URL__ : '';

/**
 * Platform gateway origin that serves the IAM app API (`oauth.miniProgramSessions
 * .create`). Cloud deployments host it separately from the Drive app API; when
 * the build does not provide one, the Drive origin is used (standalone gateway).
 */
export const DRIVE_MP_IAM_API_BASE_URL: string = (
  typeof __DRIVE_MP_IAM_API_BASE_URL__ === 'string' && __DRIVE_MP_IAM_API_BASE_URL__.trim() !== ''
    ? __DRIVE_MP_IAM_API_BASE_URL__
    : DRIVE_MP_API_BASE_URL
).trim();

/** Upload declaration values, mirrored in `specs/upload.declaration.json`. */
export const DRIVE_MP_SCAN_UPLOAD_APP_RESOURCE_TYPE = 'drive.scan_upload' as const;
export const DRIVE_MP_SCAN_UPLOAD_SCENE = 'drive-scan-upload' as const;
export const DRIVE_MP_SCAN_UPLOAD_SOURCE = 'sdkwork-drive-mini-program' as const;
