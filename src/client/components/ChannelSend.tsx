import { useState, type FormEvent } from 'react';
import { api } from '../api.ts';
import { useAction } from '../hooks.ts';
import { LIMITS } from '../../shared/limits.ts';
import { currentPushEndpoint } from '../lib/push.ts';
import {
  Button,
  CONTENT_MAX_WIDTH,
  ConfirmableLabel,
  ConfirmationStatus,
  ErrorBanner,
  FieldInput,
  FieldTextarea,
  GroupSection,
  SkeletonBar,
} from './ui.tsx';
import { useConfirmation } from './useConfirmation.ts';

const SECTION_TITLE = 'Send a message';
const PILL = 9999;

type Props = {
  channelId: string;
  // The title the form starts with and returns to after each send.
  initialTitle?: string;
  // The message each send replies to.
  replyTo?: number;
  onSent?: () => void;
};

export function ChannelSend({ channelId, initialTitle = '', replyTo, onSent }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [message, setMessage] = useState('');
  const action = useAction();
  const sent = useConfirmation();
  const body = message.trim();

  const send = () => {
    if (body === '' || action.pending) return;
    const heading = title.trim();
    void action.run(async () => {
      await api.sendMessage(
        channelId,
        { title: heading === '' ? undefined : heading, message: body, replyTo },
        await currentPushEndpoint(),
      );
      setTitle(initialTitle);
      setMessage('');
      sent.confirm();
      onSent?.();
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  return (
    <GroupSection title={SECTION_TITLE}>
      <form onSubmit={submit} className={`grid gap-3 py-3 ${CONTENT_MAX_WIDTH}`}>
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
          // The cleared form would otherwise dim the confirmation.
          disabled={body === '' && !sent.confirmed}
          size="lg"
          className="w-full"
        >
          <ConfirmableLabel label="Send" confirmedLabel="Sent" confirmed={sent.confirmed} />
        </Button>
        <ConfirmationStatus message={sent.confirmed ? 'Message sent' : null} />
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
// - Send: a full-width 48px pill (glass-button.tsx `lg`)
export function ChannelSendSkeleton({ prefilledTitle }: { prefilledTitle: boolean }) {
  return (
    <div aria-hidden="true">
      <GroupSection title={SECTION_TITLE}>
        <div className={`grid gap-3 py-3 ${CONTENT_MAX_WIDTH}`}>
          <div className="flex" style={{ gap: DROPLET_GAP }}>
            <div className="min-w-0 flex-1">
              <SkeletonBar width="100%" height={FIELD_HEIGHT} radius={PILL} />
            </div>
            {prefilledTitle && (
              <SkeletonBar width={`${FIELD_HEIGHT}px`} height={FIELD_HEIGHT} radius={PILL} />
            )}
          </div>
          <SkeletonBar width="100%" height={96} radius={24} />
          <SkeletonBar width="100%" height={FIELD_HEIGHT} radius={PILL} />
        </div>
      </GroupSection>
    </div>
  );
}
