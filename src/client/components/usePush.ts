import { useState } from 'react';
import { api } from '../api.ts';
import { configLoader, pushStatusLoader, useAction, useResource } from '../hooks.ts';
import { disablePush, enablePush, type PushStatus } from '../lib/push.ts';

export type PushControl = {
  status: PushStatus | null;
  ready: boolean;
  pending: boolean;
  error: string | null;
  result: string | null;
  enable: () => void;
  disable: () => void;
  sendTest: () => void;
};

export function usePush(): PushControl {
  const status = useResource(pushStatusLoader);
  const config = useResource(configLoader);
  const action = useAction();
  const [result, setResult] = useState<string | null>(null);

  const vapidPublicKey = config.data?.vapidPublicKey;

  return {
    status: status.data,
    ready: vapidPublicKey !== undefined,
    pending: action.pending,
    error: action.error,
    result,
    enable: () => {
      if (vapidPublicKey === undefined) return;
      setResult(null);
      void action.run(async () => {
        await enablePush(vapidPublicKey);
        status.reload();
      });
    },
    disable: () => {
      setResult(null);
      void action.run(async () => {
        await disablePush();
        status.reload();
      });
    },
    sendTest: () => {
      setResult(null);
      void action.run(async () => {
        const { delivered } = await api.testPush();
        setResult(
          delivered === 0 ? 'No device accepted the test.' : `Sent to ${delivered} device(s).`,
        );
      });
    },
  };
}
