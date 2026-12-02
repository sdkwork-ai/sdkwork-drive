/* @vitest-environment jsdom */

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DriveAdminStorageSdkError,
  type DriveAdminStorageSdkClient,
} from 'sdkwork-drive-pc-admin-core';
import { StorageBindingsAdminPage } from '../src/pages/StorageBindingsAdminPage';
import { SPACE_TYPES } from '../src/utils/spaceTypeConfig';

afterEach(() => cleanup());

function createFakeClient(request: unknown) {
  return {
    metadata: {},
    operations: {},
    setTokenManager: () => undefined,
    request,
  } as unknown as DriveAdminStorageSdkClient;
}

const getSession = () => ({
  context: { tenantId: 'tenant-100', userId: 'user-100', actorId: 'operator-100' },
});

const ACTIVE_PROVIDER = {
  id: 'provider-oss-a',
  providerKind: 'aliyun_oss',
  name: 'OSS Hangzhou',
  endpointUrl: 'https://oss-cn-hangzhou.aliyuncs.com',
  region: 'cn-hangzhou',
  bucket: 'drive-hangzhou',
  pathStyle: false,
  credentialConfigured: true,
  status: 'active',
  version: 1,
  strictTls: true,
};

const KNOWLEDGE_BASE_PREFIX = 'sdkwork-drive/v1/tenants/tenant-100/space-types/knowledge_base';

/**
 * The logical layer is part of every install, so the page always has at least
 * the default logical bucket available for assignment in these tests.
 */
const LOGICAL_BUCKET = {
  id: 'logical-bucket:tenant-100:business',
  tenantId: 'tenant-100',
  bucketKey: 'business',
  displayName: 'Business Content',
  objectPrefix: 'logical/business',
  lifecycleStatus: 'active',
  version: '1',
  providerId: ACTIVE_PROVIDER.id,
  providerBindingId: 'logical-bucket-provider:tenant-100:business',
  storageRootPrefix: 'sdkwork-drive/v1/tenants/tenant-100',
};

/** A tenant configuration pointing at the same provider. */
const TENANT_BINDING = {
  id: 'default:tenant:tenant-100',
  tenantId: 'tenant-100',
  providerId: ACTIVE_PROVIDER.id,
  bindingScope: 'tenant',
  purpose: 'primary',
  lifecycleStatus: 'active',
  version: 1,
  storageRootPrefix: 'sdkwork-drive/v1/tenants/tenant-100',
  storageProvider: ACTIVE_PROVIDER,
};

/**
 * The reads the page issues on mount.
 *
 * `storageProviderBindings.default.retrieve` answers 404 when the tenant has no
 * tenant configuration — the shape the real backend uses and the only one the
 * service projects to `undefined` rather than to a load failure. The two list
 * calls carry `binding_scope`, so the stub answers per step exactly like the
 * server does.
 */
