export const SESSION_COOKIE = 'dos_session';
export const SESSION_VALUE = 'authenticated';

export function isValidCredentials(email: string, password: string): boolean {
  return (
    email === process.env.AUTH_EMAIL &&
    password === process.env.AUTH_PASSWORD
  );
}
