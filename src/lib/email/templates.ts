/**
 * Plain-text email templates (FR-2, FR-4, FR-34, FR-35, FR-36).
 * TODO(i18n, NFR-13): pick the language from the recipient's locale.
 */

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

type Payload = Record<string, string>;

const templates: Record<EmailTemplate, (p: Payload) => { subject: string; text: string }> = {
  item_assigned: (p) => ({
    subject: `New assignment: ${p.topic}`,
    text: `You were assigned a content item (planned for ${p.date}).\n\n${p.link}`,
  }),
  brief_updated: (p) => ({
    subject: `Brief updated: ${p.client}`,
    text: `${p.client} saved brief version ${p.version}.\n\n${p.link}`,
  }),
  activation: (p) => ({
    subject: "Activate your account",
    text: `Hello ${p.name},\n\nSet your password here (valid for 72 hours):\n${p.link}`,
  }),
  password_reset: (p) => ({
    subject: "Reset your password",
    text: `Use this link within 60 minutes to set a new password:\n${p.link}`,
  }),
  submitted_for_review: (p) => ({
    subject: `Ready for your review: ${p.topic}`,
    text: `A new draft is waiting for your approval.\n\nOpen it: ${p.link}`,
  }),
  revision_requested: (p) => ({
    subject: `Revision requested: ${p.topic}`,
    text: `The client asked for changes:\n\n"${p.comment}"\n\n${p.link}`,
  }),
  approved: (p) => ({
    subject: `Approved: ${p.topic}`,
    text: `The client approved this item.\n\n${p.link}`,
  }),
  extra_revision_requested: (p) => ({
    subject: `Extra revision requested: ${p.topic}`,
    text: `The client has used the included revision rounds and asked for another one.\n\nDecide here: ${p.link}`,
  }),
  review_reminder: (p) => ({
    subject: `Reminder: ${p.topic} is waiting for your review`,
    text: `This draft has been waiting for 3 working days.\n\n${p.link}`,
  }),
  monthly_summary_ready: (p) => ({
    subject: `Monthly summaries ready: ${p.month}`,
    text: `The ${p.month} summaries for ${p.clients} client(s) list delivered and undelivered items. Download the PDFs here:

${p.link}`,
  }),
  review_escalation: (p) => ({
    subject: `No client response: ${p.topic}`,
    text: `This item has been in client review for 5 working days.\n\n${p.link}`,
  }),
};

export function renderEmail(template: EmailTemplate, payload: Payload) {
  return templates[template](payload);
}
