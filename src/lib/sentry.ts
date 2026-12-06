import * as Sentry from '@sentry/react-native';

// Crash and error reporting. Does nothing until EXPO_PUBLIC_SENTRY_DSN is set
// (EAS environment variable), and never runs in development.
// No personal details are sent: no IP, no email, no workout or health data.
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

export const sentryEnabled = !!dsn && !__DEV__;

if (sentryEnabled) {
  Sentry.init({
    dsn,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    beforeBreadcrumb: (b) => (b.category === 'console' ? null : b),
  });
}

/** Tag reports with the account id only (no email), so a crash can be matched to a support request. */
export function setSentryUser(id: string | null) {
  if (!sentryEnabled) return;
  Sentry.setUser(id ? { id } : null);
}

export const wrapRoot = (C: () => React.JSX.Element) => (sentryEnabled ? Sentry.wrap(C) : C);
