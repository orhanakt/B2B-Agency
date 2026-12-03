import Link from "next/link";
import { inspectActivationToken } from "@/lib/accounts";
import { getT } from "@/i18n/server";
import { MIN_PASSWORD_LENGTH } from "@/domain/password-policy";
import { PasswordForm } from "@/components/password-form";
import { AuthShell } from "@/components/auth-shell";
import { activateAction } from "./actions";

/** FR-2: activation page reached from the emailed link. */
export default async function ActivatePage(props: PageProps<"/activate">) {
  const { t } = await getT();
  const { token } = await props.searchParams;
  const value = typeof token === "string" ? token : "";
  const info = value ? await inspectActivationToken(value) : { check: "UNKNOWN" as const };

  return (
    <AuthShell
      title={t("Activate your account")}
      intro={
        info.check === "OK"
          ? t("Hello {name}. Choose a password for {email}: at least {min} characters, with at least one letter and one digit.", {
              name: info.name ?? "",
              email: info.email ?? "",
              min: MIN_PASSWORD_LENGTH,
            })
          : undefined
      }
    >
      {info.check === "OK" ? (
        <PasswordForm action={activateAction.bind(null, value)} submitLabel={t("Set password and sign in")} />
      ) : (
        <div className="flex flex-col items-start gap-4">
          <p className="text-sm leading-relaxed text-ink">
            {info.check === "EXPIRED"
              ? t("This activation link has expired (links are valid for 72 hours). Ask the agency to send a new one.")
              : info.check === "USED"
                ? t("This link was already used. You can sign in with your password.")
                : t("This activation link is not valid.")}
          </p>
          <Link href="/login" className="btn btn-secondary">
            {t("Go to sign in")}
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
