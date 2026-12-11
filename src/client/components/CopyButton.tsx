import { useAction } from '../hooks.ts';
import { CheckmarkIcon, DocumentOnDocumentIcon } from './icons.tsx';
import { Button, ConfirmationStatus, ErrorBanner } from './ui.tsx';
import { useConfirmation } from './useConfirmation.ts';

type Props = {
  text: string;
  // Names what is copied, as in "Copy key".
  label: string;
  size?: number;
  disabled?: boolean;
};

// Copies text and confirms in place: the icon turns into a checkmark for a moment. Only a failure
// shows a toast.
export function CopyButton({ text, label, size = 20, disabled = false }: Props) {
  const copied = useConfirmation();
  const action = useAction();

  const copy = () =>
    void action.run(async () => {
      await navigator.clipboard.writeText(text);
      copied.confirm();
    });

  return (
    <>
      <Button variant="ghost" iconOnly aria-label={label} disabled={disabled} onClick={copy}>
        {copied.confirmed ? <CheckmarkIcon size={size} /> : <DocumentOnDocumentIcon size={size} />}
      </Button>
      <ConfirmationStatus message={copied.confirmed ? 'Copied' : null} />
      <ErrorBanner message={action.error} />
    </>
  );
}
