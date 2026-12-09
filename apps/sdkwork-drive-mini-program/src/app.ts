import { configureScanUploadRuntime } from './runtime/scanUpload';

App({
  onLaunch() {
    try {
      configureScanUploadRuntime();
    } catch (error) {
      // The page surfaces a readable error; a launch without `wx` only happens
      // under tooling that does not execute the page.
      console.error('[drive-mp] scan upload runtime bootstrap failed', error);
    }
  },
});
