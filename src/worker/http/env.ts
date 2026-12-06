import type { AuthenticatedKey } from '../repositories/apiKeys.ts';
import type { Bindings } from '../env.ts';
import type { Container } from '../container.ts';

export type AppEnv = {
  Bindings: Bindings;
  Variables: { container: Container };
};

export type SendEnv = {
  Bindings: Bindings;
  Variables: { container: Container; apiKey: AuthenticatedKey };
};
