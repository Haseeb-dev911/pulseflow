import { escapeHtml, renderBaseEmailLayout } from "./base-layout.js";

export interface VerificationEmailData {
  name: string;
  code: string;
  verificationUrl: string;
  expiresInHours?: number;
}

export function buildVerificationEmail({
  name,
  code,
  verificationUrl,
  expiresInHours = 24,
}: VerificationEmailData): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(name);
  const safeCode = escapeHtml(code);
  const safeUrl = escapeHtml(verificationUrl);

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">
      Hi ${safeName}, welcome to <strong>PulseFlow</strong>. Confirm your email address to activate your account and create or join your workspace.
    </p>
    <div style="margin:24px 0;padding:20px;background-color:#F9FAFB;border:1px dashed #C7D2FE;border-radius:10px;text-align:center;">
      <div style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;color:#6B7280;margin-bottom:8px;">
        Verification Code
      </div>
      <div style="font-size:32px;font-weight:700;letter-spacing:0.24em;color:#4F46E5;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">
        ${safeCode}
      </div>
    </div>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;">
      <tr>
        <td style="border-radius:8px;background-color:#4F46E5;">
          <a href="${safeUrl}" class="pf-button" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
            Verify Email Address
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 8px 0;font-size:13px;line-height:1.6;color:#6B7280;">
      This code and verification link expire in <strong>${expiresInHours} hours</strong>.
    </p>
    <p style="margin:0;font-size:12px;line-height:1.5;color:#9CA3AF;word-break:break-all;">
      If the button doesn&apos;t work, copy this link into your browser: ${safeUrl}
    </p>
  `;

  const html = renderBaseEmailLayout({
    preheader: `Your PulseFlow verification code is ${code}`,
    heading: "Verify your email address",
    bodyHtml,
  });

  const text = [
    `Hi ${name},`,
    "",
    "Welcome to PulseFlow. Please verify your email address using the code or link below:",
    "",
    `Verification Code: ${code}`,
    `Verification Link: ${verificationUrl}`,
    "",
    `This code and link expire in ${expiresInHours} hours.`,
  ].join("\n");

  return {
    subject: "Verify your PulseFlow email address",
    html,
    text,
  };
}
