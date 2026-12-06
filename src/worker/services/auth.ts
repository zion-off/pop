import type { z } from 'zod';
import type { AppState, Passkey } from '../../shared/schemas.ts';
import type {
  authenticationResponseSchema,
  registrationResponseSchema,
} from '../../shared/webauthn.ts';
import { HttpError } from '../errors.ts';
import type { CredentialRepository } from '../repositories/credentials.ts';
import type { SessionService, IssuedSession } from './sessions.ts';
import type { SetupGate } from './setupGate.ts';
import type { WebAuthnService } from './webauthn.ts';

type RegistrationResponse = z.infer<typeof registrationResponseSchema>;
type AuthenticationResponse = z.infer<typeof authenticationResponseSchema>;

type RegistrationOutcome = { kind: 'setup'; session: IssuedSession } | { kind: 'added' };

export class AuthService {
  private readonly webauthn: WebAuthnService;
  private readonly gate: SetupGate;
  private readonly sessions: SessionService;
  private readonly credentials: CredentialRepository;

  constructor(
    webauthn: WebAuthnService,
    gate: SetupGate,
    sessions: SessionService,
    credentials: CredentialRepository,
  ) {
    this.webauthn = webauthn;
    this.gate = gate;
    this.sessions = sessions;
    this.credentials = credentials;
  }

  async state(sessionToken: string | undefined): Promise<AppState> {
    const [registered, authenticated] = await Promise.all([
      this.isRegistered(),
      this.sessions.isValid(sessionToken),
    ]);
    return { registered, authenticated };
  }

  async beginRegistration(setupToken: string | undefined, authenticated: boolean) {
    if (!(await this.isRegistered())) {
      if (!(await this.gate.accepts(setupToken))) throw new HttpError(403, 'Invalid setup token');
      return this.webauthn.beginRegistration('register-setup');
    }
    if (!authenticated) throw new HttpError(401, 'Sign in to add a passkey');
    return this.webauthn.beginRegistration('register-add');
  }

  async finishRegistration(
    challengeId: string,
    response: RegistrationResponse,
    authenticated: boolean,
  ): Promise<RegistrationOutcome> {
    const { kind, credential } = await this.webauthn.finishRegistration(
      challengeId,
      authenticated ? ['register-add'] : ['register-setup'],
      response,
    );
    if (kind === 'register-add') {
      await this.credentials.insert(credential);
      return { kind: 'added' };
    }
    if (!(await this.credentials.insertIfEmpty(credential))) {
      throw new HttpError(409, 'A passkey is already registered');
    }
    return { kind: 'setup', session: await this.sessions.create() };
  }

  beginLogin() {
    return this.webauthn.beginLogin();
  }

  async finishLogin(challengeId: string, response: AuthenticationResponse): Promise<IssuedSession> {
    await this.webauthn.finishLogin(challengeId, response);
    return this.sessions.create();
  }

  async logout(sessionToken: string | undefined): Promise<void> {
    if (sessionToken !== undefined) await this.sessions.revoke(sessionToken);
  }

  async listPasskeys(): Promise<Passkey[]> {
    const credentials = await this.credentials.list();
    return credentials.map(({ id, createdAt }) => ({ id, createdAt }));
  }

  async removePasskey(id: string): Promise<void> {
    if (!(await this.credentials.deleteUnlessLast(id))) {
      throw new HttpError(409, 'The last passkey cannot be removed');
    }
  }

  private async isRegistered(): Promise<boolean> {
    return (await this.credentials.count()) > 0;
  }
}
