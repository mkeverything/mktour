import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { lucia, validateSessionWithRetry } from '@/lib/auth/lucia';
import { AppError } from '@/lib/errors';

const validResult = {
  user: { id: 'user' },
  session: { id: 'session', fresh: false },
} as unknown as Awaited<ReturnType<typeof lucia.validateSession>>;

describe('session validation', () => {
  afterEach(() => {
    spyOn(lucia, 'validateSession').mockRestore();
  });

  test('retries a database error once', async () => {
    const validateSession = spyOn(lucia, 'validateSession')
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValueOnce(validResult);

    expect(await validateSessionWithRetry('session')).toBe(validResult);
    expect(validateSession).toHaveBeenCalledTimes(2);
  });

  test('throws a retryable error, not no user, when both attempts fail', async () => {
    const validateSession = spyOn(lucia, 'validateSession').mockRejectedValue(
      new Error('database unavailable'),
    );

    const error = await validateSessionWithRetry('session').catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.message).toBe('SESSION_VALIDATION_FAILED');
    expect(error.code).toBe('SERVICE_UNAVAILABLE');
    expect(validateSession).toHaveBeenCalledTimes(2);
  });

  test('resolves a missing session to no user without a retry', async () => {
    const noSession = { user: null, session: null };
    const validateSession = spyOn(lucia, 'validateSession').mockResolvedValue(
      noSession,
    );

    expect(await validateSessionWithRetry('session')).toEqual(noSession);
    expect(validateSession).toHaveBeenCalledTimes(1);
  });
});
