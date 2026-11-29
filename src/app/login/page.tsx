import { getT } from "@/i18n/server";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const { t } = await getT();
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between gap-3">
          <h1 className="text-xl font-semibold">{t("Sign in")}</h1>
          <LanguageSwitcher />
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
