/**
 * Interface language (NFR-13): Turkish and English, chosen by each user.
 *
 * Keys are the English texts themselves, so English needs no dictionary and a missing
 * Turkish entry falls back to readable English. `src/i18n/tr.test.ts` fails the build if a
 * text wrapped in t("…") has no Turkish translation.
 */

import { tr } from "./tr";

export type Locale = "TR" | "EN";
export const DEFAULT_LOCALE: Locale = "TR";
export const LOCALE_COOKIE = "locale";

export type Vars = Record<string, string | number>;
export type T = (key: string, vars?: Vars) => string;

/**
 * Marks a text that is translated later through a variable, e.g. a status label in a map.
 * It returns the text unchanged; the marker lets the dictionary test find the key.
 */
export const tk = <S extends string>(key: S): S => key;

export function translate(locale: Locale, key: string, vars?: Vars): string {
  const text = locale === "TR" ? (tr[key] ?? key) : key;
  return vars ? text.replace(/\{(\w+)\}/g, (m: string, name: string) => (name in vars ? String(vars[name]) : m)) : text;
}

export function makeT(locale: Locale): T {
  return (key, vars) => translate(locale, key, vars);
}

export function isLocale(value: unknown): value is Locale {
  return value === "TR" || value === "EN";
}

/** BCP 47 tag for dates and numbers. */
export function intlLocale(locale: Locale): string {
  return locale === "TR" ? "tr-TR" : "en-GB";
}

export function formatDateTime(locale: Locale, date: Date): string {
  return date.toLocaleString(intlLocale(locale), { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });
}

export function formatMonth(locale: Locale, month: Date): string {
  return month.toLocaleDateString(intlLocale(locale), { month: "long", year: "numeric", timeZone: "UTC" });
}

export function formatNumber(locale: Locale, n: number): string {
  return n.toLocaleString(intlLocale(locale));
}
