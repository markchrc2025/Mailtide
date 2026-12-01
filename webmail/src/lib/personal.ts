// Personal accounts on the shared domain (plan O2, FR-36 to FR-39). A personal account is a free
// mailbox for one person. It is never part of an organization. Sign-up stays closed until the
// Platform Owner sets SIGNUP_OPEN=1 and gives MailTide a sender for the confirmation emails.
import nodemailer from "nodemailer";
import { config } from "./config";
import { mailcow } from "./mailcow";
import { SHARED_DOMAINS } from "./org";
export { RESERVED, localProblem } from "./names";

export const FREE_QUOTA_MB = 5120;
/** New accounts send little for their first 7 days; then the Free plan limit applies (FR-39). */
export const NEW_LIMIT = { value: 20, frame: "d" as const };
export const FREE_LIMIT = { value: 200, frame: "d" as const };
export const NEW_DAYS = 7;

/** The shared domain new personal accounts get (the first in SHARED_DOMAINS). */
export const signupDomain = () => SHARED_DOMAINS[0];

/** Sign-up works only when the Platform Owner opened it and a sender for confirmations exists. */
export function signupOpen(): boolean {
  return process.env.SIGNUP_OPEN === "1" && !!process.env.SYSTEM_MAIL_USER && !!process.env.SYSTEM_MAIL_PASSWORD;
}

/** Sender for MailTide's own emails (confirmations), signed in as a system mailbox. */
export function systemMailer() {
  const user = process.env.SYSTEM_MAIL_USER || "";
  const pass = process.env.SYSTEM_MAIL_PASSWORD || "";
  if (!user || !pass) throw new Error("No system sender is set (SYSTEM_MAIL_USER, SYSTEM_MAIL_PASSWORD).");
  const transport = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    requireTLS: config.smtpPort !== 465,
    auth: { user, pass },
  });
  return { from: { name: "MailTide", address: user }, transport };
}

/** Sending switched off (until the recovery email is confirmed, or when suspended) or on. */
export const setSending = (email: string, on: boolean) => mailcow.editMailbox(email, { smtp_access: on ? "1" : "0" });

export const setLimit = (email: string, l: { value: number; frame: "s" | "m" | "h" | "d" }) =>
  mailcow.rateLimit(email, l.value, l.frame);
