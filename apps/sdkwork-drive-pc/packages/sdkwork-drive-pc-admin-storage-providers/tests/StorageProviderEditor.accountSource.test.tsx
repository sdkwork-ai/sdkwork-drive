/* @vitest-environment jsdom */

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StorageProviderEditor } from '../src/components/StorageProviderEditor';
import type { StorageProviderView } from '../src/types/storageProviderAdminTypes';

/**
 * The credential source must follow the row on the *first* render.
 *
 * The editor hydrates `providerAccountId` in a mount effect. Before that effect
 * runs, the credential section had already decided its source from an empty
 * binding, so an account-bound provider opened on the manual key form. Typing a
 * key pair there looked like a credential replacement but was discarded on
 * submit — the bound account (and its real credential) was kept unchanged.
 */

afterEach(() => cleanup());

const ACCOUNT_BOUND_PROVIDER: StorageProviderView = {
  id: 'provider-account-bound',
  providerKind: 's3_compatible',
  displayName: 'Account-bound S3',
  endpointUrl: 'https://s3.us-east-1.amazonaws.com',
  region: 'us-east-1',
  bucket: 'tenant-assets',
  pathStyle: false,
  credentialRef: 'plain:***',
  credentialConfigured: true,
  providerAccountId: 'pa-account',
  status: 'active',
  version: 1,
  strictTls: true,
};

describe('storage provider credential source on edit', () => {
  it('opens an account-bound provider on the account source, not the manual form', async () => {
    render(
      <StorageProviderEditor
        onClose={vi.fn()}
        onCreateProvider={vi.fn()}
        onRotateCredential={vi.fn()}
        onUpdateProvider={vi.fn()}
        onListProviderAccounts={vi.fn(async () => ({ items: [], hasMore: false }))}
        onCreateProviderAccount={vi.fn()}
        provider={ACCOUNT_BOUND_PROVIDER}
      />,
    );

    // Without a language provider the hooks answer raw keys; the account row's
    // "change account" action is only rendered while the source is `account`.
    expect(await screen.findByText('accountChange')).toBeDefined();
    expect(screen.queryByText('accountManualBack')).toBeNull();
    // The manual pair must not be reachable without an explicit source switch.
    expect(screen.queryByPlaceholderText('AKIAxxxxxxxxxxxxxxxx')).toBeNull();
  });
});
