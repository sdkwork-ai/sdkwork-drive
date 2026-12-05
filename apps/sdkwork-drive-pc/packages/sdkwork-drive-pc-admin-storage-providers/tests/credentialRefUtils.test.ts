import { describe, expect, it } from 'vitest';
import {
  buildCredentialRef,
  isCredentialRefMasked,
  parseCredentialRef,
} from '../src/utils/credentialRefUtils';
import { buildProviderEndpointUrl } from '../src/utils/providerKindConfig';

describe('credentialRefUtils', () => {
  it('builds and parses plain credential refs', () => {
    const ref = buildCredentialRef('direct', {
      accessKey: 'AKID123',
      secretKey: 'secret456',
    });
    expect(ref).toBe('plain:AKID123:secret456');
    expect(parseCredentialRef(ref!)).toEqual({
      mode: 'direct',
      direct: { accessKey: 'AKID123', secretKey: 'secret456', sessionToken: undefined },
    });
  });

  /**
   * The console must never author an environment-sourced storage credential.
   *
   * The server rejects `env:` because the process environment is not a
   * tenant-scoped secret store; a seeded `env:` reference with a blank variable
   * is exactly what produced a bare `AccessDenied` from the vendor on the
   * storage-initialize action. Offering the mode in the UI would build a form
   * that can only fail on save, so it is gone and a legacy value is surfaced as
   * something the operator must replace.
   */
  it('never builds env credential refs and surfaces a legacy one as replaceable', () => {
    const legacy = parseCredentialRef('env:COS_SECRET_ID:COS_SECRET_KEY');
    expect(legacy?.mode).toBe('secret');
    expect(legacy?.env).toEqual({ accessKeyEnv: 'COS_SECRET_ID', secretKeyEnv: 'COS_SECRET_KEY' });

    // Round-tripping a legacy value through the builder must not reproduce it.
    const rebuilt = buildCredentialRef(legacy!.mode, { secretRef: 'production/cos-main' });
    expect(rebuilt).toBe('secret:production/cos-main');
  });

  it('detects masked credential refs from admin API responses', () => {
    expect(isCredentialRefMasked('plain:***')).toBe(true);
    expect(isCredentialRefMasked('env:***')).toBe(true);
    expect(isCredentialRefMasked('secret:***')).toBe(true);
    expect(isCredentialRefMasked('plain:AKID:secret')).toBe(false);
  });
});

describe('buildProviderEndpointUrl', () => {
  it('builds Tencent COS endpoints from region', () => {
    expect(buildProviderEndpointUrl('tencent_cos', 'ap-guangzhou')).toBe(
      'https://cos.ap-guangzhou.myqcloud.com',
    );
    expect(buildProviderEndpointUrl('tencent_cos', 'ap-shanghai')).toBe(
      'https://cos.ap-shanghai.myqcloud.com',
    );
  });

  it('builds Volcengine TOS endpoints from region', () => {
    expect(buildProviderEndpointUrl('volcengine_tos', 'cn-beijing')).toBe(
      'https://tos-cn-beijing.volces.com',
    );
    expect(buildProviderEndpointUrl('volcengine_tos', 'cn-shanghai')).toBe(
      'https://tos-cn-shanghai.volces.com',
    );
  });

  it('builds AWS S3 endpoints from region', () => {
    // Every region keeps its regional host, `us-east-1` included: the server's
    // bootstrap row stores the regional form, so deriving the global alias would
    // make the editor disagree with the row it just read.
    expect(buildProviderEndpointUrl('s3_compatible', 'us-east-1')).toBe(
      'https://s3.us-east-1.amazonaws.com',
    );
    expect(buildProviderEndpointUrl('s3_compatible', 'ap-southeast-1')).toBe(
      'https://s3.ap-southeast-1.amazonaws.com',
    );
  });

  it('builds Aliyun OSS endpoints from region', () => {
    expect(buildProviderEndpointUrl('aliyun_oss', 'cn-hangzhou')).toBe(
      'https://oss-cn-hangzhou.aliyuncs.com',
    );
  });

  it('builds Huawei OBS endpoints from region', () => {
    expect(buildProviderEndpointUrl('huawei_obs', 'cn-north-1')).toBe(
      'https://obs.cn-north-1.myhuaweicloud.com',
    );
  });
});
