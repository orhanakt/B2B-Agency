import type { Metadata } from "next";
import { Newsreader, Schibsted_Grotesk } from "next/font/google";
import { getLocale } from "@/i18n/server";
import { I18nProvider } from "@/i18n/client";
import "./globals.css";

// The tool around the text.
const ui = Schibsted_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-ui", display: "swap" });
// The written word: page titles and content drafts.
const text = Newsreader({ subsets: ["latin", "latin-ext"], variable: "--font-text", display: "swap", style: ["normal", "italic"] });

export const metadata: Metadata = {
  title: "Content Workspace",
  description: "AI assisted content management for B2B micro agencies",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // NFR-13: the interface language of the signed-in user (or the visitor's cookie / browser).
  const locale = await getLocale();
  return (
    <html lang={locale === "TR" ? "tr" : "en"} className={`${ui.variable} ${text.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <I18nProvider locale={locale}>{children}</I18nProvider>
      </body>
    </html>
  );
}
