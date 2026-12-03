import Link from "next/link";
import { getT } from "@/i18n/server";
import { AuthShell } from "@/components/auth-shell";
import { ChevronLeftIcon } from "@/components/icons";
import { ForgotForm } from "./forgot-form";

/** FR-4: request a password reset link. */
export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <AuthShell title={t("Forgot your password?")} intro={t("Enter your email and we will send you a link to choose a new password.")}>
      <ForgotForm />
      <Link href="/login" className="mt-5 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
        <ChevronLeftIcon size={16} />
        {t("Back to sign in")}
      </Link>
    </AuthShell>
  );
}
