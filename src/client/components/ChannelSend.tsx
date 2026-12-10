import { useState, type FormEvent } from 'react';
import { toast } from '@/components/liquid-glass/glass-toast';
import { api } from '../api.ts';
import { useAction } from '../hooks.ts';
import { LIMITS } from '../../shared/limits.ts';
import { Button, ErrorBanner, FieldInput, FieldTextarea, GroupSection } from './ui.tsx';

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
      await api.sendMessage(channelId, {
        title: heading === '' ? undefined : heading,
        message: body,
      });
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
    <div className="grid gap-1.5">
      <GroupSection title="Send a message">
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
      <p className="text-[12px] text-ink-secondary">
        Saved to the channel and sent to anyone following it. Messages sent from here never trigger
        a push alert.
      </p>
    </div>
  );
}
