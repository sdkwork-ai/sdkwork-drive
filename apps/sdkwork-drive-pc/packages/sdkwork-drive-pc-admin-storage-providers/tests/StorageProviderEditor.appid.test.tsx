/* @vitest-environment jsdom */

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageProviderEditor } from '../src/components/StorageProviderEditor';
import type {
  CreateStorageProviderInput,
  StorageProviderAccountView,
  StorageProviderView,
  UpdateStorageProviderInput,
} from '../src/types/storageProviderAdminTypes';

/**
 * Tencent COS bucket addressing on the provider form.
 *
 * COS has no flat bucket namespace: a bucket is addressed as
 * `<name>-<APPID>`, where the APPID belongs to the account that owns it. The
 * defect these tests pin: the form only mentioned the convention in a hint, so
 * an operator saved a bare name, the server had to guess or repair it, and a
 * key pair that could not list buckets produced a 403 that read as "wrong
 * credentials".
 *
 * The form therefore edits the two facts the vendor defines — name and APPID —
 * and submits the one string the provider stores, in both create and edit mode.
 */

afterEach(() => cleanup());

const APP_ID = '1253947560';

const BASE_PROVIDER: StorageProviderView = {
  id: 'provider-cos',
  providerKind: 'tencent_cos',
  displayName: 'Tencent COS',
  endpointUrl: 'https://cos.ap-guangzhou.myqcloud.com',
  region: 'ap-guangzhou',
  bucket: `sdkwork-cos-${APP_ID}`,
  pathStyle: false,
  credentialRef: 'env:***',
  credentialConfigured: true,
  status: 'active',
  version: 1,
  strictTls: true,
};

function renderEditor(
  overrides: Partial<React.ComponentProps<typeof StorageProviderEditor>> = {},
) {
  const onCreateProvider = vi.fn(async (_input: CreateStorageProviderInput) => ({
    ...BASE_PROVIDER,
  }));
  const onUpdateProvider = vi.fn(async (_id: string, _input: UpdateStorageProviderInput) => ({
    ...BASE_PROVIDER,
  }));
  render(
    <StorageProviderEditor
      onClose={vi.fn()}
      onCreateProvider={onCreateProvider}
      onRotateCredential={vi.fn(async () => ({ ...BASE_PROVIDER }))}
      onUpdateProvider={onUpdateProvider}
      {...overrides}
    />,
  );
  return { onCreateProvider, onUpdateProvider };
}

function bucketInput(): HTMLInputElement {
  return screen.getByTestId('storage-provider-bucket') as HTMLInputElement;
}

function appIdInput(): HTMLInputElement | null {
  return screen.queryByTestId('storage-provider-appid') as HTMLInputElement | null;
}

function form(): HTMLFormElement {
  return document.querySelector('form#storage-provider-editor-form') as HTMLFormElement;
}

describe('Tencent COS bucket APPID', () => {
  it('splits a stored qualified bucket into the name and APPID it is made of', () => {
    renderEditor({ provider: BASE_PROVIDER });

    expect(bucketInput().value).toBe('sdkwork-cos');
    expect(appIdInput()?.value).toBe(APP_ID);
  });

  it('recomposes the qualified bucket when the APPID changes on save', async () => {
    const { onUpdateProvider } = renderEditor({ provider: BASE_PROVIDER });

    fireEvent.change(appIdInput() as HTMLInputElement, {
      target: { value: '1250000001' },
    });
    fireEvent.submit(form());

    await waitFor(() => expect(onUpdateProvider).toHaveBeenCalledTimes(1));
    const [, input] = onUpdateProvider.mock.calls[0];
    expect(input.bucket).toBe('sdkwork-cos-1250000001');
  });

  it('creates a provider with the APPID appended to the bucket name', async () => {
    const { onCreateProvider } = renderEditor();

    // Pick the Tencent COS tile in the vendor rail.
    const cosTile = screen.getByText('cos.ap-guangzhou.myqcloud.com').closest('button');
    expect(cosTile).not.toBeNull();
    fireEvent.click(cosTile as HTMLElement);

    // Without a language provider the hook answers raw keys, so the label
    // placeholder is its dictionary key (the endpoint suite asserts the same).
    fireEvent.change(screen.getByPlaceholderText('displayNamePlaceholder'), {
      target: { value: 'Tencent COS' },
    });
    fireEvent.change(bucketInput(), { target: { value: 'sdkwork-cos' } });
    fireEvent.change(appIdInput() as HTMLInputElement, { target: { value: APP_ID } });
    // Manual credential pair is enough to make the form submittable.
    fireEvent.change(screen.getByPlaceholderText('AKIDxxxxxxxxxxxxxxxx'), {
      target: { value: 'AKIDEXAMPLE' },
    });
    fireEvent.change(
      screen.getByPlaceholderText('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'),
      { target: { value: 'SECRETEXAMPLE' } },
    );

    fireEvent.submit(form());

    await waitFor(() => expect(onCreateProvider).toHaveBeenCalledTimes(1));
    const [input] = onCreateProvider.mock.calls[0];
    expect(input.bucket).toBe(`sdkwork-cos-${APP_ID}`);
  });

  it('suggests the APPID recorded on the selected account', async () => {
    const account: StorageProviderAccountView = {
      id: 'pa-tencent',
      scopeType: 'platform',
      isDefault: true,
      vendorCode: 'tencent',
      accountCode: 'tencent-main',
      displayName: 'Tencent main',
      accountType: 'long_term_key',
      environment: 'production',
      externalAccountId: APP_ID,
      capabilityCodes: [],
      status: 'active',
      credentialConfigured: true,
      credentialCount: 1,
      version: 1,
    };
    renderEditor({
      provider: { ...BASE_PROVIDER, bucket: 'sdkwork-cos', providerAccountId: 'pa-tencent' },
      onListProviderAccounts: vi.fn(async () => ({ items: [account], hasMore: false })),
      onCreateProviderAccount: vi.fn(async () => account),
    });

    await waitFor(() => expect(appIdInput()?.value).toBe(APP_ID));
  });

  it('does not ask for an APPID on vendors with a flat bucket namespace', () => {
    renderEditor({
      provider: {
        ...BASE_PROVIDER,
        providerKind: 's3_compatible',
        endpointUrl: 'https://s3.us-east-1.amazonaws.com',
        region: 'us-east-1',
        bucket: 'tenant-assets',
      },
    });

    expect(appIdInput()).toBeNull();
    expect(bucketInput().value).toBe('tenant-assets');
  });

  it('refuses an APPID that is not the numeric suffix the vendor recognises', () => {
    const { onUpdateProvider } = renderEditor({ provider: BASE_PROVIDER });
    fireEvent.change(appIdInput() as HTMLInputElement, { target: { value: 'cos-main' } });
    fireEvent.submit(form());

    expect(screen.getByText('appIdInvalid')).toBeDefined();
    expect(onUpdateProvider).not.toHaveBeenCalled();
  });

  it('replaces rather than doubles a suffix already present in the name field', async () => {
    const { onUpdateProvider } = renderEditor({ provider: BASE_PROVIDER });
    fireEvent.change(bucketInput(), {
      target: { value: `renamed-${APP_ID}` },
    });

    fireEvent.submit(form());

    await waitFor(() => expect(onUpdateProvider).toHaveBeenCalledTimes(1));
    const [, input] = onUpdateProvider.mock.calls[0];
    expect(input.bucket).toBe(`renamed-${APP_ID}`);
  });
});