function createRequest(
  bindings: unknown[],
  options: {
    tenantBinding?: unknown;
    logicalBuckets?: unknown[];
    businessBindings?: unknown[];
    onListObjects?: (input: any) => unknown;
    onBucketHead?: (input: any) => unknown;
  } = {},
) {
  const tenantBinding = options.tenantBinding === undefined ? TENANT_BINDING : options.tenantBinding;
  // A copy, and mutated in place by the update branch below: the page re-reads
  // the whole logical plane after a save, so a fake that answers with the
  // pre-save row would report every saved value as still unsaved.
  const logicalBuckets = [...(options.logicalBuckets ?? [LOGICAL_BUCKET])];
  const businessBindings = options.businessBindings ?? [];
  return vi.fn(async ({ operationId, query, pathParams, body }: any) => {
    if (operationId === 'storageProviders.list') {
      return { items: [ACTIVE_PROVIDER], pageInfo: { mode: 'cursor', hasMore: false } };
    }
    if (operationId === 'storageLogicalBuckets.list') {
      return { items: logicalBuckets, pageInfo: { mode: 'cursor', hasMore: false } };
    }
    if (operationId === 'storageBusinessBindings.list') {
      return { items: businessBindings, pageInfo: { mode: 'cursor', hasMore: false } };
    }
    if (operationId === 'storageBusinessBindings.update') {
      return {
        item: {
          id: `business-storage:tenant-100:${pathParams.scopeType}:${pathParams.scopeId}`,
          tenantId: 'tenant-100',
          scopeType: pathParams.scopeType,
          scopeId: pathParams.scopeId,
          logicalBucketId: body.logicalBucketId,
          logicalBucketKey: 'business',
          logicalBucketName: 'Business Content',
          writePrefix: body.writePrefix ?? '',
          lifecycleStatus: 'active',
          version: '1',
          providerId: ACTIVE_PROVIDER.id,
          storageRootPrefix: 'sdkwork-drive/v1/tenants/tenant-100',
        },
      };
    }
    if (operationId === 'storageBusinessBindings.delete') {
      return undefined;
    }
    if (operationId === 'storageLogicalBuckets.update') {
      const index = logicalBuckets.findIndex(
        (bucket) => (bucket as { id: string }).id === pathParams.logicalBucketId,
      );
      const updated = index >= 0
        ? { ...(logicalBuckets[index] as Record<string, unknown>), ...(body as Record<string, unknown>) }
        : logicalBuckets[0];
      if (index >= 0) {
        logicalBuckets[index] = updated;
      }
      return { item: updated };
    }
    if (operationId === 'storageProviderBindings.list') {
      return {
        items: bindings.filter(
          (binding) =>
            !query?.binding_scope
            || (binding as { bindingScope?: string }).bindingScope === query.binding_scope,
        ),
        pageInfo: { mode: 'cursor', hasMore: false },
      };
    }
    if (operationId === 'storageProviderBindings.default.retrieve') {
      if (!tenantBinding) {
        throw new DriveAdminStorageSdkError({
          operationId: 'storageProviderBindings.default.retrieve',
          status: 404,
        });
      }
      return { item: tenantBinding };
    }
    if (operationId === 'storageProviders.bucket.retrieve') {
      return options.onBucketHead
        ? options.onBucketHead({ operationId, pathParams })
        : { providerId: pathParams.providerId, bucket: ACTIVE_PROVIDER.bucket, exists: true };
    }
    if (operationId === 'storageProviders.bucket.update') {
      return { providerId: pathParams.providerId, bucket: ACTIVE_PROVIDER.bucket, changed: true };
    }
    if (operationId === 'storageProviders.objects.list') {
      return options.onListObjects ? options.onListObjects({ operationId, query }) : { items: [] };
    }
    throw new Error(`Unexpected operation ${operationId}`);
  });
}

