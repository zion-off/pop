import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';
import type { z } from 'zod';
import {
  parseTransports,
  type authenticationResponseSchema,
  type ChallengeKind,
  type registrationResponseSchema,
} from '../../shared/webauthn.ts';
import { randomToken } from '../crypto.ts';
import type { Config } from '../env.ts';
import { HttpError } from '../errors.ts';
import type { ChallengeRepository } from '../repositories/challenges.ts';
import type { CredentialRepository, StoredCredential } from '../repositories/credentials.ts';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const CHALLENGE_ID_BYTES = 16;
const OWNER_USER_NAME = 'owner';
const OWNER_USER_ID = Uint8Array.from(Array.from(OWNER_USER_NAME), (char) => char.charCodeAt(0));

type RegistrationResponse = z.infer<typeof registrationResponseSchema>;
type AuthenticationResponse = z.infer<typeof authenticationResponseSchema>;

type RegistrationKind = Extract<ChallengeKind, 'register-setup' | 'register-add'>;

type Origin = {
  rpId: string;
  rpName: string;
  origin: string;
};

export class WebAuthnService {
  private readonly origin: Origin;
  private readonly credentials: CredentialRepository;
  private readonly challenges: ChallengeRepository;

  constructor(config: Config, credentials: CredentialRepository, challenges: ChallengeRepository) {
    this.origin = { rpId: config.RP_ID, rpName: config.RP_NAME, origin: config.ORIGIN };
    this.credentials = credentials;
    this.challenges = challenges;
  }

  async beginRegistration(kind: RegistrationKind) {
    const existing = await this.credentials.list();
    const options = await generateRegistrationOptions({
      rpName: this.origin.rpName,
      rpID: this.origin.rpId,
      userName: OWNER_USER_NAME,
      userID: OWNER_USER_ID,
      attestationType: 'none',
      excludeCredentials: existing.map((credential) => ({
        id: credential.id,
        transports: credential.transports,
      })),
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
    });
    const challengeId = await this.storeChallenge(options.challenge, kind);
    return { challengeId, options };
  }

  async finishRegistration(
    challengeId: string,
    allowed: readonly RegistrationKind[],
    response: RegistrationResponse,
  ): Promise<{ kind: RegistrationKind; credential: StoredCredential }> {
    const challenge = await this.takeChallenge(challengeId);
    const kind = allowed.find((candidate) => candidate === challenge.kind);
    if (kind === undefined) throw new HttpError(400, 'Challenge does not match this request');

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: this.origin.origin,
      expectedRPID: this.origin.rpId,
      requireUserVerification: true,
    }).catch((error: Error) => {
      console.error('registration verification failed', error.message);
      throw new HttpError(400, 'Passkey registration failed');
    });
    if (!verification.verified) throw new HttpError(400, 'Passkey registration failed');

    const { credential } = verification.registrationInfo;
    return {
      kind,
      credential: {
        id: credential.id,
        publicKey: isoBase64URL.fromBuffer(credential.publicKey),
        counter: credential.counter,
        transports: parseTransports(credential.transports ?? []),
        createdAt: Date.now(),
      },
    };
  }

  async beginLogin() {
    const credentials = await this.credentials.list();
    if (credentials.length === 0) throw new HttpError(409, 'No passkey is registered');
    const options = await generateAuthenticationOptions({
      rpID: this.origin.rpId,
      userVerification: 'required',
      allowCredentials: credentials.map((credential) => ({
        id: credential.id,
        transports: credential.transports,
      })),
    });
    const challengeId = await this.storeChallenge(options.challenge, 'login');
    return { challengeId, options };
  }

  async finishLogin(challengeId: string, response: AuthenticationResponse): Promise<void> {
    const challenge = await this.takeChallenge(challengeId);
    if (challenge.kind !== 'login')
      throw new HttpError(400, 'Challenge does not match this request');

    const credential = await this.credentials.find(response.id);
    if (credential === null) throw new HttpError(401, 'Unknown passkey');

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: this.origin.origin,
      expectedRPID: this.origin.rpId,
      requireUserVerification: true,
      credential: {
        id: credential.id,
        publicKey: isoBase64URL.toBuffer(credential.publicKey),
        counter: credential.counter,
        transports: credential.transports,
      },
    }).catch((error: Error) => {
      console.error('authentication verification failed', error.message);
      throw new HttpError(401, 'Sign-in failed');
    });
    if (!verification.verified) throw new HttpError(401, 'Sign-in failed');

    await this.credentials.updateCounter(credential.id, verification.authenticationInfo.newCounter);
  }

  private async storeChallenge(challenge: string, kind: ChallengeKind): Promise<string> {
    const id = randomToken(CHALLENGE_ID_BYTES);
    await this.challenges.create({ id, challenge, kind, expiresAt: Date.now() + CHALLENGE_TTL_MS });
    return id;
  }

  private async takeChallenge(id: string) {
    const challenge = await this.challenges.take(id, Date.now());
    if (challenge === null) throw new HttpError(400, 'Challenge expired, try again');
    return challenge;
  }
}
