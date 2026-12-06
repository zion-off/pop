// Generates the VAPID key pair and the setup token.
//
//   node scripts/keygen.ts         writes .dev.vars for local development
//   node scripts/keygen.ts --ssm   stores them as app secrets for the deploy
//
// Secret values are never printed. The SSM mode refuses to overwrite existing
// parameters, because replacing the VAPID keys silently breaks every push
// subscription.
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

const SSM_REGION = 'ap-southeast-2';
const SSM_PREFIX = '/deploy/pop';
const DEV_VARS_PATH = new URL('../.dev.vars', import.meta.url);
const SETUP_TOKEN_BYTES = 24;

type Mode = 'dev-vars' | 'ssm';

type Secrets = {
  setupToken: string;
  vapidPublicKey: string;
  vapidPrivateKey: string;
};

function parseMode(args: readonly string[]): Mode {
  return args.includes('--ssm') ? 'ssm' : 'dev-vars';
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).toString(
    'base64url',
  );
}

async function generateSecrets(): Promise<Secrets> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
  ]);
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  if (privateJwk.d === undefined) throw new Error('Generated key has no private part');
  return {
    setupToken: toBase64Url(crypto.getRandomValues(new Uint8Array(SETUP_TOKEN_BYTES))),
    vapidPublicKey: toBase64Url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    vapidPrivateKey: privateJwk.d,
  };
}

function writeDevVars(secrets: Secrets): void {
  if (existsSync(DEV_VARS_PATH))
    throw new Error('.dev.vars already exists. Delete it to regenerate.');
  writeFileSync(
    DEV_VARS_PATH,
    [
      `SETUP_TOKEN=${secrets.setupToken}`,
      `VAPID_PUBLIC_KEY=${secrets.vapidPublicKey}`,
      `VAPID_PRIVATE_KEY=${secrets.vapidPrivateKey}`,
      '',
    ].join('\n'),
  );
  console.log('Wrote .dev.vars');
}

function putParameter(name: string, value: string, type: 'String' | 'SecureString'): void {
  const result = spawnSync(
    'aws',
    [
      'ssm',
      'put-parameter',
      '--region',
      SSM_REGION,
      '--type',
      type,
      '--name',
      `${SSM_PREFIX}/${name}`,
      '--value',
      value,
    ],
    { stdio: ['ignore', 'ignore', 'inherit'] },
  );
  if (result.status !== 0) throw new Error(`Could not store ${name}`);
  console.log(`Stored ${SSM_PREFIX}/${name}`);
}

function storeInSsm(secrets: Secrets): void {
  putParameter('TF_VAR_vapid_private_key', secrets.vapidPrivateKey, 'SecureString');
  putParameter('TF_VAR_vapid_public_key', secrets.vapidPublicKey, 'String');
  putParameter('TF_VAR_setup_token', secrets.setupToken, 'SecureString');
}

const secrets = await generateSecrets();
const mode = parseMode(process.argv.slice(2));
if (mode === 'ssm') storeInSsm(secrets);
else writeDevVars(secrets);
