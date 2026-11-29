import type { Metadata } from "next";
import { getLocale } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import "./globals.css";

export const metadata: Metadata = {
  title: "Content Workspace",
  description: "AI assisted content management for B2B micro agencies",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // NFR-13: the interface language of the signed-in user (or the visitor's cookie / browser).
  const locale = await getLocale();
  return (
    <html lang={locale === "TR" ? "tr" : "en"} className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
