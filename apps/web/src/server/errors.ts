/** A problem worth showing to the person as written: it says what happened and what to do. */
export class UserError extends Error {
  constructor(
    message: string,
    readonly code = '',
  ) {
    super(message);
    this.name = 'UserError';
  }
}
/** Trying again now will not help. When it is known when it will, the job waits until then by itself. */
export class LimitReached extends UserError {
  constructor(
    message: string,
    code = '',
    readonly until?: Date,
  ) {
    super(message, code);
  }
}

export const messageOf = (e: unknown) =>
  e instanceof UserError || (e instanceof Error && e.name === 'UnreadableReply')
    ? e.message
    : 'Something went wrong on the server. The details are in the logs.';
