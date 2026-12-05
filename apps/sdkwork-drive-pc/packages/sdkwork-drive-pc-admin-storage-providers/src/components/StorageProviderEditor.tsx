import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { OperationDrawer } from '@sdkwork/ui-pc-react';
import type {
  CreateStorageProviderAccountInput,
  CreateStorageProviderInput,
  ListStorageProviderAccountsInput,
  ListStorageProviderAccountsPageResult,
  StorageProviderAccountView,
  StorageProviderKind,
  StorageProviderVendorCapabilityDefaults,
  StorageProviderVendorCredentialFields,
  StorageProviderView,
  UpdateStorageProviderInput,
} from '../types/storageProviderAdminTypes';
import {
  bucketAppIdFromExternalAccountId,
  buildProviderEndpointUrl,
  composeBucketAppId,
  getAllProviderKindMeta,
  getProviderKindMeta,
  isBucketAppId,
  providerBucketHint,
  providerCredentialLabel,
  providerEndpointIsDerivable,
  providerEndpointMatchesRegion,
  providerKindLabel,
  providerKindDefaultPathStyle,
  providerKindRequiresBucketAppId,
  providerRegionInputMode,
  providerRegionLabel,
  providerVendorCodeForKind,
  resolveProviderKindMeta,
  splitBucketAppId,
} from '../utils/providerKindConfig';
import { isCredentialRefMasked } from '../utils/credentialRefUtils';
import { buildProviderIdWithUuid, createProviderUuidSuffix, resolveProviderKindSlug } from '../utils/providerIdUtils';
import { CHECKBOX_CLASS, INPUT_CLASS, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, SELECT_CLASS } from '../utils/uiPrimitives';
import { StorageProviderCredentialFields } from './StorageProviderCredentialFields';
import { FormNoticeBanner } from './FormNoticeBanner';
import { formatMutationError } from '../utils/mutationError';
import { useTranslation } from '../hooks/useTranslation';

type ModalNotice = { type: 'success' | 'error'; message: string };

/**
 * Rows per account page.
 *
 * The account center's own default, sent explicitly. The picker renders the
 * server's continuation, so the window size is a policy this console states
 * rather than one it silently inherits while dropping the `pageInfo` that came
 * with it.
 */
const ACCOUNT_PAGE_SIZE = 20;

/**
 * Concatenate account lists, keeping the first occurrence of each id.
 *
 * The lists this editor stitches together overlap by construction — a pinned
 * account that a later page also returns — and a duplicate id would both
 * double-render the row and make the picker's "selected" state ambiguous.
 */
function mergeAccountsById(
  leading: readonly StorageProviderAccountView[],
  trailing: readonly StorageProviderAccountView[],
): StorageProviderAccountView[] {
  const seen = new Set<string>();
  const merged: StorageProviderAccountView[] = [];
  for (const account of [...leading, ...trailing]) {
    if (account.id) {
      if (seen.has(account.id)) {
        continue;
      }
      seen.add(account.id);
    }
    merged.push(account);
  }
  return merged;
}

interface StorageProviderEditorProps {
  provider?: StorageProviderView;
  /** Already-taken provider ids; the editor only reads them to avoid a clash. */
  existingProviderIds?: readonly string[];
  /**
   * Vendor credential vocabulary the server returned for each built-in kind
   * when the plane was bootstrapped.
   *
   * Optional and keyed by kind: when present it is the authority for the two
   * field labels and the env-name defaults, because the server is what minted
   * the placeholder account the operator is about to replace. The console's own
   * static catalog (`providerKindConfig.ts`) stays as the fallback for a kind
   * that was never bootstrapped, so the editor never renders an unlabelled form.
   */
  vendorCredentialFields?: Readonly<
    Record<string, StorageProviderVendorCredentialFields | undefined>
  >;
  /**
   * The encryption-mode and storage-class lists the server's contract layer
   * says each built-in kind accepts, keyed by kind.
   *
   * Optional and per-kind: when present, the advanced-controls dropdowns offer
   * exactly these values, which is what stops the console from putting Tencent's
   * editor in front of AWS's `aws:kms` token. The static catalog stays the
   * fallback for a kind the bootstrap never settled, so the controls are never
   * empty merely because the plane was not initialized.
   */
  vendorCapabilities?: Readonly<
    Record<string, StorageProviderVendorCapabilityDefaults | undefined>
  >;
  onClose: () => void;
  onCreateProvider: (input: CreateStorageProviderInput) => Promise<StorageProviderView>;
  onUpdateProvider: (providerId: string, input: UpdateStorageProviderInput) => Promise<StorageProviderView>;
  onRotateCredential: (providerId: string, credentialRef: string) => Promise<StorageProviderView>;
  onProviderSaved?: (provider: StorageProviderView) => void;
  /** Lists reusable platform service-provider accounts for the credential picker. */
  onListProviderAccounts?: (
    input?: ListStorageProviderAccountsInput,
  ) => Promise<ListStorageProviderAccountsPageResult>;
  /** Registers a new reusable account + access key pair in the account center. */
  onCreateProviderAccount?: (
    input: CreateStorageProviderAccountInput,
  ) => Promise<StorageProviderAccountView>;
}

/**
 * Whether the endpoint URL is derived from the region (`auto`) or supplied by
 * the operator (`manual`).
 *
 * `auto` is not a UI flag stored anywhere: it is the statement "this row's host
 * is exactly what the selected region derives". The editor re-derives it on
 * every region change, and drops to `manual` the moment the operator asks to
 * type their own — which is what keeps a self-hosted gateway behind a known
 * vendor from being overwritten by the next region click.
 */
type EndpointMode = 'auto' | 'manual';

/**
 * Form defaults a kind preselects when it is picked on a new provider.
 *
 * The endpoint mode travels with the value: a vendor whose host is a pure
 * function of its region starts in `auto`, so the very first region choice
 * rewrites the URL; a vendor whose host embeds an identifier starts in `manual`
 * with an empty field, because there is nothing the region could derive and a
 * fabricated placeholder would only fail at request time.
 */
