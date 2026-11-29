import Link from "next/link";
import { inspectResetToken } from "@/lib/accounts";
import { getT } from "@/i18n/server";
import { MIN_PASSWORD_LENGTH } from "@/domain/password-policy";
import { PasswordForm } from "@/components/password-form";
import { resetPasswordAction } from "./actions";

/** FR-4: reset page reached from the emailed link (valid 60 minutes, single use). */
export default async function ResetPasswordPage(props: PageProps<"/reset-password">) {
  const { t } = await getT();
  const { token } = await props.searchParams;
  const value = typeof token === "string" ? token : "";
  const info = value ? await inspectResetToken(value) : { check: "UNKNOWN" as const };

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="mb-2 text-xl font-semibold">{t("Choose a new password")}</h1>
        {info.check === "OK" ? (
          <>
            <p className="mb-6 text-sm text-zinc-600">
              {t("For {email}: at least {min} characters, with at least one letter and one digit. You will be signed out on other devices.", {
                email: info.email ?? "",
                min: MIN_PASSWORD_LENGTH,
              })}
            </p>
            <PasswordForm action={resetPasswordAction.bind(null, value)} submitLabel={t("Save password and sign in")} />
          </>
        ) : (
          <>
            <p className="mb-4 text-sm text-zinc-700">
              {info.check === "EXPIRED"
                ? t("This reset link has expired (links are valid for 60 minutes).")
                : info.check === "USED"
                  ? t("This reset link was already used.")
                  : t("This reset link is not valid.")}
            </p>
            <Link href="/forgot-password" className="text-sm text-blue-700 underline">
              {t("Request a new link")}
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
