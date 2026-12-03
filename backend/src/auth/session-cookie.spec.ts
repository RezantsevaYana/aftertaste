import { sessionCookieOptions } from './session-cookie.js';
describe('Session cookie settings', () => {
  afterEach(() => vi.unstubAllEnvs());
  it('uses HttpOnly and SameSite with a host-only scope on local HTTP', () => {
    vi.stubEnv('COOKIE_SECURE', 'false');
    vi.stubEnv('PUBLIC_APP_URL', 'http://localhost:8080');
    expect(sessionCookieOptions()).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      secure: false,
      path: '/',
    });
  });
  it('requires Secure for HTTPS even when the explicit flag is false', () => {
    vi.stubEnv('COOKIE_SECURE', 'false');
    vi.stubEnv('PUBLIC_APP_URL', 'https://aftertaste.example');
    expect(sessionCookieOptions().secure).toBe(true);
  });
  it('honors an explicit Secure flag', () => {
    vi.stubEnv('COOKIE_SECURE', 'true');
    vi.stubEnv('PUBLIC_APP_URL', 'http://localhost');
    expect(sessionCookieOptions().secure).toBe(true);
  });
});
