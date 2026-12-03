import Link from "next/link";
import { inspectResetToken } from "@/lib/accounts";
import { getT } from "@/i18n/server";
import { MIN_PASSWORD_LENGTH } from "@/domain/password-policy";
import { PasswordForm } from "@/components/password-form";
import { AuthShell } from "@/components/auth-shell";
import { resetPasswordAction } from "./actions";

/** FR-4: reset page reached from the emailed link (valid 60 minutes, single use). */
export default async function ResetPasswordPage(props: PageProps<"/reset-password">) {
  const { t } = await getT();
  const { token } = await props.searchParams;
  const value = typeof token === "string" ? token : "";
  const info = value ? await inspectResetToken(value) : { check: "UNKNOWN" as const };

  return (
    <AuthShell
      title={t("Choose a new password")}
      intro={
        info.check === "OK"
          ? t("For {email}: at least {min} characters, with at least one letter and one digit. You will be signed out on other devices.", {
              email: info.email ?? "",
              min: MIN_PASSWORD_LENGTH,
            })
          : undefined
      }
    >
      {info.check === "OK" ? (
        <PasswordForm action={resetPasswordAction.bind(null, value)} submitLabel={t("Save password and sign in")} />
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p className="text-sm leading-relaxed text-ink">
            {info.check === "EXPIRED"
              ? t("This reset link has expired (links are valid for 60 minutes).")
              : info.check === "USED"
                ? t("This reset link was already used.")
                : t("This reset link is not valid.")}
          </p>
          <Link href="/forgot-password" className="btn btn-secondary">
            {t("Request a new link")}
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
