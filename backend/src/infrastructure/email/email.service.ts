import nodemailer, { type Transporter } from "nodemailer";
import { env, isTest } from "../../config/env.js";
import { logger } from "../logging/logger.js";
import {
  buildVerificationEmail,
  type VerificationEmailData,
} from "./templates/verification-email.js";
import {
  buildPasswordResetEmail,
  type PasswordResetEmailData,
} from "./templates/password-reset-email.js";
import {
  buildWorkspaceInvitationEmail,
  type WorkspaceInvitationEmailData,
} from "./templates/workspace-invitation-email.js";

export interface CapturedEmail {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
  sentAt: string;
}

const testEmailOutbox: CapturedEmail[] = [];

export function getTestEmailOutbox(): readonly CapturedEmail[] {
  return testEmailOutbox;
}

export function clearTestEmailOutbox(): void {
  testEmailOutbox.length = 0;
}

class EmailService {
  private transporter: Transporter | null = null;
  private initialized = false;

  private resolveTransporter(): Transporter | null {
    if (this.initialized) {
      return this.transporter;
    }
    this.initialized = true;

    if (isTest) {
      this.transporter = null;
      return null;
    }

    if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      });
      logger.info({ host: env.SMTP_HOST, port: env.SMTP_PORT }, "Configured SMTP email transport");
      return this.transporter;
    }

    if (env.USEREMAIL && env.EMAILPASSWORD) {
      this.transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: env.USEREMAIL,
          pass: env.EMAILPASSWORD,
        },
      });
      logger.info("Configured Gmail fallback email transport");
      return this.transporter;
    }

    logger.warn(
      "No SMTP_* or USEREMAIL/EMAILPASSWORD credentials configured; emails will be captured in the in-memory outbox."
    );
    this.transporter = null;
    return null;
  }

  async sendMail(params: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<void> {
    const from =
      env.EMAIL_FROM ||
      (env.USEREMAIL ? `PulseFlow <${env.USEREMAIL}>` : "PulseFlow <no-reply@pulseflow.app>");

    const transporter = this.resolveTransporter();

    if (!transporter) {
      testEmailOutbox.push({
        to: params.to,
        from,
        subject: params.subject,
        html: params.html,
        text: params.text,
        sentAt: new Date().toISOString(),
      });
      logger.info({ to: params.to, subject: params.subject }, "Captured email in in-memory outbox");
      return;
    }

    await transporter.sendMail({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    logger.info({ to: params.to, subject: params.subject }, "Sent transactional email");
  }

  async sendVerificationEmail(
    to: string,
    data: VerificationEmailData
  ): Promise<void> {
    const content = buildVerificationEmail(data);
    await this.sendMail({ to, ...content });
  }

  async sendPasswordResetEmail(
    to: string,
    data: PasswordResetEmailData
  ): Promise<void> {
    const content = buildPasswordResetEmail(data);
    await this.sendMail({ to, ...content });
  }

  async sendWorkspaceInvitationEmail(
    to: string,
    data: WorkspaceInvitationEmailData
  ): Promise<void> {
    const content = buildWorkspaceInvitationEmail(data);
    await this.sendMail({ to, ...content });
  }
}

export const emailService = new EmailService();
