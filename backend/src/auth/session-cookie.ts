export function sessionCookieOptions() {
  const secure =
    process.env.COOKIE_SECURE === 'true' ||
    /^https:\/\//i.test(process.env.PUBLIC_APP_URL ?? '');
  return { httpOnly: true, sameSite: 'lax' as const, secure, path: '/' };
}
