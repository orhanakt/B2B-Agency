"use client";

import { createContext, use, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, makeT, type Locale, type T } from "./translate";

const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

/** Translation function for Client Components. */
export function useT(): { t: T; locale: Locale } {
  const locale = use(LocaleContext);
  return useMemo(() => ({ t: makeT(locale), locale }), [locale]);
}
