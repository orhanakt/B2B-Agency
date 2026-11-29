import { tk } from "../i18n/translate";
/**
 * Password rule (NFR-5) and lockout (NFR-6) constants.
 */

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;
export const SESSION_IDLE_MINUTES = 30;
export const ACTIVATION_LINK_HOURS = 72;
export const RESET_LINK_MINUTES = 60;

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return tk("At least 10 characters"); // keep in sync with MIN_PASSWORD_LENGTH
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(password)) return tk("At least one letter");
  if (!/\d/.test(password)) return tk("At least one digit");
  return null;
}
