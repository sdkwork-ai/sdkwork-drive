import { describe, expect, it } from 'vitest';
import {
  bucketAppIdFromExternalAccountId,
  buildProviderEndpointUrl,
  composeBucketAppId,
  isBucketAppId,
  providerKindDefaultPathStyle,
  providerKindRequiresBucketAppId,
  splitBucketAppId,
} from '../src/utils/providerKindConfig';

describe('provider kind defaults', () => {
  it('builds mainland and overseas Kingsoft KS3 endpoints', () => {
    expect(buildProviderEndpointUrl('kingsoft_ks3', 'BEIJING')).toBe(
      'https://ks3-cn-beijing.ksyuncs.com',
    );
    expect(buildProviderEndpointUrl('kingsoft_ks3', 'HANGZHOU')).toBe(
      'https://ks3-cn-hangzhou.ksyuncs.com',
    );
    expect(buildProviderEndpointUrl('kingsoft_ks3', 'SINGAPORE')).toBe(
      'https://ks3-sgp.ksyuncs.com',
    );
  });

  it('mirrors the server path-style defaults', () => {
    expect(providerKindDefaultPathStyle('minio')).toBe(true);
    expect(providerKindDefaultPathStyle('s3_compatible')).toBe(true);
    expect(providerKindDefaultPathStyle('custom:my-gateway')).toBe(true);
    expect(providerKindDefaultPathStyle('tencent_cos')).toBe(false);
  });

  it('only asks for an APPID on the vendors whose bucket namespace is qualified', () => {
    expect(providerKindRequiresBucketAppId('tencent_cos')).toBe(true);
    expect(providerKindRequiresBucketAppId('tencent_cloud_international')).toBe(true);
    // `custom:<vendor>` resolves to the vendor it names, like the server side.
    expect(providerKindRequiresBucketAppId('custom:tencent_cos')).toBe(true);
    expect(providerKindRequiresBucketAppId('s3_compatible')).toBe(false);
    expect(providerKindRequiresBucketAppId('aliyun_oss')).toBe(false);
  });

  it('splits and recomposes a qualified bucket without mistaking a date for an APPID', () => {
    expect(splitBucketAppId('sdkwork-cos-1253947560')).toEqual({
      bucketName: 'sdkwork-cos',
      appId: '1253947560',
    });
    // A four-digit tail is not an APPID, so the whole name is the base name.
    expect(splitBucketAppId('logs-2024')).toEqual({ bucketName: 'logs-2024', appId: '' });
    expect(composeBucketAppId('sdkwork-cos', '1253947560')).toBe('sdkwork-cos-1253947560');
    expect(composeBucketAppId('sdkwork-cos', '')).toBe('sdkwork-cos');
    // Pasting the full vendor name and filling the APPID must not double it.
    expect(composeBucketAppId('sdkwork-cos-1250000000', '1253947560')).toBe(
      'sdkwork-cos-1253947560',
    );
  });

  it('treats only a plausible numeric account id as an APPID', () => {
    expect(isBucketAppId('1253947560')).toBe(true);
    expect(isBucketAppId('12345678')).toBe(true);
    expect(isBucketAppId('1234567')).toBe(false);
    expect(isBucketAppId('1234567890123')).toBe(false);
    expect(isBucketAppId('cos-main')).toBe(false);
    expect(bucketAppIdFromExternalAccountId(' 1253947560 ')).toBe('1253947560');
    expect(bucketAppIdFromExternalAccountId('')).toBe('');
    expect(bucketAppIdFromExternalAccountId(undefined)).toBe('');
  });
});
