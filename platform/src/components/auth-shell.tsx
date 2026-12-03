import type { ReactNode } from "react";
import { LanguageSwitcher } from "./language-switcher";

/** Frame for the signed-out pages: sign in, activation, password reset. */
export function AuthShell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <span className="font-serif text-lg font-medium">Content Workspace</span>
        <LanguageSwitcher />
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pt-[6vh] pb-16 sm:items-center sm:pt-0">
        <div className="w-full max-w-[25rem]">
          <h1 className="font-serif text-[2rem] leading-tight font-medium tracking-[-0.01em]">{title}</h1>
          {intro && <div className="mt-2 text-[15px] leading-relaxed text-ink-2">{intro}</div>}
          <div className="panel mt-7 p-6">{children}</div>
        </div>
      </main>
    </div>
  );
}
