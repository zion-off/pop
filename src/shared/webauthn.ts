import { z } from 'zod';

export const transportSchema = z.enum([
  'ble',
  'cable',
  'hybrid',
  'internal',
  'nfc',
  'smart-card',
  'usb',
]);

const base64UrlSchema = z.string().min(1);

const clientExtensionResultsSchema = z.object({
  appid: z.boolean().optional(),
  credProps: z.object({ rk: z.boolean().optional() }).optional(),
  hmacCreateSecret: z.boolean().optional(),
});

const authenticatorAttachmentSchema = z.enum(['cross-platform', 'platform']);

export const registrationResponseSchema = z.object({
  id: base64UrlSchema,
  rawId: base64UrlSchema,
  response: z.object({
    clientDataJSON: base64UrlSchema,
    attestationObject: base64UrlSchema,
    authenticatorData: base64UrlSchema.optional(),
    transports: z.array(z.string()).transform(parseTransports).optional(),
    publicKeyAlgorithm: z.number().optional(),
    publicKey: base64UrlSchema.optional(),
  }),
  authenticatorAttachment: authenticatorAttachmentSchema.optional(),
  clientExtensionResults: clientExtensionResultsSchema,
  type: z.literal('public-key'),
});

export const authenticationResponseSchema = z.object({
  id: base64UrlSchema,
  rawId: base64UrlSchema,
  response: z.object({
    clientDataJSON: base64UrlSchema,
    authenticatorData: base64UrlSchema,
    signature: base64UrlSchema,
    userHandle: base64UrlSchema.optional(),
  }),
  authenticatorAttachment: authenticatorAttachmentSchema.optional(),
  clientExtensionResults: clientExtensionResultsSchema,
  type: z.literal('public-key'),
});

const credentialDescriptorSchema = z.object({
  id: base64UrlSchema,
  type: z.literal('public-key'),
  transports: z.array(transportSchema).optional(),
});

const userVerificationSchema = z.enum(['required', 'preferred', 'discouraged']);

export const creationOptionsSchema = z.object({
  rp: z.object({ name: z.string(), id: z.string().optional() }),
  user: z.object({ id: base64UrlSchema, name: z.string(), displayName: z.string() }),
  challenge: base64UrlSchema,
  pubKeyCredParams: z.array(z.object({ alg: z.number(), type: z.literal('public-key') })),
  timeout: z.number().optional(),
  excludeCredentials: z.array(credentialDescriptorSchema).optional(),
  authenticatorSelection: z
    .object({
      authenticatorAttachment: authenticatorAttachmentSchema.optional(),
      requireResidentKey: z.boolean().optional(),
      residentKey: z.enum(['discouraged', 'preferred', 'required']).optional(),
      userVerification: userVerificationSchema.optional(),
    })
    .optional(),
  attestation: z.enum(['direct', 'enterprise', 'indirect', 'none']).optional(),
});

export const requestOptionsSchema = z.object({
  challenge: base64UrlSchema,
  timeout: z.number().optional(),
  rpId: z.string().optional(),
  allowCredentials: z.array(credentialDescriptorSchema).optional(),
  userVerification: userVerificationSchema.optional(),
});

export const challengeKindSchema = z.enum(['register-setup', 'register-add', 'login']);
export type ChallengeKind = z.infer<typeof challengeKindSchema>;

export const registerOptionsBodySchema = z.object({
  setupToken: z.string().max(200).optional(),
});

export const registerVerifyBodySchema = z.object({
  challengeId: z.string().min(1),
  response: registrationResponseSchema,
});

export const loginVerifyBodySchema = z.object({
  challengeId: z.string().min(1),
  response: authenticationResponseSchema,
});

export const registrationOptionsResponseSchema = z.object({
  challengeId: z.string(),
  options: creationOptionsSchema,
});

export const loginOptionsResponseSchema = z.object({
  challengeId: z.string(),
  options: requestOptionsSchema,
});

export type Transport = z.infer<typeof transportSchema>;

// Keeps the transports this app knows and drops the rest.
export function parseTransports(values: readonly string[]): Transport[] {
  return values.flatMap((value) => {
    const parsed = transportSchema.safeParse(value);
    return parsed.success ? [parsed.data] : [];
  });
}
