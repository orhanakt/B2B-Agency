import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { DEFAULT_LOCALE, isLocale, LOCALE_COOKIE, makeT, type Locale } from "./translate";

/**
 * The interface language for this request (NFR-13): the signed-in user's choice; otherwise
 * the language cookie; otherwise the browser's preference; otherwise Turkish.
 */
export const getLocale = cache(async (): Promise<Locale> => {
  const user = await getCurrentUser();
  if (user) return user.locale;
  const cookie = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(cookie)) return cookie;
  const accept = (await headers()).get("accept-language") ?? "";
  if (/^en\b/i.test(accept.trim())) return "EN";
  return DEFAULT_LOCALE;
});

export async function getT() {
  const locale = await getLocale();
  return { t: makeT(locale), locale };
}
