import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveConfig } from '../src/worker/env.ts';

const base = {
  VAPID_PUBLIC_KEY: 'public',
  VAPID_PRIVATE_KEY: 'private',
  RP_NAME: 'pop',
};

describe('resolveConfig', () => {
  it('derives the address from the request when none is configured', () => {
    const config = resolveConfig(base, 'https://pop.example.workers.dev/api/auth/status?x=1');

    assert.equal(config.ORIGIN, 'https://pop.example.workers.dev');
    assert.equal(config.RP_ID, 'pop.example.workers.dev');
    assert.equal(config.VAPID_SUBJECT, 'https://pop.example.workers.dev');
  });

  it('keeps the port in the derived origin but not in the relying party id', () => {
    const config = resolveConfig(base, 'http://localhost:5173/api/messages');

    assert.equal(config.ORIGIN, 'http://localhost:5173');
    assert.equal(config.RP_ID, 'localhost');
  });

  it('uses configured values over the request host', () => {
    const config = resolveConfig(
      {
        ...base,
        ORIGIN: 'https://pop.zzzzion.com',
        RP_ID: 'zzzzion.com',
        VAPID_SUBJECT: 'mailto:ops@example.com',
      },
      'https://pop.example.workers.dev/api/send',
    );

    assert.equal(config.ORIGIN, 'https://pop.zzzzion.com');
    assert.equal(config.RP_ID, 'zzzzion.com');
    assert.equal(config.VAPID_SUBJECT, 'mailto:ops@example.com');
  });

  it('derives the relying party id and subject from a configured origin', () => {
    const config = resolveConfig(
      { ...base, ORIGIN: 'https://pop.zzzzion.com' },
      'https://pop.example.workers.dev/',
    );

    assert.equal(config.RP_ID, 'pop.zzzzion.com');
    assert.equal(config.VAPID_SUBJECT, 'https://pop.zzzzion.com');
  });

  it('uses a placeholder contact when the derived origin is not https', () => {
    const config = resolveConfig(base, 'http://localhost:5173/api/messages');

    assert.equal(config.VAPID_SUBJECT, 'mailto:dev@localhost.invalid');
  });

  it('reduces a configured origin to scheme, host and port', () => {
    const config = resolveConfig(
      { ...base, ORIGIN: 'https://pop.zzzzion.com/app/' },
      'https://pop.example.workers.dev/',
    );

    assert.equal(config.ORIGIN, 'https://pop.zzzzion.com');
    assert.equal(config.RP_ID, 'pop.zzzzion.com');
  });

  it('rejects an environment without push keys', () => {
    const { VAPID_PRIVATE_KEY: _removed, ...withoutPrivateKey } = base;

    assert.throws(() =>
      resolveConfig(
        withoutPrivateKey as unknown as Parameters<typeof resolveConfig>[0],
        'https://pop.example.workers.dev/',
      ),
    );
  });
});
