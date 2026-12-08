import { useState } from 'react';
import { api } from '../api.ts';
import { configLoader, passkeysLoader, useAction, useResource } from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { registerPasskey } from '../lib/passkeys.ts';
import { COLOR_MODES, useColorMode, type ColorMode } from '../lib/theme.ts';
import { RetentionInput } from './RetentionInput.tsx';
import { SwipeableRow } from './SwipeableRow.tsx';
import {
  Button,
  DestructiveActionRow,
  ErrorBanner,
  GroupSection,
  InfoBanner,
  InlineLoadFailure,
  SegmentedControl,
  SkeletonBar,
  StatusDot,
  Switch,
} from './ui.tsx';
import { Screen } from './Screen.tsx';
import { usePush } from './usePush.ts';

const COLOR_MODE_LABELS: Record<ColorMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

const COLOR_MODE_OPTIONS = COLOR_MODES.map((value) => ({
  value,
  label: COLOR_MODE_LABELS[value],
}));

function PushSection() {
  const push = usePush();
  const toggleable = push.status === 'on' || push.status === 'off';

  return (
    <GroupSection>
      <div className="flex min-h-11 items-center justify-between gap-3 py-2">
        <h2 className="text-[15px] text-ink">Notifications</h2>
        {push.status === null && <SkeletonBar width="51px" height={31} />}
        {toggleable && (
          <Switch
            label="Notifications"
            checked={push.status === 'on'}
            disabled={push.pending || (push.status === 'off' && !push.ready)}
            onChange={(next) => (next ? push.enable() : push.disable())}
          />
        )}
        {push.status === 'denied' && <StatusDot tone="danger" label="Blocked" />}
      </div>
      {push.status === 'unsupported' && (
        <p className="border-t border-hairline py-3.5 text-[14px] text-ink-secondary">
          This browser cannot receive push notifications. Open from your Home Screen.
        </p>
      )}
      {push.status === 'denied' && (
        <p className="border-t border-hairline py-3.5 text-[14px] text-ink-secondary">
          Notifications are blocked in system settings.
        </p>
      )}
      {push.status === 'on' && (
        <div className="-mx-4 border-t border-hairline">
          <button
            type="button"
            disabled={push.pending}
            onClick={push.sendTest}
            className="flex min-h-11 w-full items-center px-4 py-3 text-left text-[15px] text-accent active:bg-tint disabled:opacity-40"
          >
            Send Test Notification
          </button>
        </div>
      )}
      {(push.result !== null || push.error !== null) && (
        <div className="grid gap-2 border-t border-hairline py-3">
          <InfoBanner message={push.result} />
          <ErrorBanner message={push.error} />
        </div>
      )}
    </GroupSection>
  );
}

function RetentionSection() {
  const config = useResource(configLoader);

  return (
    <div className="grid gap-1.5">
      <GroupSection title="Default retention">
        <div className="py-3">
          {config.error !== null && config.data === null && (
            <InlineLoadFailure error={config.error} onRetry={config.reload} />
          )}
          {config.error === null && config.data === null && (
            <div
              role="status"
              aria-label="Loading retention"
              className="flex items-center justify-between gap-3"
            >
              <SkeletonBar width="24%" height={28} />
              <SkeletonBar width="32%" height={28} />
            </div>
          )}
          {config.data !== null && (
            <RetentionInput
              label="Keep for"
              value={config.data.defaultRetentionDays}
              allowDefault={false}
              defaultDays={config.data.defaultRetentionDays}
              onSave={async (days) => {
                if (days === null) return;
                await api.setDefaultRetention(days);
                config.reload();
              }}
            />
          )}
        </div>
      </GroupSection>
      <p className="text-[12px] text-ink-secondary">
        Used by channels without their own retention setting.
      </p>
    </div>
  );
}

function PasskeysSection() {
  const passkeys = useResource(passkeysLoader);
  const action = useAction();
  const [swipedId, setSwipedId] = useState<string | null>(null);

  const add = () =>
    void action.run(async () => {
      await registerPasskey(undefined);
      passkeys.reload();
    });

  const remove = (id: string) =>
    void action.run(async () => {
      await api.removePasskey(id);
      setSwipedId(null);
      passkeys.reload();
    });

  const list = passkeys.data?.passkeys ?? [];
  const canRemove = list.length >= 2;

  return (
    <GroupSection
      title="Passkeys"
      headerAction={
        <Button variant="ghost" size="sm" loading={action.pending} onClick={add} className="-mr-3">
          Add
        </Button>
      }
    >
      {passkeys.error !== null && passkeys.data === null && (
        <div className="py-3.5">
          <InlineLoadFailure error={passkeys.error} onRetry={passkeys.reload} />
        </div>
      )}
      {passkeys.error === null && passkeys.data === null && (
        <ul role="status" aria-label="Loading passkeys" className="-mx-4 divide-y divide-hairline">
          <li className="flex h-[46px] items-center px-4" aria-hidden="true">
            <SkeletonBar width="52%" height={14} />
          </li>
          <li className="flex h-[46px] items-center px-4" aria-hidden="true">
            <SkeletonBar width="42%" height={14} />
          </li>
        </ul>
      )}
      {list.length > 0 && (
        <ul className="-mx-4 divide-y divide-hairline">
          {list.map((passkey) =>
            canRemove ? (
              <SwipeableRow
                key={passkey.id}
                open={swipedId === passkey.id}
                disabled={action.pending}
                onOpenChange={(isOpen) => setSwipedId(isOpen ? passkey.id : null)}
                onDelete={() => remove(passkey.id)}
              >
                <div className="px-4 py-3 text-[15px] text-ink">
                  Added {formatTime(passkey.createdAt)}
                </div>
              </SwipeableRow>
            ) : (
              <li key={passkey.id} className="px-4 py-3 text-[15px] text-ink">
                Added {formatTime(passkey.createdAt)}
              </li>
            ),
          )}
        </ul>
      )}
      {action.error !== null && (
        <div className="border-t border-hairline py-3">
          <ErrorBanner message={action.error} />
        </div>
      )}
    </GroupSection>
  );
}

function AppearanceSection() {
  const { mode, setMode } = useColorMode();

  return (
    <GroupSection title="Appearance">
      <div className="flex items-center justify-between gap-3 py-3">
        <span className="text-[15px] text-ink">Theme</span>
        <SegmentedControl
          options={COLOR_MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          ariaLabel="Theme"
        />
      </div>
    </GroupSection>
  );
}

export function SettingsView({ onSignedOut }: { onSignedOut: () => void }) {
  const action = useAction();

  const signOut = () =>
    void action.run(async () => {
      await api.logout();
      onSignedOut();
    });

  return (
    <Screen
      gap={4}
      header={
        <div className="flex min-h-11 items-center justify-between gap-2">
          <h1 className="text-[22px] leading-none font-bold tracking-tight text-ink">Settings</h1>
        </div>
      }
    >
      <div className="grid gap-6">
        <PushSection />
        <RetentionSection />
        <PasskeysSection />
        <AppearanceSection />
        <div className="grid gap-2 pt-2">
          <DestructiveActionRow label="Sign out" disabled={action.pending} onClick={signOut} />
          <ErrorBanner message={action.error} />
        </div>
      </div>
    </Screen>
  );
}