function providerKindDefaults(kind: StorageProviderKind) {
  const hint = getProviderKindMeta(kind);
  const derived = buildProviderEndpointUrl(String(kind), hint.regionHint);
  return {
    region: hint.regionHint,
    endpointUrl: hint.features.isLocal ? hint.endpointHint : derived ?? '',
    endpointMode: (derived ? 'auto' : 'manual') as EndpointMode,
    pathStyle: providerKindDefaultPathStyle(String(kind)),
    strictTls: !hint.features.isLocal,
    sseMode: '',
    storageClass: '',
  };
}

export function StorageProviderEditor({
  provider,
  existingProviderIds = [],
  vendorCredentialFields,
  vendorCapabilities,
  onClose,
  onCreateProvider,
  onUpdateProvider,
  onRotateCredential,
  onProviderSaved,
  onListProviderAccounts,
  onCreateProviderAccount,
}: StorageProviderEditorProps) {
  const { t } = useTranslation();
  const isEditing = Boolean(provider);

  const [providerKind, setProviderKind] = useState<StorageProviderKind>('s3_compatible');
  const [customKind, setCustomKind] = useState('');
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [bucket, setBucket] = useState('');
  /**
   * APPID suffix for the vendors whose bucket namespace is account-qualified
   * (Tencent COS). Held separately from {@link bucket} so the operator edits
   * "name" and "APPID" as the two facts the vendor actually defines, while the
   * submitted value stays the single `<name>-<APPID>` string the server stores.
   */
  const [bucketAppId, setBucketAppId] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [endpointMode, setEndpointMode] = useState<EndpointMode>('auto');
  const [pathStyle, setPathStyle] = useState(false);
  const [credentialRef, setCredentialRef] = useState('');
  /**
   * Seed the bound account from the row being edited on the *first* render.
   *
   * Hydrating it only in the mount effect (below) left the credential section
   * reading `providerAccountId === ''` during its own first render, so an
   * account-bound provider opened on the manual key form and every key typed
   * there was discarded on submit. The effect still syncs later provider
   * switches; this only removes the mount-order race.
   */
  const [providerAccountId, setProviderAccountId] = useState(
    provider?.providerAccountId ?? '',
  );
  const [providerAccounts, setProviderAccounts] = useState<StorageProviderAccountView[]>();
  const [accountsNextPageToken, setAccountsNextPageToken] = useState<string | undefined>();
  const [accountsHasMore, setAccountsHasMore] = useState(false);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsLoadingMore, setAccountsLoadingMore] = useState(false);
  const [accountsError, setAccountsError] = useState<string | undefined>();
  /**
   * Accounts this editor registered itself, kept in front of the server page.
   *
   * A create answers with the account it wrote, but the page-1 reload that
   * follows does not necessarily contain it: a vendor that already fills a page
   * sorts the new row past the window. Dropping it there is what makes an
   * operator who just saved an account read "the list cannot find it" and
   * register the same account again. The pin is the server's own projection of
   * the created row, and the reload keeps it until the editor closes.
   */
  const [registeredAccounts, setRegisteredAccounts] = useState<StorageProviderAccountView[]>([]);
  const [showCredential, setShowCredential] = useState(false);
  /**
   * Lifecycle state the form submits.
   *
   * This form edits configuration, not lifecycle: enable/disable is a separate
   * row action. Returning `'active'` unconditionally made every save of a
   * disabled provider silently re-enable it, so the value follows the row being
   * edited and a new provider simply starts active.
   */
  const status = provider?.status ?? 'active';
  const [sseMode, setSseMode] = useState('');
  const [storageClass, setStorageClass] = useState('');
  const [strictTls, setStrictTls] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [providerIdUuid, setProviderIdUuid] = useState(createProviderUuidSuffix);
  const [submitting, setSubmitting] = useState(false);
  const [modalNotice, setModalNotice] = useState<ModalNotice | undefined>();

  const meta = useMemo(() => resolveProviderKindMeta(providerKind), [providerKind]);
  /**
   * Kind string the endpoint/region derivation is keyed on.
   *
   * `custom:<name>` is the wire value for the free-form escape hatch, and it is
   * what the server stores; the catalog resolves it back to the generic custom
   * metadata, which has no region-derived host.
   */
  const effectiveEndpointKind = providerKind === 'custom' ? `custom:${customKind}` : String(providerKind);
  /**
   * The URL the selected region derives, or `undefined` for a vendor whose host
   * embeds an identifier the region cannot supply (MinIO, R2, Oracle, custom).
   */
  const derivedEndpoint = buildProviderEndpointUrl(effectiveEndpointKind, region);
  const endpointDerivable = providerEndpointIsDerivable(effectiveEndpointKind);
  /**
   * Whether this kind addresses its buckets by `<name>-<APPID>`.
   *
   * Mirrors the server's `kind_requires_account_appid`, so the form asks for the
   * one fact the vendor needs instead of relying on the operator to append it to
   * the bucket name by hand.
   */
  const requiresBucketAppId = providerKindRequiresBucketAppId(effectiveEndpointKind);
  const effectiveBucket = requiresBucketAppId
    ? composeBucketAppId(bucket, bucketAppId)
    : bucket;
  /**
   * The row disagrees with itself: a region-derived vendor in `auto` mode whose
   * stored or typed host is not the one that region produces. Editing a
   * provider the bootstrap seeded, or one an operator retargeted by hand, lands
   * here until the region is changed or the endpoint is aligned.
   */
  const endpointMismatch = endpointDerivable
    && endpointMode === 'auto'
    && Boolean(derivedEndpoint)
    && !providerEndpointMatchesRegion(effectiveEndpointKind, region, endpointUrl);
  // The server's vocabulary wins where it exists: it is what named the account
  // the bootstrap already minted. Merged rather than replaced so the console's
  // own placeholders / console link / bucket hint survive — the server only
  // ships the two labels and the two env defaults.
  const credentialFields = useMemo(() => {
    const base = meta.credentialFields;
    if (!base) {
      return undefined;
    }
    const serverFields = vendorCredentialFields?.[String(providerKind)];
    return serverFields ? { ...base, ...serverFields } : base;
  }, [meta.credentialFields, providerKind, vendorCredentialFields]);
  const usesStructuredCredentials = meta.features.structuredCredentials && Boolean(credentialFields);
  // The credential section is account-aware only when the host injected the
  // account-center callbacks; otherwise the panel falls back to manual refs.
  const accountSourceAvailable = Boolean(onListProviderAccounts && onCreateProviderAccount);
  const defaultVendorCode = useMemo(
    () => providerVendorCodeForKind(providerKind === 'custom' ? `custom:${customKind}` : providerKind),
    [providerKind, customKind],
  );

  const reloadProviderAccounts = useCallback(() => {
    if (!onListProviderAccounts) {
      return;
    }
    // The admin plane publishes platform-wide credentials, so the picker lists
    // the platform slice — the same scope the dialog's inline create form
    // registers — and the provider kind's vendor travels to the server, which
    // selects the window *from that vendor's accounts*. Filtering the returned
    // page instead leaves a vendor-only picker empty whenever its rows sort past
    // page 1, which is exactly the state a first-run operator fills by
    // registering an account that then never shows up.
    setAccountsLoading(true);
    setAccountsError(undefined);
    onListProviderAccounts({
      status: 'active',
      scopeType: 'platform',
      vendorCode: defaultVendorCode,
      pageSize: ACCOUNT_PAGE_SIZE,
    })
      .then((page) => {
        setProviderAccounts(page.items);
        setAccountsNextPageToken(page.nextPageToken);
        setAccountsHasMore(page.hasMore);
      })
      .catch(() => setAccountsError(t('accountLoadFailed')))
      .finally(() => setAccountsLoading(false));
  }, [defaultVendorCode, onListProviderAccounts, t]);

  /**
   * Append the account center's next page.
   *
   * Continuation is the operator's own action (`PAGINATION_SPEC.md` §8: render
   * the server's `hasMore`/`nextCursor` instead of prefetching an unbounded
   * array), so a vendor with many accounts costs one request per page actually
   * read.
   */
  const loadMoreProviderAccounts = useCallback(() => {
    if (!onListProviderAccounts || !accountsNextPageToken || accountsLoadingMore) {
      return;
    }
    setAccountsLoadingMore(true);
    setAccountsError(undefined);
    onListProviderAccounts({
      status: 'active',
      scopeType: 'platform',
      vendorCode: defaultVendorCode,
      pageSize: ACCOUNT_PAGE_SIZE,
      pageToken: accountsNextPageToken,
    })
      .then((page) => {
        setProviderAccounts((current) => mergeAccountsById(current ?? [], page.items));
        setAccountsNextPageToken(page.nextPageToken);
        setAccountsHasMore(page.hasMore);
      })
      .catch(() => setAccountsError(t('accountLoadFailed')))
      .finally(() => setAccountsLoadingMore(false));
  }, [accountsLoadingMore, accountsNextPageToken, defaultVendorCode, onListProviderAccounts, t]);

  // What the picker renders: the accounts this editor just registered, then the
  // loaded server pages, each id once.
  const providerAccountOptions = useMemo(
    () => mergeAccountsById(registeredAccounts, providerAccounts ?? []),
    [providerAccounts, registeredAccounts],
  );
  /**
   * APPID the selected account center account already records for Tencent.
   *
   * The cloud account editor stores the provider account identity in
   * `externalAccountId`; for Tencent that is the APPID. Carrying it into the
   * provider form is what makes "configure the account once, reuse it
   * everywhere" true for the one parameter that is otherwise re-typed and
   * easily mistyped.
   */
  const selectedAccountAppId = useMemo(() => {
    const selected = providerAccountOptions.find(
      (account) => account.id === providerAccountId.trim(),
    );
    return bucketAppIdFromExternalAccountId(selected?.externalAccountId);
  }, [providerAccountOptions, providerAccountId]);
  /**
   * Account whose APPID has already been suggested.
   *
   * Tracked so clearing the field deliberately is not undone by the next
   * render: the suggestion fires once per selected account, not for as long as
   * the field happens to be empty.
   */
  const appIdSuggestedFromAccountRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const accountId = providerAccountId.trim();
    if (!requiresBucketAppId || !accountId || !selectedAccountAppId) {
      return;
    }
    if (appIdSuggestedFromAccountRef.current === accountId) {
      return;
    }
    appIdSuggestedFromAccountRef.current = accountId;
    setBucketAppId((current) => (current.trim() ? current : selectedAccountAppId));
  }, [requiresBucketAppId, providerAccountId, selectedAccountAppId]);

  /**
   * Vendor the loaded account window was fetched for.
   *
   * The list is vendor-scoped server-side, so the window is only valid for the
   * vendor that selected it: a kind change (or a `custom:<vendor>` edit) has to
   * re-read it, or the picker keeps showing the previous vendor's accounts.
   * Tracking the key also suppresses the duplicate initial fetch under React
   * strict mode, which is what the old boolean guard existed for.
   */
  const accountsLoadKeyRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!accountSourceAvailable) {
      return;
    }
    if (accountsLoadKeyRef.current === defaultVendorCode) {
      return;
    }
    accountsLoadKeyRef.current = defaultVendorCode;
    reloadProviderAccounts();
  }, [accountSourceAvailable, defaultVendorCode, reloadProviderAccounts]);

  const existingIdSet = useMemo(() => new Set(existingProviderIds), [existingProviderIds]);

  const kindSlug = useMemo(
    () => resolveProviderKindSlug(String(providerKind), customKind, meta.shortLabel),
    [providerKind, customKind, meta.shortLabel],
  );

  const generatedId = useMemo(() => {
    if (isEditing) {
      return provider?.id ?? '';
    }
    if (!kindSlug) {
      return '';
    }
    return buildProviderIdWithUuid(kindSlug, providerIdUuid, existingIdSet);
  }, [isEditing, provider?.id, kindSlug, providerIdUuid, existingIdSet]);

  /**
   * Provider id whose stored state has already been loaded into this form.
   *
   * Hydration is keyed on the id, not on the `provider` object: a host that maps
   * its own record into a fresh view on every parent render (Cloud Router does
   * exactly that) otherwise re-runs hydration on unrelated renders and quietly
   * reverts what the operator had just typed. The id is the row's stable
   * identity; a different id is a different provider and does reset the form.
   */
  const hydratedProviderIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!provider) {
      return;
    }
    if (hydratedProviderIdRef.current === provider.id) {
      return;
    }
    hydratedProviderIdRef.current = provider.id;
    const kind = provider.providerKind as StorageProviderKind;
    if (kind?.startsWith('custom:')) {
      setProviderKind('custom');
      setCustomKind(kind.substring(7));
    } else {
      setProviderKind(kind ?? 's3_compatible');
      setCustomKind('');
    }
    setName(provider.displayName ?? '');
    setRegion(provider.region ?? '');
    // An APPID-qualified kind is stored as one `<name>-<APPID>` string, so the
    // form splits it back into the two facts the operator edits. A stored name
    // whose suffix is not a plausible APPID (cross-account bucket, or a plain
    // name the server will repair) stays whole and is shown as the base name.
    const storedBucket = provider.bucket ?? '';
    const bucketParts = providerKindRequiresBucketAppId(String(kind ?? 's3_compatible'))
      ? splitBucketAppId(storedBucket)
      : { bucketName: storedBucket, appId: '' };
    setBucket(bucketParts.bucketName);
    setBucketAppId(bucketParts.appId);
    setEndpointUrl(provider.endpointUrl ?? '');
    /*
     * A row whose host is a pure function of its region re-derives it on the
     * next region change, exactly like a new provider would. A row pinned at a
     * host the region cannot produce (an operator's own gateway, or a vendor
     * whose host embeds an identifier) stays `manual` so a region click cannot
     * silently repoint it.
     */
    setEndpointMode(
      providerEndpointIsDerivable(String(kind ?? 's3_compatible')) ? 'auto' : 'manual',
    );
    setPathStyle(provider.pathStyle ?? false);
    setCredentialRef(provider.credentialRef ?? '');
    setProviderAccountId(provider.providerAccountId ?? '');
    setSseMode(provider.serverSideEncryptionMode ?? '');
    setStorageClass(provider.defaultStorageClass ?? '');
    setStrictTls(provider.strictTls ?? true);
  }, [provider]);

  useEffect(() => {
    if (provider) {
      return;
    }
    const defaults = providerKindDefaults('s3_compatible');
    setRegion(defaults.region);
    setEndpointUrl(defaults.endpointUrl);
    setEndpointMode(defaults.endpointMode);
    setPathStyle(defaults.pathStyle);
    setStrictTls(defaults.strictTls);
    setSseMode(defaults.sseMode);
    setStorageClass(defaults.storageClass);
  }, [provider]);

  const handleKindChange = (kind: StorageProviderKind) => {
    setProviderKind(kind);
    if (!provider) {
      const wasAppIdKind = providerKindRequiresBucketAppId(effectiveEndpointKind);
      const nextAppIdKind = providerKindRequiresBucketAppId(
        kind === 'custom' ? `custom:${customKind}` : String(kind),
      );
      // The bucket field means "name" only while the kind is APPID-qualified.
      // Crossing that boundary must not lose what the operator has already
      // typed: leaving Tencent folds the APPID into the name, entering it
      // offers the suffix field empty rather than re-splitting a name chosen
      // for another vendor.
      if (wasAppIdKind && !nextAppIdKind) {
        setBucket(composeBucketAppId(bucket, bucketAppId));
        setBucketAppId('');
      } else if (!wasAppIdKind && nextAppIdKind) {
        setBucketAppId('');
      }
      setProviderIdUuid(createProviderUuidSuffix());
      const defaults = providerKindDefaults(kind);
      setRegion(defaults.region);
      setEndpointUrl(defaults.endpointUrl);
      setEndpointMode(defaults.endpointMode);
      setPathStyle(defaults.pathStyle);
      setStrictTls(defaults.strictTls);
      setSseMode(defaults.sseMode);
      setStorageClass(defaults.storageClass);
      setCredentialRef('');
      // The account picker is scoped to the kind's vendor, so an account chosen
      // for the previous vendor is not in the new vendor's list — keeping it
      // selected would bind a credential the operator can no longer see. Kinds
      // that share a vendor (aliyun_oss → alibaba_cloud_international) keep the
      // choice.
      setProviderAccountId((current) =>
        providerVendorCodeForKind(kind) === defaultVendorCode ? current : '',
      );
    }
  };

  /**
   * Drop a validation error on the endpoint once the operator has acted on the
   * field. Leaving a red "does not match the selected region" under a row that
   * was just aligned reads as a live defect rather than a stale one.
   */
  const clearEndpointError = useCallback(() => {
    setErrors((current) => {
      if (!current.endpointUrl) {
        return current;
      }
      const next = { ...current };
      delete next.endpointUrl;
      return next;
    });
  }, []);

  /**
   * Region selection is the one field that cascades into the endpoint.
   *
   * This runs for an edited provider too — that is the defect this handler used
   * to carry: in edit mode the region select moved while the endpoint kept the
   * old host, so a provider showed `ap-beijing` next to a `guangzhou` URL and the
   * save wrote that disagreement to the server. `manual` mode is the operator's
   * explicit opt-out: once they ask to type their own URL, the region no longer
   * rewrites it.
   */
  const handleRegionChange = (nextRegion: string) => {
    clearEndpointError();
    setRegion(nextRegion);
    if (endpointMode !== 'auto') {
      return;
    }
    const nextEndpoint = buildProviderEndpointUrl(effectiveEndpointKind, nextRegion);
    if (!nextEndpoint) {
      return;
    }
    setEndpointUrl(nextEndpoint);
    setStrictTls(nextEndpoint.startsWith('https://'));
  };

  /**
   * Flip between the region-derived URL and an operator-supplied one.
   *
   * Returning to `auto` re-derives immediately instead of merely unlocking the
   * field: the old code only flipped a flag, so a manually edited value survived
   * as "auto" until the next region change and the form could be submitted with
   * a host that no state claimed.
   */
  const handleEndpointModeToggle = () => {
    clearEndpointError();
    if (endpointMode === 'auto') {
      setEndpointMode('manual');
      return;
    }
    if (derivedEndpoint) {
      setEndpointUrl(derivedEndpoint);
      setStrictTls(derivedEndpoint.startsWith('https://'));
    }
    setEndpointMode(endpointDerivable ? 'auto' : 'manual');
  };

  /** Accept the region-derived host for a row that currently disagrees with it. */
  const handleAlignEndpointToRegion = () => {
    if (!derivedEndpoint) {
      return;
    }
    clearEndpointError();
    setEndpointUrl(derivedEndpoint);
    setStrictTls(derivedEndpoint.startsWith('https://'));
    setEndpointMode('auto');
  };

  const handleCredentialRefChange = useCallback((value: string) => {
    setCredentialRef(value);
  }, []);

  // Selecting a reusable account clears the local credential ref so the
  // provider never carries both sources (the server rejects that too).
  const handleProviderAccountIdChange = useCallback((value: string) => {
    setProviderAccountId(value);
    if (value.trim() !== '') {
      setCredentialRef('');
    }
  }, []);

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t('required');
    if (!bucket.trim()) e.bucket = t('required');
    if (requiresBucketAppId) {
      // A typed APPID has to be a plausible one: the server recognises the
      // suffix it receives, so an arbitrary tail would be read as part of the
      // bucket name and the first request would address the wrong account.
      if (bucketAppId.trim() && !isBucketAppId(bucketAppId)) {
        e.bucketAppId = t('appIdInvalid');
      }
      // The composed vendor name — not just the base field — is what the vendor
      // enforces its 63-character limit on.
      if (effectiveBucket.length > 63) {
        e.bucket = t('bucketTooLong');
      }
    }
    if (!meta.features.isLocal && !endpointUrl.trim()) e.endpointUrl = t('required');
    /*
     * A region-derived vendor in `auto` mode must not be saved contradicting
     * itself: the host would be the one the previous region produced while the
     * stored region names a new one, and every request against that provider
     * would go to the wrong endpoint. Both ways out are one click — align to the
     * region, or declare the host manual — so this refuses rather than silently
     * picking one.
     */
    if (endpointMismatch) e.endpointUrl = t('endpointMismatchError');
    if (providerKind === 'custom') {
      // The server/DDL contract for a parameterized kind is
      // `^custom:[a-z0-9_-]{2,32}$`; validating only "non-empty" let names like
      // `My Vendor` through the form and fail as a 422 at submit time.
      const suffix = customKind.trim();
      if (!suffix) {
        e.customKind = t('required');
      } else if (!/^[a-z0-9_-]{2,32}$/.test(suffix)) {
        e.customKind = t('customKindInvalid');
      }
    }
    if (!isEditing && !generatedId.trim()) {
      return false;
    }

    const needsCredential = !isEditing || !provider?.credentialConfigured || !isCredentialRefMasked(credentialRef);
    if (!meta.features.isLocal && needsCredential && usesStructuredCredentials) {
      // Either a reusable account reference or a manual credential ref is
      // required; the two sources are mutually exclusive.
      if (providerAccountId.trim() === '' && !credentialRef.trim()) {
        e.credentialRef = t('credentialRequired');
      }
    } else if (!meta.features.isLocal && needsCredential && !credentialRef.trim()) {
      e.credentialRef = t('credentialRequired');
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const applyProviderSnapshot = (next: StorageProviderView) => {
    const kind = next.providerKind as StorageProviderKind;
    if (kind?.startsWith('custom:')) {
      setProviderKind('custom');
      setCustomKind(kind.substring(7));
    } else {
      setProviderKind(kind ?? 's3_compatible');
      setCustomKind('');
    }
    setName(next.displayName ?? '');
    setRegion(next.region ?? '');
    // The saved row is the server's answer — the APPID it derived or kept —
    // so the form re-reads both halves from it instead of assuming what it
    // submitted is exactly what landed.
    const savedBucketParts = providerKindRequiresBucketAppId(String(kind ?? 's3_compatible'))
      ? splitBucketAppId(next.bucket ?? '')
      : { bucketName: next.bucket ?? '', appId: '' };
    setBucket(savedBucketParts.bucketName);
    setBucketAppId(savedBucketParts.appId);
    setEndpointUrl(next.endpointUrl ?? '');
    // The saved row is the new truth: a region-derived vendor follows its region
    // again, anything else is an operator-supplied host by definition.
    setEndpointMode(
      providerEndpointIsDerivable(String(kind ?? 's3_compatible')) ? 'auto' : 'manual',
    );
    setPathStyle(next.pathStyle ?? false);
    setCredentialRef(next.credentialRef ?? '');
    setSseMode(next.serverSideEncryptionMode ?? '');
    setStorageClass(next.defaultStorageClass ?? '');
    setStrictTls(next.strictTls ?? true);
    onProviderSaved?.(next);
  };

  const runFormAction = async (
    action: () => Promise<StorageProviderView>,
    successMessage: string,
    closeOnSuccess = false,
  ) => {
    setSubmitting(true);
    setModalNotice(undefined);
    try {
      const saved = await action();
      applyProviderSnapshot(saved);
      setModalNotice({ type: 'success', message: successMessage });
      if (closeOnSuccess) {
        window.setTimeout(() => onClose(), 500);
      }
    } catch (error) {
      setModalNotice({
        type: 'error',
        message: formatMutationError(error, t('noticeOperationFailed')),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const doSubmit = () => {
    if (!validate()) return;
    const effectiveKind: StorageProviderKind = providerKind === 'custom' ? `custom:${customKind}` as StorageProviderKind : providerKind;
    // A masked ref (env:*** etc.) is the server's redacted projection of the
    // stored credential; round-tripping it as input would overwrite the real
    // credential reference, so it is omitted (server keeps the current one).
    const credentialPayload =
      credentialRef.trim() && !isCredentialRefMasked(credentialRef) ? credentialRef : undefined;
    // Credential-source projection for account-aware providers: whichever
    // source is active wins, and the other one is explicitly cleared so the
    // server-side switch semantics apply in a single request. Create keeps
    // the strict schema (empty strings omitted); update sends an empty
    // string as the explicit "clear this source" signal.
    const credentialSourceFields = usesStructuredCredentials
      ? {
          credentialRef:
            providerAccountId.trim() !== ''
              ? isEditing ? '' : undefined
              : credentialPayload,
          providerAccountId: providerAccountId.trim() || (isEditing ? '' : undefined),
        }
      : {
          credentialRef: credentialPayload,
        };

    if (provider) {
      void runFormAction(
        () => onUpdateProvider(provider.id, {
          name,
          endpointUrl: endpointUrl || undefined,
          // Same clear semantics as the advanced settings: `""` clears the
          // stored region, while an omitted key keeps it. The form only shows
          // an empty region when the operator emptied it (the selector keeps a
          // stored code that has fallen out of the vendor's list visible).
          region,
          bucket: effectiveBucket,
          pathStyle,
          status,
          // Sent as-is rather than omitted when empty: the update route reads
          // `""` as "clear this setting" and an omitted key as "leave it alone",
          // so omitting made the "None" option in these selects a no-op and an
          // operator could never remove an encryption mode or storage class.
          serverSideEncryptionMode: sseMode,
          defaultStorageClass: storageClass,
          strictTls,
          ...credentialSourceFields,
        }),
        t('noticeUpdated'),
        true,
      );
      return;
    }

    void runFormAction(
      () => onCreateProvider({
        id: generatedId,
        providerKind: effectiveKind,
        name,
        endpointUrl,
        region: region || undefined,
        bucket: effectiveBucket,
        pathStyle,
        status,
        serverSideEncryptionMode: sseMode || undefined,
        defaultStorageClass: storageClass || undefined,
        strictTls,
        ...credentialSourceFields,
      }),
      t('noticeCreated'),
      true,
    );
  };

  const handleRotateCredential = () => {
    if (!provider || !credentialRef.trim() || isCredentialRefMasked(credentialRef)) {
      setModalNotice({ type: 'error', message: t('credentialRequired') });
      return;
    }
    void runFormAction(
      () => onRotateCredential(provider.id, credentialRef.trim()),
      t('noticeRotated'),
    );
  };

  const submit = (e: React.FormEvent) => { e.preventDefault(); doSubmit(); };

  const isLocalFs = meta.features.isLocal;
  const regionInputMode = providerRegionInputMode(meta);
  /**
   * Region options actually rendered: the vendor's published list, plus the
   * row's own stored code when that list no longer carries it.
   *
   * A `<select>` whose value matches no option renders as if the first option
   * were selected while the form still holds the old code — so a vendor that
   * dropped a region would show the operator a region the form is not going to
   * save. Keeping the stored code as an extra option means what is visible is
   * always what is submitted.
   */
  const regionOptions = useMemo(() => {
    if (regionInputMode !== 'select') {
      return meta.regions;
    }
    if (region && meta.regions.some((option) => option.value === region)) {
      return meta.regions;
    }
    // Unknown or empty stored code: keep it visible as its own option so the
    // selector shows the value the form will submit, rather than silently
    // displaying the first option of a list the row is not on.
    return [{ value: region, label: region || t('none') }, ...meta.regions];
  }, [meta.regions, region, regionInputMode, t]);
  /**
   * The endpoint may be typed only when nothing derives it: a manually chosen
   * host, or an `auto` row whose region is still empty (so there is no derived
   * value to show yet, and a read-only empty field would be a dead end).
   */
  const endpointReadOnly = endpointDerivable && endpointMode === 'auto' && Boolean(derivedEndpoint);
  // The server's contract table wins where the bootstrap settled this kind: it
  // is the same source `capabilities_for_provider` reports, so the dropdown can
  // no longer offer a token the vendor rejects (the "Tencent's editor shows
  // aws:kms" drift). The console's own catalog stays the fallback for a kind
  // whose capabilities were never fetched — a narrower list is always safe,
  // because every value in it is one the server would accept.
  const serverCapabilities = vendorCapabilities?.[String(providerKind)];
  const sseModes = !meta.features.hasSse
    ? []
    : serverCapabilities
      ? serverCapabilities.serverSideEncryptionModes
      : providerKind === 'custom'
        ? ['AES256']
        : meta.sseModes;
  const storageClasses = !meta.features.hasStorageClass
    ? []
    : serverCapabilities
      ? serverCapabilities.storageClasses
      : providerKind === 'custom'
        ? ['STANDARD']
        : meta.storageClasses;
  const allKinds = getAllProviderKindMeta();

  return (
    <OperationDrawer
      description={
        isEditing
          ? `${providerKindLabel(t, meta)} / ${provider?.id ?? ''}`
          : t('stepType')
      }
      footer={(
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className={`flex h-6 w-6 items-center justify-center rounded text-[9px] font-bold ${meta.bgClass} ${meta.textClass}`}>{meta.icon}</div>
            <span className="truncate text-xs text-neutral-500">{providerKindLabel(t, meta)}</span>
          </div>
          <div className="ml-auto flex shrink-0 gap-2">
            <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={submitting} onClick={onClose}>{t('cancel')}</button>
            <button type="submit" className={PRIMARY_BUTTON_CLASS} disabled={submitting} form="storage-provider-editor-form">
              {submitting ? t('saving') : provider ? t('save') : t('create')}
            </button>
          </div>
        </div>
      )}
      onOpenChange={(open) => { if (!open && !submitting) onClose(); }}
      open
      size="full"
      slotProps={{ body: { className: 'overflow-hidden p-0 xl:p-0' } }}
      title={provider ? t('editorEditTitle') : t('editorNewTitle')}
    >
        <form id="storage-provider-editor-form" onSubmit={submit} className="flex h-full min-h-0 flex-col overflow-hidden sm:flex-row">
          {!isEditing && (
            <div className="w-full shrink-0 overflow-x-auto border-b border-neutral-100 bg-neutral-50 px-3 py-2.5 dark:border-neutral-800 dark:bg-neutral-950 sm:!w-64 sm:overflow-y-auto sm:border-b-0 sm:border-r sm:py-3">
              <div className="mb-2 px-1 text-[10px] font-semibold text-neutral-400 dark:text-neutral-500">
                {t('stepType')}
              </div>
              <div className="flex gap-1 sm:!block sm:space-y-1">
                {allKinds.map((k) => {
                  const active = providerKind === k.value;
                  return (
                    <button
                      key={k.value}
                      type="button"
                      onClick={() => handleKindChange(k.value)}
                      className={`flex min-w-[156px] flex-none items-center gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors sm:w-full sm:min-w-0 ${
                        active
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                          : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded text-[10px] font-bold ${active ? 'bg-blue-200 text-blue-800 dark:bg-blue-800 dark:text-blue-200' : `${k.bgClass} ${k.textClass}`}`}>
                        {k.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium">{k.shortLabel}</div>
                        <div className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                          {k.features.isLocal ? t('localDiskHint') : k.endpointHint.replace('https://', '')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {modalNotice && (
                <FormNoticeBanner
                  type={modalNotice.type}
                  message={modalNotice.message}
                  onDismiss={() => setModalNotice(undefined)}
                />
              )}
              {isEditing && (
                <div className="mb-4 flex items-center gap-2.5">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold ${meta.bgClass} ${meta.textClass}`}>{meta.icon}</div>
                  <div>
                    <div className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{providerKindLabel(t, meta)}</div>
                    <div className="font-mono text-[11px] text-neutral-500">{provider?.id}</div>
                  </div>
                </div>
              )}

              {!isEditing && providerKind === 'custom' && (
                <div className="mb-4">
                  <Field label={t('customKind')} error={errors.customKind}>
                    <input value={customKind} onChange={(e) => setCustomKind(e.target.value)} className={INPUT_CLASS} placeholder={t('customKindPlaceholder')} />
                  </Field>
                </div>
              )}

              <FormSection title={t('stepConnection')}>
                <Field label={t('displayName')} error={errors.name}>
                  <input value={name} onChange={(e) => setName(e.target.value)} className={INPUT_CLASS} placeholder={t('displayNamePlaceholder')} />
                </Field>
              </FormSection>

              <FormSection title={isLocalFs ? t('localPathSection') : t('endpointRegionSection')}>
                {isLocalFs ? (
                  <Field label={t('endpointUrl')} error={errors.endpointUrl}>
                    <input value={endpointUrl} onChange={(e) => setEndpointUrl(e.target.value)} className={`${INPUT_CLASS} font-mono text-xs`} placeholder="/var/data/drive-storage" spellCheck={false} />
                  </Field>
                ) : (
                  <>
                    {regionInputMode !== 'hidden' && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Field label={t('region')}>
                          {regionInputMode === 'select' ? (
                            <select data-testid="storage-provider-region" value={region} onChange={(e) => handleRegionChange(e.target.value)} className={SELECT_CLASS}>
                              {regionOptions.map((r) => <option key={r.value} value={r.value}>{providerRegionLabel(t, String(meta.value), r)}</option>)}
                            </select>
                          ) : (
                            <input
                              data-testid="storage-provider-region"
                              value={region}
                              onChange={(e) => handleRegionChange(e.target.value)}
                              readOnly={regionInputMode === 'fixed'}
                              className={`${INPUT_CLASS} font-mono text-xs ${regionInputMode === 'fixed' ? 'bg-neutral-50 dark:bg-neutral-800' : ''}`}
                              placeholder={meta.regionHint}
                              spellCheck={false}
                            />
                          )}
                          {regionInputMode === 'text' && (
                            <span className="mt-0.5 text-[10px] text-neutral-400">{t('regionFreeTextHint')}</span>
                          )}
                        </Field>
                      </div>
                    )}
                    <div className={regionInputMode !== 'hidden' ? 'mt-3' : ''}>
                      <Field label={t('endpointUrl')} error={errors.endpointUrl}>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                          <input
                            data-testid="storage-provider-endpoint"
                            value={endpointUrl}
                            onChange={(e) => {
                              const value = e.target.value;
                              clearEndpointError();
                              setEndpointUrl(value);
                              if (value.startsWith('http://')) {
                                setStrictTls(false);
                              } else if (value.startsWith('https://')) {
                                setStrictTls(true);
                              }
                            }}
                            readOnly={endpointReadOnly}
                            className={`${INPUT_CLASS} min-w-0 flex-1 font-mono text-xs ${endpointReadOnly ? 'bg-neutral-50 dark:bg-neutral-800' : ''}`}
                            placeholder={meta.endpointHint}
                            spellCheck={false}
                          />
                          {endpointDerivable && (
                            <button
                              type="button"
                              className={`${SECONDARY_BUTTON_CLASS} shrink-0`}
                              onClick={handleEndpointModeToggle}
                            >
                              {endpointMode === 'auto' ? t('endpointOverride') : t('endpointAuto')}
                            </button>
                          )}
                        </div>
                        {endpointDerivable && endpointMode === 'auto' && (
                          endpointMismatch && derivedEndpoint ? (
                            <div className="mt-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[10px] leading-relaxed text-amber-700 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                              <div>{t('endpointMismatch', { endpoint: derivedEndpoint })}</div>
                              <button
                                type="button"
                                className="mt-1 font-semibold underline underline-offset-2 hover:no-underline"
                                onClick={handleAlignEndpointToRegion}
                              >
                                {t('endpointAlignRegion')}
                              </button>
                            </div>
                          ) : (
                            <span className="mt-0.5 text-[10px] text-neutral-400">{t('endpointAutoFilled')}</span>
                          )
                        )}
                        {endpointDerivable && endpointMode === 'manual' && (
                          <span className="mt-0.5 text-[10px] text-neutral-400">{t('endpointManualOverride')}</span>
                        )}
                        {!endpointDerivable && (
                          <span className="mt-0.5 text-[10px] text-neutral-400">{t('endpointOperatorHost')}</span>
                        )}
                      </Field>
                    </div>
                  </>
                )}

                <div className="mt-3">
                  <div className={requiresBucketAppId ? 'grid grid-cols-1 gap-3 sm:grid-cols-2' : ''}>
                    <Field
                      label={requiresBucketAppId ? t('bucketBase') : t('bucket')}
                      error={errors.bucket}
                    >
                      <input
                        data-testid="storage-provider-bucket"
                        value={bucket}
                        onChange={(e) => setBucket(e.target.value)}
                        className={INPUT_CLASS}
                        placeholder={t('bucketPlaceholder')}
                      />
                      {meta.credentialFields?.bucketHint && (
                        <span className="mt-0.5 text-[10px] text-neutral-400">
                          {t('bucketNamingHint')}: {providerBucketHint(t, meta.credentialFields)}
                        </span>
                      )}
                    </Field>
                    {requiresBucketAppId && (
                      <Field label={t('appId')} error={errors.bucketAppId}>
                        <input
                          data-testid="storage-provider-appid"
                          value={bucketAppId}
                          onChange={(e) => setBucketAppId(e.target.value)}
                          className={`${INPUT_CLASS} font-mono text-xs`}
                          inputMode="numeric"
                          placeholder={t('appIdPlaceholder')}
                          spellCheck={false}
                        />
                      </Field>
                    )}
                  </div>
                  {requiresBucketAppId && (
                    <div className="mt-1 flex flex-col gap-0.5">
                      <span className="text-[10px] leading-relaxed text-neutral-400">
                        {t('appIdHint')}
                      </span>
                      {effectiveBucket
                        && (!bucketAppId.trim() || isBucketAppId(bucketAppId)) && (
                        <span className="font-mono text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                          {t('appIdBucketPreview', { bucket: effectiveBucket })}
                        </span>
                      )}
                      {!bucketAppId.trim() && (
                        <span className="text-[10px] leading-relaxed text-amber-600 dark:text-amber-400">
                          {t('appIdMissingHint')}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {!isLocalFs && usesStructuredCredentials && credentialFields && (
                  <div className="mt-4">
                    <StorageProviderCredentialFields
                      credentialFields={credentialFields}
                      credentialRef={credentialRef}
                      isEditing={isEditing}
                      credentialConfigured={provider?.credentialConfigured}
                      error={errors.credentialRef}
                      onCredentialRefChange={handleCredentialRefChange}
                      accountSourceEnabled={accountSourceAvailable}
                      providerAccountId={providerAccountId}
                      onProviderAccountIdChange={handleProviderAccountIdChange}
                      providerAccounts={providerAccountOptions}
                      accountsLoading={accountsLoading}
                      accountsHasMore={accountsHasMore}
                      accountsLoadingMore={accountsLoadingMore}
                      onLoadMoreProviderAccounts={loadMoreProviderAccounts}
                      accountsError={accountsError}
                      onReloadProviderAccounts={reloadProviderAccounts}
                      onCreateProviderAccount={async (input) => {
                        if (!onCreateProviderAccount) {
                          throw new Error(t('accountLoadFailed'));
                        }
                        const created = await onCreateProviderAccount(input);
                        // Pin the created row before the reload lands, so the
                        // summary row and the picker can both resolve it even
                        // when the vendor's first page does not reach it.
                        if (created.id) {
                          setRegisteredAccounts((current) =>
                            mergeAccountsById([created], current),
                          );
                        }
                        return created;
                      }}
                      // Kind ↔ vendor linkage: the picker only lists (and its
                      // create form only registers) accounts of the vendor this
                      // provider kind maps to, e.g. an Aliyun OSS provider sees
                      // Aliyun accounts only. The same linkage travels to the
                      // server as the `vendorCode` window filter.
                      allowedVendorCodes={[defaultVendorCode]}
                      defaultVendorCode={defaultVendorCode}
                    />
                  </div>
                )}

                {effectiveEndpointKind === 'ibm_cos' && accountSourceAvailable && (
                  <p className="mt-2 text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                    {t('ibmInstanceIdHint')}
                  </p>
                )}

                {!isLocalFs && !usesStructuredCredentials && (
                  <div className="mt-3">
                    <Field label={providerCredentialLabel(t, meta) || t('credentialRef')} error={errors.credentialRef}>
                      <div className="relative">
                        <input
                          value={credentialRef}
                          onChange={(e) => setCredentialRef(e.target.value)}
                          type={showCredential ? 'text' : 'password'}
                          className={`${INPUT_CLASS} pr-9 font-mono text-xs`}
                          placeholder={meta.credentialHint}
                        />
                        <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300" aria-label={showCredential ? t('hideCredential') : t('showCredential')} title={showCredential ? t('hideCredential') : t('showCredential')} onClick={() => setShowCredential(!showCredential)}>
                          {showCredential ? <EyeOff aria-hidden="true" size={16} /> : <Eye aria-hidden="true" size={16} />}
                        </button>
                      </div>
                      <span className="mt-0.5 text-[10px] text-neutral-400">{t('credentialFormats')}</span>
                    </Field>
                  </div>
                )}

                {!isLocalFs && (
                  <div className="mt-3 flex flex-wrap gap-4">
                    {meta.features.hasPathStyle && (
                      <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                        <input type="checkbox" className={CHECKBOX_CLASS} checked={pathStyle} onChange={(e) => setPathStyle(e.target.checked)} />
                        {t('pathStyle')}
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                      <input type="checkbox" className={CHECKBOX_CLASS} checked={strictTls} onChange={(e) => setStrictTls(e.target.checked)} />
                      {t('strictTls')}
                    </label>
                  </div>
                )}
              </FormSection>

              {(sseModes.length > 0 || storageClasses.length > 0) && (
                <FormSection title={t('stepAdvanced')}>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {sseModes.length > 0 && <Field label={t('sseMode')}><select data-testid="storage-provider-sse-mode" value={sseMode} onChange={(e) => setSseMode(e.target.value)} className={SELECT_CLASS}><option value="">{t('none')}</option>{sseModes.map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>}
                    {storageClasses.length > 0 && <Field label={t('defaultStorageClass')}><select data-testid="storage-provider-storage-class" value={storageClass} onChange={(e) => setStorageClass(e.target.value)} className={SELECT_CLASS}><option value="">{t('providerDefault')}</option>{storageClasses.map((c) => <option key={c} value={c}>{c}</option>)}</select></Field>}
                  </div>
                  {isEditing && usesStructuredCredentials && credentialRef && !isCredentialRefMasked(credentialRef) && (
                    <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-amber-800 dark:text-amber-200">{t('credentialRotation')}</div>
                          <div className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">{t('credentialRotationDesc')}</div>
                        </div>
                        <button type="button" className="rounded-md border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-100" disabled={submitting} onClick={handleRotateCredential}>{t('rotateRef')}</button>
                      </div>
                    </div>
                  )}
                </FormSection>
              )}
            </div>

          </div>
        </form>
    </OperationDrawer>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="mb-3 border-b border-neutral-100 pb-1.5 dark:border-neutral-800">
        <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function Field({ label, children, error }: { label: string; children: React.ReactNode; error?: string }) {
  return <label className="flex flex-col gap-1"><span className="text-xs font-medium text-neutral-600 dark:text-neutral-300">{label}</span>{children}{error && <span className="text-[11px] text-red-500">{error}</span>}</label>;
}