describe('StorageBindingsAdminPage storage targets', () => {
  it('presents the tenant storage provider configuration instead of a clearable default', async () => {
    const request = createRequest([]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    const card = await waitFor(() => screen.getByTestId('tenant-storage-configuration'));
    // The configuration is described by what it writes to: provider, bucket,
    // endpoint, prefix — not by an opaque binding id. The provider cell also
    // carries the kind chip, so the name is matched inside its text.
    expect(within(card).getByText(/OSS Hangzhou/)).toBeTruthy();
    expect(within(card).getByText('drive-hangzhou')).toBeTruthy();
    expect(within(card).getByText('https://oss-cn-hangzhou.aliyuncs.com')).toBeTruthy();
    expect(within(card).getByText('sdkwork-drive/v1/tenants/tenant-100')).toBeTruthy();
    // Changing it is offered; deleting it is not — a tenant with no storage
    // configuration cannot write at all.
    expect(within(card).getByRole('button', { name: 'bindingsTenantConfigChange' })).toBeTruthy();
    expect(within(card).queryByRole('button', { name: 'bindingsTenantDefaultClear' })).toBeNull();
  });

  it('reports the resolution chain and lists one section per step', async () => {
    const request = createRequest([
      {
        id: 'binding-kb',
        tenantId: 'tenant-100',
        providerId: ACTIVE_PROVIDER.id,
        bindingScope: 'space_type',
        purpose: 'knowledge_base',
        lifecycleStatus: 'active',
        version: 1,
        storageRootPrefix: KNOWLEDGE_BASE_PREFIX,
        storageProvider: ACTIVE_PROVIDER,
      },
      {
        id: 'default:space:tenant-100:space-team-a',
        tenantId: 'tenant-100',
        spaceId: 'space-team-a',
        providerId: ACTIVE_PROVIDER.id,
        bindingScope: 'space',
        purpose: 'primary',
        lifecycleStatus: 'active',
        version: 1,
        storageRootPrefix: 'sdkwork-drive/v1/tenants/tenant-100/spaces/space-team-a',
        storageProvider: ACTIVE_PROVIDER,
      },
    ]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    expect(await screen.findByText('bindingsResolutionHint')).toBeTruthy();

    // Each step is read through its own `binding_scope` query: the unfiltered
    // list is one page of every step, so a shared read cannot tell "unbound"
    // from "on another page".
    const scopes = request.mock.calls
      .filter((call) => call[0].operationId === 'storageProviderBindings.list')
      .map((call) => call[0].query.binding_scope);
    expect(scopes).toContain('space_type');
    expect(scopes).toContain('space');

    // The space-level section is its own inventory.
    const spaceSection = screen.getByTestId('space-scope-bindings');
    expect(within(spaceSection).getByText('space-team-a')).toBeTruthy();
  });

  it('shows the bucket each space type writes into, and flags a missing bucket', async () => {
    const request = createRequest(
      [
        {
          id: 'binding-kb',
          tenantId: 'tenant-100',
          providerId: ACTIVE_PROVIDER.id,
          bindingScope: 'space_type',
          purpose: 'knowledge_base',
          lifecycleStatus: 'active',
          version: 1,
          storageRootPrefix: KNOWLEDGE_BASE_PREFIX,
          storageProvider: ACTIVE_PROVIDER,
        },
      ],
      { onBucketHead: () => ({ providerId: ACTIVE_PROVIDER.id, bucket: 'drive-hangzhou', exists: false }) },
    );
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    // The bound row names its bucket outright.
    await waitFor(() => expect(screen.getAllByText('drive-hangzhou').length).toBeGreaterThan(0));

    fireEvent.click(screen.getAllByRole('button', { name: 'bindingsChange' })[0]);

    // Binding to a bucket that was never created is the failure this control
    // exists for, and the way out is offered right there.
    await screen.findByText('bindingsBucketMissing');
    const readiness = screen.getByTestId('binding-bucket-readiness');
    expect(within(readiness).getByRole('button', { name: 'bindingsBucketInitialize' })).toBeTruthy();

    fireEvent.click(within(readiness).getByRole('button', { name: 'bindingsBucketInitialize' }));
    await waitFor(() =>
      expect(
        request.mock.calls.some((call) => call[0].operationId === 'storageProviders.bucket.update'),
      ).toBe(true),
    );
  });

  it('binds the website space type to its own bucket', async () => {
    const request = createRequest([]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    // `website` is a first-class space type on the platform; without its row the
    // published-site content could never be given a bucket of its own.
    const websiteRow = (await screen.findByText('spaceTypeWebsiteLabel')).closest('tr');
    expect(websiteRow).not.toBeNull();
    fireEvent.click(within(websiteRow as HTMLElement).getByRole('button', { name: 'bindingsAssign' }));

    // The editor needs the provider option set, which loads alongside the
    // bindings; saving before it arrives is impossible (the action is disabled)
    // rather than silently wrong.
    const saveButton = await screen.findByRole('button', { name: 'save' });
    await waitFor(() => expect((saveButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(saveButton);

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          (call) =>
            call[0].operationId === 'storageBusinessBindings.update'
            && call[0].pathParams?.scopeType === 'space_type'
            && call[0].pathParams?.scopeId === 'website'
            && call[0].body?.logicalBucketId === LOGICAL_BUCKET.id,
        ),
      ).toBe(true),
    );
  });

  it('saves a space-level binding for a named space and its default prefix', async () => {
    const request = createRequest([]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'bindingsSpaceScopeAdd' }));
    fireEvent.change(screen.getByPlaceholderText('bindingsSpaceIdPlaceholder'), {
      target: { value: 'space-team-b' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          (call) =>
            call[0].operationId === 'storageProviderBindings.default.update'
            && call[0].body?.spaceId === 'space-team-b'
            && call[0].body?.providerId === ACTIVE_PROVIDER.id,
        ),
      ).toBe(true),
    );
    // The prefix is left to the backend default unless the operator opts into a
    // custom one, so the request must not invent a value.
    const saveCall = request.mock.calls.find(
      (call) => call[0].operationId === 'storageProviderBindings.default.update',
    );
    expect(saveCall?.[0].body?.storageRootPrefix).toBeUndefined();
  });

  it('warns when the tenant has no storage provider configuration at all', async () => {
    const request = createRequest([], { tenantBinding: null });
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    const card = await waitFor(() => screen.getByTestId('tenant-storage-configuration'));
    expect(within(card).getByText('bindingsTenantConfigUnset')).toBeTruthy();
    expect(within(card).getByText('bindingsTenantConfigUnsetDesc')).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'bindingsTenantConfigSet' })).toBeTruthy();
  });
});

