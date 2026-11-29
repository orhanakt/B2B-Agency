import Link from "next/link";
import { getT } from "@/i18n/server";
import { ForgotForm } from "./forgot-form";

/** FR-4: request a password reset link. */
export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="mb-2 text-xl font-semibold">{t("Forgot your password?")}</h1>
        <p className="mb-6 text-sm text-zinc-600">{t("Enter your email and we will send you a link to choose a new password.")}</p>
        <ForgotForm />
        <Link href="/login" className="mt-4 inline-block text-sm text-blue-700 underline">
          {t("Back to sign in")}
        </Link>
      </div>
    </main>
  );
}
