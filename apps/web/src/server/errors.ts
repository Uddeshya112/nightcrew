/** A problem worth showing to the person as written: it says what happened and what to do. */
export class UserError extends Error {
  constructor(message: string, readonly code = '') {
    super(message);
    this.name = 'UserError';
  }
}
/** Trying again the same day will not help, so jobs stop instead of retrying. */
export class LimitReached extends UserError {}

export const messageOf = (e: unknown) =>
  e instanceof UserError || (e instanceof Error && e.name === 'UnreadableReply') ? e.message : 'Something went wrong on the server. The details are in the logs.';
