import { api } from '../api.ts';
import { configLoader, pushStatusLoader, useAction, useResource } from '../hooks.ts';
import { disablePush, enablePush, type PushStatus } from '../lib/push.ts';

export type PushControl = {
  status: PushStatus | null;
  ready: boolean;
  pending: boolean;
  error: string | null;
  enable: () => void;
  disable: () => void;
  sendTest: () => Promise<void>;
};

export function usePush(): PushControl {
  const status = useResource(pushStatusLoader);
  const config = useResource(configLoader);
  const action = useAction();

  const vapidPublicKey = config.data?.vapidPublicKey;

  return {
    status: status.data,
    ready: vapidPublicKey !== undefined,
    pending: action.pending,
    error: action.error,
    enable: () => {
      if (vapidPublicKey === undefined) return;
      void action.run(async () => {
        await enablePush(vapidPublicKey);
        status.reload();
      });
    },
    disable: () => {
      void action.run(async () => {
        await disablePush();
        status.reload();
      });
    },
    // Rejects when no device accepted it, so a button can show the failure.
    sendTest: async () => {
      const { delivered } = await api.testPush();
      if (delivered === 0) throw new Error('No device accepted the test.');
    },
  };
}
