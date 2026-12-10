import { useState, type FormEvent } from 'react';
import { toast } from '@/components/liquid-glass/glass-toast';
import { api } from '../api.ts';
import { useAction } from '../hooks.ts';
import { LIMITS } from '../../shared/limits.ts';
import { currentPushEndpoint } from '../lib/push.ts';
import {
  Button,
  ErrorBanner,
  FieldInput,
  FieldTextarea,
  GroupSection,
  SkeletonBar,
} from './ui.tsx';

const SECTION_TITLE = 'Send a message';
const PILL = 9999;

type Props = {
  channelId: string;
  // The title the form starts with and returns to after each send.
  initialTitle?: string;
  onSent?: () => void;
};

export function ChannelSend({ channelId, initialTitle = '', onSent }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [message, setMessage] = useState('');
  const action = useAction();
  const body = message.trim();

  const send = () => {
    if (body === '' || action.pending) return;
    const heading = title.trim();
    void action.run(async () => {
      await api.sendMessage(
        channelId,
        { title: heading === '' ? undefined : heading, message: body },
        await currentPushEndpoint(),
      );
      setTitle(initialTitle);
      setMessage('');
      toast.success('Message sent');
      onSent?.();
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  return (
    <GroupSection title={SECTION_TITLE}>
      <form onSubmit={submit} className="grid gap-3 py-3">
        <FieldInput
          aria-label="Title"
          placeholder="Title"
          value={title}
          maxLength={LIMITS.title}
          onValueChange={setTitle}
        />
        {/* Enter adds a line; Cmd or Ctrl + Enter submits the form. */}
        <FieldTextarea
          aria-label="Message"
          placeholder="Message"
          value={message}
          maxLength={LIMITS.message}
          onValueChange={setMessage}
          submitShortcut="mod+enter"
        />
        <Button
          type="submit"
          variant="primary"
          loading={action.pending}
          disabled={body === ''}
          className="justify-self-end"
        >
          Send
        </Button>
        <ErrorBanner message={action.error} />
      </form>
    </GroupSection>
  );
}

const FIELD_HEIGHT = 48;
const DROPLET_GAP = FIELD_HEIGHT / 4;

// The form's shape while its channel is loading. A prefilled title shows its clear button beside
// the field. The sizes come from the glass components the form renders; change them together:
// - title field: FieldInput's `size="lg"`, 48px tall (glass-input.tsx `sizes.lg`)
// - clear button: a droplet as tall as the field, 0.25 of it away (glass-layer.tsx `DROPLET_GAP`)
// - message: 96px tall with 24px corners (glass-textarea.tsx `min-h-24`, `rounded-[24px]`)
// - Send: a 40px pill (glass-button.tsx `md`)
export function ChannelSendSkeleton({ prefilledTitle }: { prefilledTitle: boolean }) {
  return (
    <div aria-hidden="true">
      <GroupSection title={SECTION_TITLE}>
        <div className="grid gap-3 py-3">
          <div className="flex" style={{ gap: DROPLET_GAP }}>
            <div className="min-w-0 flex-1">
              <SkeletonBar width="100%" height={FIELD_HEIGHT} radius={PILL} />
            </div>
            {prefilledTitle && (
              <SkeletonBar width={`${FIELD_HEIGHT}px`} height={FIELD_HEIGHT} radius={PILL} />
            )}
          </div>
          <SkeletonBar width="100%" height={96} radius={24} />
          <div className="justify-self-end">
            <SkeletonBar width="4.5rem" height={40} radius={PILL} />
          </div>
        </div>
      </GroupSection>
    </div>
  );
}
