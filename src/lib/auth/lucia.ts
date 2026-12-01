import { COOKIES } from '@/lib/config/constants';
import { getRequestOrigin } from '@/lib/config/urls';
import { AppError, getAppErrorMessage } from '@/lib/errors';
import { withPostHogServer } from '@/lib/posthog-server';
import { adapter } from '@/server/db/lucia-adapter';

import { UserModel } from '@/server/zod/users';
import { Lichess } from 'arctic';
import type { Session, User } from 'lucia';
import { Lucia } from 'lucia';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { cache } from 'react';

export const lucia = new Lucia(adapter, {
  sessionCookie: {
    name: COOKIES.SESSION,
    attributes: {
      secure: process.env.NODE_ENV === 'production',
    },
  },
  getUserAttributes: (attributes: Omit<UserModel, 'id'>) => {
    return {
      username: attributes.username,
      name: attributes.name,
      email: attributes.email,
      rating: attributes.rating,
      selectedClub: attributes.selectedClub,
      createdAt: attributes.createdAt,
    };
  },
});

declare module 'lucia' {
  export interface Register {
    Lucia: typeof lucia;
    DatabaseUserAttributes: Omit<UserModel, 'id'>;
  }
}

const SESSION_VALIDATION_TIMEOUT_MS = 4000;
const SESSION_VALIDATION_ATTEMPTS = 2;

const validateSessionWithTimeout = async (sessionId: string) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lucia.validateSession(sessionId),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new AppError('SESSION_VALIDATION_TIMEOUT')),
          SESSION_VALIDATION_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

/** a missing or expired session resolves to no user; a timeout or database error is retried, then thrown */
export const validateSessionWithRetry = async (sessionId: string) => {
  let lastError: unknown;
  for (let attempt = 0; attempt < SESSION_VALIDATION_ATTEMPTS; attempt++) {
    try {
      return await validateSessionWithTimeout(sessionId);
    } catch (error) {
      lastError = error;
    }
  }
  throw new AppError('SESSION_VALIDATION_FAILED', { cause: lastError });
};

export const validateRequest = cache(
  async (): Promise<
    { user: User; session: Session } | { user: null; session: null }
  > => {
    const cooks = await cookies();
    const sessionId = cooks.get(lucia.sessionCookieName)?.value ?? null;
    if (!sessionId) {
      return {
        user: null,
        session: null,
      };
    }

    const result = await validateSessionWithRetry(sessionId).catch(
      (error: AppError) => {
        console.error('session validation failed:', error);
        after(() =>
          withPostHogServer((posthog) => {
            posthog.capture({
              distinctId: 'server',
              event: 'session_validation_failed',
              properties: {
                reason:
                  getAppErrorMessage(error.cause) ===
                  'SESSION_VALIDATION_TIMEOUT'
                    ? 'timeout'
                    : 'database_error',
                attempts: SESSION_VALIDATION_ATTEMPTS,
                $process_person_profile: false,
              },
            });
          }).catch(() => {}),
        );
        throw error;
      },
    );

    // next.js throws when you attempt to set cookie when rendering page
    try {
      if (result.session && result.session.fresh) {
        const sessionCookie = lucia.createSessionCookie(result.session.id);
        cooks.set(
          sessionCookie.name,
          sessionCookie.value,
          sessionCookie.attributes,
        );
      }
      if (!result.session) {
        const sessionCookie = lucia.createBlankSessionCookie();
        cooks.set(
          sessionCookie.name,
          sessionCookie.value,
          sessionCookie.attributes,
        );
      }
    } catch {}
    return result;
  },
);

/** the lichess client of the host a request came to, so that its callback returns there */
export const getLichess = (host: string | null) =>
  new Lichess(
    process.env.LICHESS_CLIENT_ID ?? '',
    `${getRequestOrigin(host)}/login/lichess/callback`,
  );
