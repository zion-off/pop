import { LIMITS, MS_PER_SECOND } from './limits.ts';
import type {
  AnswerBody,
  AskAction,
  AskBody,
  NotificationFields,
  StoredNotification,
} from './schemas.ts';

const REPLY_PREFIX = 'Reply to: ';

// Join an answer's options, then those and its text, in its message.
export const OPTION_SEPARATOR = ', ';
export const ANSWER_SEPARATOR = ': ';

// A stored notification that is an ask.
export type Ask = StoredNotification & { action: AskAction };

export function isAsk(notification: StoredNotification): notification is Ask {
  return notification.action?.type === 'ask';
}

// A reply's title, cut by character so an emoji is never split, and kept within the title limit.
export function replyTitle(title: string): string {
  return Array.from(`${REPLY_PREFIX}${title}`).slice(0, LIMITS.title).join('');
}

// With options, the field is optional. Without them, the field is the whole answer.
export function requiresText(ask: AskAction): boolean {
  return ask.options === undefined;
}

export function isAnswered(ask: AskAction): boolean {
  return ask.answeredAt !== undefined;
}

export function isClosed(ask: AskAction, now: number): boolean {
  return ask.closesAt !== undefined && now >= ask.closesAt;
}

// The link a tap on the notification opens. An ask has none, because a tap opens its card.
export function tapLink(notification: StoredNotification): string | null {
  return isAsk(notification) ? null : notification.url;
}

// The action an ask is stored with. It closes `closesIn` seconds after `now`.
export function askAction({ closesIn, ...card }: AskBody, now: number): AskAction {
  return {
    type: 'ask',
    ...card,
    ...(closesIn === undefined ? {} : { closesAt: now + closesIn * MS_PER_SECOND }),
  };
}

function optionsProblem(ask: AskAction, picked: string[] | undefined): string | null {
  if (ask.options === undefined) return picked === undefined ? null : 'This ask has no options';
  if (picked === undefined) return 'Pick one of the options';
  const offered = ask.options;
  const stray = picked.find((option) => !offered.includes(option));
  if (stray !== undefined) return `'${stray}' is not one of the options`;
  return ask.multiple !== true && picked.length > 1 ? 'Pick only one of the options' : null;
}

function textProblem(ask: AskAction, text: string | undefined): string | null {
  if (ask.input === undefined) {
    return text === undefined ? null : 'This ask has no field to fill in';
  }
  return requiresText(ask) && text === undefined ? `${ask.input.label} is required` : null;
}

// Why an answer does not fit its ask, or null when it does.
export function answerProblem(ask: AskAction, answer: AnswerBody): string | null {
  return optionsProblem(ask, answer.options) ?? textProblem(ask, answer.text);
}

// The answer to `ask` as a message in its channel. Picked options follow the ask's order, so the
// same choice always reads the same. Its text, like "Approve: after 5pm" or "eu-west-1, us-east-1",
// is what lists, logs and older clients show.
export function answerFields(ask: Ask, answer: AnswerBody, now: number): NotificationFields {
  const options = ask.action.options?.filter((option) => answer.options?.includes(option));
  const picked: AnswerBody = {
    ...(options === undefined || options.length === 0 ? {} : { options }),
    ...(answer.text === undefined ? {} : { text: answer.text }),
  };
  return {
    channelId: ask.channelId,
    title: replyTitle(ask.title),
    message: [picked.options?.join(OPTION_SEPARATOR), picked.text]
      .filter((part) => part !== undefined)
      .join(ANSWER_SEPARATOR),
    url: null,
    replyTo: ask.id,
    action: { type: 'answer', ...picked },
    createdAt: now,
  };
}
