/* @vitest-environment jsdom */

/**
 * The object browser is opened from the bucket list for a *specific* bucket.
 *
 * Switching the row it was opened for (same provider, another bucket) must
 * re-list that bucket: the previous implementation keyed its auto-load guard on
 * `provider.id` only, so the header named the new bucket while the rows still
 * came from the old one.
 */
import React from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/hooks/useTranslation', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    language: 'en',
    setLanguage: () => undefined,
  }),
}));

import { StorageObjectBrowser } from '../src/components/StorageObjectBrowser';
import type { StorageProviderAdminService } from '../src/services/storageProviderAdminService';
import type { StorageProviderView } from '../src/types/storageProviderAdminTypes';

afterEach(() => cleanup());

function makeProvider(bucket: string, region: string): StorageProviderView {
  return {
    id: 'provider-cos',
    providerKind: 'tencent_cos',
    name: 'Tencent COS',
    displayName: 'Tencent COS',
    endpointUrl: 'https://cos.ap-beijing.myqcloud.com',
    region,
    bucket,
    pathStyle: false,
    strictTls: true,
    credentialConfigured: true,
    status: 'active',
    version: 1,
  } as StorageProviderView;
}

describe('StorageObjectBrowser bucket targeting', () => {
  it('re-lists when the same provider is re-pointed at another bucket', async () => {
    const listObjects = vi.fn(async () => ({
      items: [],
      hasMore: false,
    }));
    const service = { listObjects } as unknown as StorageProviderAdminService;

    const { rerender } = render(
      <StorageObjectBrowser
        provider={makeProvider('bucket-a', 'ap-beijing')}
        service={service}
      />,
    );

    await waitFor(() => {
      expect(listObjects).toHaveBeenCalledWith(
        'provider-cos',
        expect.objectContaining({ bucket: 'bucket-a', region: 'ap-beijing' }),
      );
    });

    rerender(
      <StorageObjectBrowser
        provider={makeProvider('bucket-b', 'ap-shanghai')}
        service={service}
      />,
    );

    await waitFor(() => {
      expect(listObjects).toHaveBeenLastCalledWith(
        'provider-cos',
        expect.objectContaining({ bucket: 'bucket-b', region: 'ap-shanghai' }),
      );
    });
  });
});
