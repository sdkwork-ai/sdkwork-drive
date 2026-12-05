/* @vitest-environment jsdom */

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageProviderEditor } from '../src/components/StorageProviderEditor';
import type {
  StorageProviderView,
  UpdateStorageProviderInput,
} from '../src/types/storageProviderAdminTypes';

/**
 * Lifecycle state is not a form field.
 *
 * Enable/disable is a row action on the provider table. The editor used to
 * submit `status: 'active'` unconditionally, so opening a disabled provider and
 * saving an unrelated change (a bucket, a region) silently re-enabled it —
 * writes resumed against a configuration an operator had deliberately parked.
 * The editor has to submit the row's own state, and this test pins that.
 */

afterEach(() => cleanup());

const DISABLED_PROVIDER: StorageProviderView = {
  id: 'provider-disabled',
  providerKind: 's3_compatible',
  displayName: 'Parked S3',
  endpointUrl: 'https://s3.us-east-1.amazonaws.com',
  region: 'us-east-1',
  bucket: 'tenant-assets',
  pathStyle: false,
  credentialRef: 'env:***',
  credentialConfigured: true,
  status: 'disabled',
  version: 3,
  strictTls: true,
};

describe('storage provider lifecycle on edit', () => {
  it('keeps a disabled provider disabled when its configuration is saved', async () => {
    const onUpdateProvider = vi.fn(
      async (_id: string, _input: UpdateStorageProviderInput) => ({ ...DISABLED_PROVIDER }),
    );
    render(
      <StorageProviderEditor
        onClose={vi.fn()}
        onCreateProvider={vi.fn(async () => ({ ...DISABLED_PROVIDER }))}
        onRotateCredential={vi.fn(async () => ({ ...DISABLED_PROVIDER }))}
        onUpdateProvider={onUpdateProvider}
        provider={DISABLED_PROVIDER}
      />,
    );

    fireEvent.change(screen.getByTestId('storage-provider-bucket'), {
      target: { value: 'tenant-assets-2' },
    });
    fireEvent.submit(document.querySelector('form#storage-provider-editor-form') as HTMLFormElement);

    await waitFor(() => expect(onUpdateProvider).toHaveBeenCalledTimes(1));
    const [, input] = onUpdateProvider.mock.calls[0];
    expect(input.bucket).toBe('tenant-assets-2');
    expect(input.status).toBe('disabled');
  });

  it('sends an explicit empty value when an advanced setting is cleared', async () => {
    const onUpdateProvider = vi.fn(
      async (_id: string, _input: UpdateStorageProviderInput) => ({ ...DISABLED_PROVIDER }),
    );
    render(
      <StorageProviderEditor
        onClose={vi.fn()}
        onCreateProvider={vi.fn(async () => ({ ...DISABLED_PROVIDER }))}
        onRotateCredential={vi.fn(async () => ({ ...DISABLED_PROVIDER }))}
        onUpdateProvider={onUpdateProvider}
        provider={{
          ...DISABLED_PROVIDER,
          serverSideEncryptionMode: 'AES256',
          defaultStorageClass: 'STANDARD',
        }}
      />,
    );

    // `None` / `Provider default` are empty strings, and the update route reads
    // an empty string as "clear" — an omitted key would mean "keep".
    fireEvent.change(screen.getByTestId('storage-provider-sse-mode'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByTestId('storage-provider-storage-class'), {
      target: { value: '' },
    });
    fireEvent.submit(document.querySelector('form#storage-provider-editor-form') as HTMLFormElement);

    await waitFor(() => expect(onUpdateProvider).toHaveBeenCalledTimes(1));
    const [, input] = onUpdateProvider.mock.calls[0];
    expect(input.serverSideEncryptionMode).toBe('');
    expect(input.defaultStorageClass).toBe('');
  });
});
