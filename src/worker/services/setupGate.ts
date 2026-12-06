import { constantTimeEquals } from '../crypto.ts';

// Registration is open only to someone who knows the setup token, and only
// while no passkey exists. An empty token keeps registration closed.
export class SetupGate {
  private readonly token: string;

  constructor(token: string) {
    this.token = token;
  }

  async accepts(provided: string | undefined): Promise<boolean> {
    if (this.token === '' || provided === undefined) return false;
    return constantTimeEquals(this.token, provided);
  }
}