describe('StorageBindingsAdminPage file browsing', () => {
  it('opens the objects behind a bound space type in a modal file browser', async () => {
    const request = createRequest(
      [
        {
          id: 'binding-kb',
          tenantId: 'tenant-100',
          providerId: ACTIVE_PROVIDER.id,
          bindingScope: 'space_type',
          purpose: 'knowledge_base',
          lifecycleStatus: 'active',
          version: 1,
          storageRootPrefix: KNOWLEDGE_BASE_PREFIX,
          storageProvider: ACTIVE_PROVIDER,
        },
      ],
      {
        onListObjects: () => ({
          items: [
            {
              objectKey: `${KNOWLEDGE_BASE_PREFIX}/readme.md`,
              objectKind: 'object',
              contentLength: 2048,
              lastModifiedEpochMs: Date.UTC(2026, 0, 2),
            },
            { objectKey: `${KNOWLEDGE_BASE_PREFIX}/archive/`, objectKind: 'prefix' },
          ],
        }),
      },
    );
    const client = createFakeClient(request);

    render(<StorageBindingsAdminPage adminStorageSdkClient={client} getSession={getSession} />);

    // Exactly the bound row carries the action: an unbound space type has no
    // provider to browse, so it must not offer one.
    const browse = await screen.findByRole('button', { name: 'bindingsBrowseFiles' });

    // The object plane is opened on demand, not by listing every binding.
    expect(
      request.mock.calls.some((call) => call[0].operationId === 'storageProviders.objects.list'),
    ).toBe(false);

    fireEvent.click(browse);

    // The shared browser mounts inside the dialog and loads the binding's own
    // root prefix rather than the bucket root.
    await waitFor(() => {
      expect(
        request.mock.calls.some(
          (call) =>
            call[0].operationId === 'storageProviders.objects.list'
            && call[0].pathParams.providerId === ACTIVE_PROVIDER.id
            && call[0].query.prefix === KNOWLEDGE_BASE_PREFIX,
        ),
      ).toBe(true);
    });
    expect(await screen.findByText('bindingsBrowserTitle')).toBeTruthy();
    expect(await screen.findByText('readme.md')).toBeTruthy();
    expect(await screen.findByText('archive/')).toBeTruthy();

    // Closing the dialog unmounts the browser with it.
    fireEvent.click(screen.getByRole('button', { name: 'bindingsBrowserClose' }));
    await waitFor(() => {
      expect(screen.queryByText('readme.md')).toBeNull();
    });
  });

  it('falls back to the backend default prefix when the binding stores none', async () => {
    const request = createRequest([
      {
        id: 'binding-personal',
        tenantId: 'tenant-100',
        providerId: ACTIVE_PROVIDER.id,
        bindingScope: 'space_type',
        purpose: 'personal',
        lifecycleStatus: 'active',
        version: 1,
        storageProvider: ACTIVE_PROVIDER,
      },
    ]);
    const client = createFakeClient(request);

    render(<StorageBindingsAdminPage adminStorageSdkClient={client} getSession={getSession} />);

    fireEvent.click(await screen.findByRole('button', { name: 'bindingsBrowseFiles' }));

    // `default_storage_root_prefix` on the backend derives the same path for a
    // space-type binding, so browsing starts on the sub-tree uploads land in.
    await waitFor(() => {
      expect(
        request.mock.calls.some(
          (call) =>
            call[0].operationId === 'storageProviders.objects.list'
            && call[0].query.prefix === 'sdkwork-drive/v1/tenants/tenant-100/space-types/personal',
        ),
      ).toBe(true);
    });
  });
});

  it('shows the logical plane and routes a space type through a logical bucket', async () => {
    const request = createRequest([], {
      businessBindings: [
        {
          id: 'business-storage:tenant-100:space_type:personal',
          tenantId: 'tenant-100',
          scopeType: 'space_type',
          scopeId: 'personal',
          logicalBucketId: LOGICAL_BUCKET.id,
          logicalBucketKey: LOGICAL_BUCKET.bucketKey,
          logicalBucketName: LOGICAL_BUCKET.displayName,
          writePrefix: 'space-types/personal',
          lifecycleStatus: 'active',
          version: '1',
          providerId: ACTIVE_PROVIDER.id,
          storageRootPrefix: 'sdkwork-drive/v1/tenants/tenant-100',
        },
      ],
    });
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    const logicalCard = await waitFor(() => screen.getByTestId('logical-storage-buckets'));
    expect(within(logicalCard).getByText('Business Content')).toBeTruthy();
    expect(within(logicalCard).getByRole('combobox')).toBeTruthy();

    // The personal row resolves through the logical bucket, not a direct provider.
    const personalRow = (await screen.findByText('spaceTypePersonalLabel')).closest('tr');
    expect(within(personalRow as HTMLElement).getByText('Business Content')).toBeTruthy();
    expect(
      within(personalRow as HTMLElement).getByText(/OSS Hangzhou/),
    ).toBeTruthy();
    expect(
      within(personalRow as HTMLElement).getByText(
        'sdkwork-drive/v1/tenants/tenant-100/logical/business/space-types/personal',
      ),
    ).toBeTruthy();

    // Saving keeps the provider out of the business row.
    fireEvent.click(within(personalRow as HTMLElement).getByRole('button', { name: 'bindingsChange' }));
    const saveButton = await screen.findByRole('button', { name: 'save' });
    await waitFor(() => expect((saveButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(saveButton);
    await waitFor(() =>
      expect(
        request.mock.calls.some(
          (call) =>
            call[0].operationId === 'storageBusinessBindings.update'
            && call[0].pathParams?.scopeType === 'space_type'
            && call[0].pathParams?.scopeId === 'personal'
            && call[0].body?.logicalBucketId === LOGICAL_BUCKET.id
            && call[0].body?.providerId === undefined,
        ),
      ).toBe(true),
    );
  });

/**
 * Editing a logical bucket used to be one primary button per row, and every
 * background re-read rebuilt the drafts from the server — so an unsaved edit
 * either vanished or produced a write with no dirty state to show for it.
 */
describe('StorageBindingsAdminPage logical bucket editing', () => {
  const prefixInput = (card: HTMLElement) =>
    within(card).getByLabelText(/bindingsObjectPrefixLabel/) as HTMLInputElement;

  it('keeps an unsaved logical bucket edit across a page refresh', async () => {
    const request = createRequest([]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    const card = await screen.findByTestId('logical-storage-buckets');
    // A clean card offers no save action at all: the row-level primary buttons
    // that used to sit here were the page's heaviest visual weight.
    expect(within(card).queryByRole('button', { name: 'save' })).toBeNull();

    fireEvent.change(prefixInput(card), { target: { value: 'logical/business-edited' } });
    expect(screen.getByTestId('logical-storage-buckets-dirty')).toBeTruthy();

    const listCallsBefore = request.mock.calls.filter(
      (call) => call[0].operationId === 'storageLogicalBuckets.list',
    ).length;
    fireEvent.click(screen.getByRole('button', { name: 'refresh' }));

    await waitFor(() =>
      expect(
        request.mock.calls.filter((call) => call[0].operationId === 'storageLogicalBuckets.list').length,
      ).toBeGreaterThan(listCallsBefore),
    );

    // The re-read replaced the baseline, not the operator's edit.
    const refreshedCard = screen.getByTestId('logical-storage-buckets');
    await waitFor(() => expect(prefixInput(refreshedCard).value).toBe('logical/business-edited'));
    expect(screen.getByTestId('logical-storage-buckets-dirty')).toBeTruthy();
    // Nothing was written just by refreshing.
    expect(
      request.mock.calls.some((call) => call[0].operationId === 'storageLogicalBuckets.update'),
    ).toBe(false);
  });

  it('commits every edited logical bucket once and clears the dirty bar', async () => {
    const request = createRequest([]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    const card = await screen.findByTestId('logical-storage-buckets');
    fireEvent.change(prefixInput(card), { target: { value: 'logical/business-edited' } });

    const dirtyBar = screen.getByTestId('logical-storage-buckets-dirty');
    fireEvent.click(within(dirtyBar).getByRole('button', { name: 'save' }));

    await waitFor(() =>
      expect(
        request.mock.calls.some(
          (call) =>
            call[0].operationId === 'storageLogicalBuckets.update'
            && call[0].pathParams?.logicalBucketId === LOGICAL_BUCKET.id
            && call[0].body?.objectPrefix === 'logical/business-edited',
        ),
      ).toBe(true),
    );

    // Once the server confirms the value the bar has nothing left to report.
    await waitFor(() => expect(screen.queryByTestId('logical-storage-buckets-dirty')).toBeNull());
  });

  it('labels each row filter with how many rows it selects', async () => {
    const request = createRequest([]);
    render(
      <StorageBindingsAdminPage
        adminStorageSdkClient={createFakeClient(request)}
        getSession={getSession}
      />,
    );

    // Every space type starts unbound, which is exactly the state that reads as
    // "broken" unless the chip says how many rows it stands for.
    const unbound = await screen.findByRole('button', { name: /bindingsFilterUnbound/ });
    expect(within(unbound).getByText(String(SPACE_TYPES.length))).toBeTruthy();
    const bound = screen.getByRole('button', { name: /bindingsFilterBound/ });
    expect(within(bound).getByText('0')).toBeTruthy();
    expect(bound.getAttribute('aria-pressed')).toBe('false');
    expect(
      screen.getByRole('button', { name: /bindingsFilterAll/ }).getAttribute('aria-pressed'),
    ).toBe('true');
  });
});
