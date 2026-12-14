import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api.ts';
import { useAction } from '../hooks.ts';
import { formatTime } from '../lib/format.ts';
import { isClosed, requiresText } from '../../shared/ask.ts';
import {
  ANSWER_TEXT_MAX,
  type AnswerBody,
  type AskAction,
  type StoredNotification,
} from '../../shared/schemas.ts';
import { CheckmarkIcon } from './icons.tsx';
import { Button, CONTENT_MAX_WIDTH, ErrorBanner, FieldInput, GroupSection } from './ui.tsx';

const SECTION_TITLE = 'Answer';
const CONFLICT = 409;
const GONE = 410;

// Whether the ask has closed, turning true at the moment it closes. LIMITS.maxAskSeconds keeps
// the wait within what setTimeout can schedule.
function useClosed(ask: AskAction): boolean {
  const [now, setNow] = useState(Date.now);
  const closed = isClosed(ask, now);
  useEffect(() => {
    if (ask.closesAt === undefined || closed) return;
    const timer = setTimeout(() => setNow(Date.now()), ask.closesAt - Date.now());
    return () => clearTimeout(timer);
  }, [ask.closesAt, closed]);
  return closed;
}

function Answered({ answer }: { answer: StoredNotification }) {
  return (
    <div className="grid gap-1 py-3">
      <p className="text-[13px] text-ink-secondary">You answered</p>
      <p className="text-[15px] whitespace-pre-wrap break-words text-ink">{answer.message}</p>
    </div>
  );
}

// Answered, but the answer has since been deleted.
function AnsweredAt({ answeredAt }: { answeredAt: number }) {
  return <p className="py-3 text-[15px] text-ink-secondary">Answered {formatTime(answeredAt)}</p>;
}

function Closed({ closesAt }: { closesAt: number }) {
  return (
    <p className="py-3 text-[15px] text-ink-secondary">
      Closed {formatTime(closesAt)} without an answer.
    </p>
  );
}

type OptionsProps = {
  options: string[];
  picked: string[];
  // Each option sends itself, rather than being picked for the Send button.
  instant: boolean;
  pending: boolean;
  onPick: (option: string) => void;
};

// One option per row: buttons that send, or toggles that pick.
function OptionRows({ options, picked, instant, pending, onPick }: OptionsProps) {
  return options.map((option) => {
    const selected = picked.includes(option);
    return (
      <Button
        key={option}
        variant={selected && !instant ? 'tinted' : 'secondary'}
        aria-pressed={instant ? undefined : selected}
        loading={instant && pending && selected}
        disabled={pending}
        onClick={() => onPick(option)}
        size="lg"
        className="w-full"
      >
        {selected && !instant && <CheckmarkIcon size={18} />}
        {option}
      </Button>
    );
  });
}

type FormProps = {
  askId: number;
  ask: AskAction;
  onAnswered: (answer: StoredNotification) => void;
  // The server says it was answered elsewhere: reload to show the answer.
  onConflict: () => void;
  // The server says it has closed, which this device's clock may not have reached yet.
  onClosed: () => void;
};

// One element per row. When a single option is the whole answer, tapping it sends it. Otherwise
// options are picked (one, or any number with `multiple`), the field filled in, and Send sends.
function AnswerForm({ askId, ask, onAnswered, onConflict, onClosed }: FormProps) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const action = useAction();
  const instant = ask.options !== undefined && ask.multiple !== true && ask.input === undefined;
  const textRequired = requiresText(ask);
  const typed = text.trim();
  const ready = (ask.options === undefined || picked.length > 0) && (!textRequired || typed !== '');

  const send = (options: string[]) => {
    if (action.pending) return;
    const body: AnswerBody = {
      options: options.length > 0 ? options : undefined,
      text: typed === '' ? undefined : typed,
    };
    void action.run(async () => {
      try {
        onAnswered(await api.answer(askId, body));
      } catch (failure) {
        if (failure instanceof ApiError && failure.status === CONFLICT) onConflict();
        if (failure instanceof ApiError && failure.status === GONE) onClosed();
        throw failure;
      }
    });
  };

  const pick = (option: string) => {
    if (instant) {
      setPicked([option]);
      send([option]);
    } else if (ask.multiple === true) {
      setPicked((current) =>
        current.includes(option) ? current.filter((each) => each !== option) : [...current, option],
      );
    } else {
      setPicked([option]);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!instant && ready) send(picked);
  };

  return (
    <form onSubmit={submit} className="grid gap-3 py-3">
      {ask.options !== undefined && (
        <OptionRows
          options={ask.options}
          picked={picked}
          instant={instant}
          pending={action.pending}
          onPick={pick}
        />
      )}
      {ask.input !== undefined && (
        <FieldInput
          aria-label={ask.input.label}
          placeholder={textRequired ? ask.input.label : `${ask.input.label} (optional)`}
          value={text}
          maxLength={ANSWER_TEXT_MAX}
          onValueChange={setText}
        />
      )}
      {!instant && (
        <Button
          type="submit"
          variant="primary"
          loading={action.pending}
          disabled={!ready}
          size="lg"
          className="w-full"
        >
          Send
        </Button>
      )}
      {ask.closesAt !== undefined && (
        <p className="text-[12px] text-ink-tertiary">Closes {formatTime(ask.closesAt)}</p>
      )}
      <ErrorBanner message={action.error} />
    </form>
  );
}

type Props = {
  askId: number;
  ask: AskAction;
  answer: StoredNotification | null;
  // Reloads the ask, for when it was answered elsewhere.
  onStale: () => void;
};

// Takes the place of the reply form on an ask: the answer once there is one (or when it was given,
// if it has been deleted), else the form until the ask closes.
export function AskCard({ askId, ask, answer, onStale }: Props) {
  const [sent, setSent] = useState<StoredNotification | null>(null);
  const [closedByServer, setClosedByServer] = useState(false);
  const closed = useClosed(ask) || closedByServer;
  const shown = answer ?? sent;

  const body = () => {
    if (shown !== null) return <Answered answer={shown} />;
    if (ask.answeredAt !== undefined) return <AnsweredAt answeredAt={ask.answeredAt} />;
    if (closed && ask.closesAt !== undefined) return <Closed closesAt={ask.closesAt} />;
    return (
      <AnswerForm
        askId={askId}
        ask={ask}
        onAnswered={setSent}
        onConflict={onStale}
        onClosed={() => setClosedByServer(true)}
      />
    );
  };

  return (
    <GroupSection title={SECTION_TITLE}>
      <div className={CONTENT_MAX_WIDTH}>{body()}</div>
    </GroupSection>
  );
}
