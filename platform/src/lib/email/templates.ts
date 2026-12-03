/**
 * Plain-text email templates (FR-2, FR-4, FR-34, FR-35, FR-36) in Turkish and English (NFR-13).
 * The outbox picks the language from the recipient's account setting when it sends the email.
 */
import { formatMonth, type Locale } from "@/i18n/translate";

export type EmailTemplate =
  | "activation"
  | "password_reset"
  | "submitted_for_review"
  | "revision_requested"
  | "approved"
  | "extra_revision_requested"
  | "review_reminder"
  | "review_escalation"
  | "item_assigned"
  | "brief_updated"
  | "monthly_summary_ready";

export const EMAIL_TEMPLATES: readonly EmailTemplate[] = [
  "activation",
  "password_reset",
  "submitted_for_review",
  "revision_requested",
  "approved",
  "extra_revision_requested",
  "review_reminder",
  "review_escalation",
  "item_assigned",
  "brief_updated",
  "monthly_summary_ready",
];

type Payload = Record<string, string | undefined>;
type Rendered = { subject: string; text: string };

/** Values the templates share, already in the recipient's language. */
function common(p: Payload, locale: Locale) {
  const tr = locale === "TR";
  // Older queued emails carry the English fallbacks; newer ones leave them empty.
  const topic = p.topic && p.topic !== "Content item" ? p.topic : tr ? "İçerik" : "Content item";
  const date = p.date && p.date !== "not set" ? p.date : tr ? "belirlenmedi" : "not set";
  const month = p.monthKey ? formatMonth(locale, new Date(`${p.monthKey}-01T00:00:00Z`)) : (p.month ?? "");
  return { topic, date, month, link: p.link ?? "" };
}

const en: Record<EmailTemplate, (p: Payload, c: ReturnType<typeof common>) => Rendered> = {
  item_assigned: (p, c) => ({
    subject: `New assignment: ${c.topic}`,
    text: `You were assigned a content item (planned for ${c.date}).\n\n${c.link}`,
  }),
  brief_updated: (p, c) => ({
    subject: `Brief updated: ${p.client}`,
    text: `${p.client} saved brief version ${p.version}.\n\n${c.link}`,
  }),
  activation: (p, c) => ({
    subject: "Activate your account",
    text: `Hello ${p.name},\n\nSet your password here (valid for 72 hours):\n${c.link}`,
  }),
  password_reset: (p, c) => ({
    subject: "Reset your password",
    text: `Use this link within 60 minutes to set a new password:\n${c.link}`,
  }),
  submitted_for_review: (p, c) => ({
    subject: `Ready for your review: ${c.topic}`,
    text: `A new draft is waiting for your approval.\n\nOpen it: ${c.link}`,
  }),
  revision_requested: (p, c) => ({
    subject: `Revision requested: ${c.topic}`,
    text: `The client asked for changes:\n\n"${p.comment}"\n\n${c.link}`,
  }),
  approved: (p, c) => ({
    subject: `Approved: ${c.topic}`,
    text: `The client approved this item.\n\n${c.link}`,
  }),
  extra_revision_requested: (p, c) => ({
    subject: `Extra revision requested: ${c.topic}`,
    text: `The client has used the included revision rounds and asked for another one.\n\nDecide here: ${c.link}`,
  }),
  review_reminder: (p, c) => ({
    subject: `Reminder: ${c.topic} is waiting for your review`,
    text: `This draft has been waiting for 3 working days.\n\n${c.link}`,
  }),
  review_escalation: (p, c) => ({
    subject: `No client response: ${c.topic}`,
    text: `This item has been in client review for 5 working days.\n\n${c.link}`,
  }),
  monthly_summary_ready: (p, c) => ({
    subject: `Monthly summaries ready: ${c.month}`,
    text: `The ${c.month} summaries for ${p.clients} client(s) list delivered and undelivered items. Download the PDFs here:\n\n${c.link}`,
  }),
};

const tr: typeof en = {
  item_assigned: (p, c) => ({
    subject: `Yeni görev: ${c.topic}`,
    text: `Size bir içerik atandı (planlanan tarih: ${c.date}).\n\n${c.link}`,
  }),
  brief_updated: (p, c) => ({
    subject: `Brief güncellendi: ${p.client}`,
    text: `${p.client}, brief'in ${p.version}. sürümünü kaydetti.\n\n${c.link}`,
  }),
  activation: (p, c) => ({
    subject: "Hesabınızı etkinleştirin",
    text: `Merhaba ${p.name},\n\nŞifrenizi bu bağlantıdan belirleyin (72 saat geçerlidir):\n${c.link}`,
  }),
  password_reset: (p, c) => ({
    subject: "Şifrenizi sıfırlayın",
    text: `Yeni şifre belirlemek için bu bağlantıyı 60 dakika içinde kullanın:\n${c.link}`,
  }),
  submitted_for_review: (p, c) => ({
    subject: `İncelemenizi bekliyor: ${c.topic}`,
    text: `Onayınızı bekleyen yeni bir taslak var.\n\nAçmak için: ${c.link}`,
  }),
  revision_requested: (p, c) => ({
    subject: `Revizyon istendi: ${c.topic}`,
    text: `Müşteri değişiklik istedi:\n\n"${p.comment}"\n\n${c.link}`,
  }),
  approved: (p, c) => ({
    subject: `Onaylandı: ${c.topic}`,
    text: `Müşteri bu içeriği onayladı.\n\n${c.link}`,
  }),
  extra_revision_requested: (p, c) => ({
    subject: `Ek revizyon talebi: ${c.topic}`,
    text: `Müşteri pakete dahil revizyon haklarını kullandı ve bir revizyon daha istedi.\n\nKarar vermek için: ${c.link}`,
  }),
  review_reminder: (p, c) => ({
    subject: `Hatırlatma: ${c.topic} incelemenizi bekliyor`,
    text: `Bu taslak 3 iş günüdür incelemenizi bekliyor.\n\n${c.link}`,
  }),
  review_escalation: (p, c) => ({
    subject: `Müşteriden yanıt yok: ${c.topic}`,
    text: `Bu içerik 5 iş günüdür müşteri incelemesinde.\n\n${c.link}`,
  }),
  monthly_summary_ready: (p, c) => ({
    subject: `Aylık özetler hazır: ${c.month}`,
    text: `${c.month} dönemine ait ${p.clients} müşterinin özetleri, teslim edilen ve edilmeyen içerikleri listeliyor. PDF'leri buradan indirin:\n\n${c.link}`,
  }),
};

export function renderEmail(template: EmailTemplate, payload: Payload, locale: Locale = "TR"): Rendered {
  const set = locale === "EN" ? en : tr;
  return set[template](payload, common(payload, locale));
}
