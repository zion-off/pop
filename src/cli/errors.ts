export class UsageError extends Error {}

export class FatalError extends Error {}

// Nothing happened within the time allowed.
export class TimedOutError extends Error {}

// The exit status for a TimedOutError, as timeout(1) uses.
export const TIMED_OUT_EXIT = 124;
