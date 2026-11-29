import Link from "next/link";
import { inspectActivationToken } from "@/lib/accounts";
import { getT } from "@/i18n/server";
import { MIN_PASSWORD_LENGTH } from "@/domain/password-policy";
import { PasswordForm } from "@/components/password-form";
import { activateAction } from "./actions";

/** FR-2: activation page reached from the emailed link. */
export default async function ActivatePage(props: PageProps<"/activate">) {
  const { t } = await getT();
  const { token } = await props.searchParams;
  const value = typeof token === "string" ? token : "";
  const info = value ? await inspectActivationToken(value) : { check: "UNKNOWN" as const };

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6 shadow-sm">
        <h1 className="mb-2 text-xl font-semibold">{t("Activate your account")}</h1>
        {info.check === "OK" ? (
          <>
            <p className="mb-6 text-sm text-zinc-600">
              {t("Hello {name}. Choose a password for {email}: at least {min} characters, with at least one letter and one digit.", {
                name: info.name ?? "",
                email: info.email ?? "",
                min: MIN_PASSWORD_LENGTH,
              })}
            </p>
            <PasswordForm action={activateAction.bind(null, value)} submitLabel={t("Set password and sign in")} />
          </>
        ) : (
          <>
            <p className="mb-4 text-sm text-zinc-700">
              {info.check === "EXPIRED"
                ? t("This activation link has expired (links are valid for 72 hours). Ask the agency to send a new one.")
                : info.check === "USED"
                  ? t("This link was already used. You can sign in with your password.")
                  : t("This activation link is not valid.")}
            </p>
            <Link href="/login" className="text-sm text-blue-700 underline">
              {t("Go to sign in")}
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
