import { api } from '../api.ts';
import { useAction } from '../hooks.ts';
import type { Channel } from '../../shared/schemas.ts';
import { ErrorBanner, GroupSection, Switch } from './ui.tsx';

type Props = { channel: Channel; onChanged: () => void };

export function ChannelPush({ channel, onChanged }: Props) {
  const action = useAction();

  const setPush = (pushEnabled: boolean) =>
    void action.run(async () => {
      await api.updateChannel(channel.id, { pushEnabled });
      onChanged();
    });

  return (
    <GroupSection title="Notifications">
      <div className="flex min-h-11 items-center justify-between gap-3 py-2">
        <span className="text-[15px] text-ink">Push notifications</span>
        <Switch
          label="Push notifications"
          checked={channel.pushEnabled}
          disabled={action.pending}
          onChange={setPush}
        />
      </div>
      <ErrorBanner message={action.error} />
    </GroupSection>
  );
}
