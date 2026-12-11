import { escapeHtml, renderBaseEmailLayout } from "./base-layout.js";

export interface PasswordResetEmailData {
  name: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

export function buildPasswordResetEmail({
  name,
  resetUrl,
  expiresInMinutes = 30,
}: PasswordResetEmailData): { subject: string; html: string; text: string } {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">
      Hi ${safeName}, we received a request to reset the password for your PulseFlow account.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;">
      <tr>
        <td style="border-radius:8px;background-color:#4F46E5;">
          <a href="${safeUrl}" class="pf-button" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
            Reset Password
          </a>
        </td>
      </tr>
    </table>
    <div style="margin:20px 0;padding:14px 16px;background-color:#FEF3C7;border-left:4px solid #D97706;border-radius:6px;font-size:13px;line-height:1.5;color:#92400E;">
      This single-use link expires in <strong>${expiresInMinutes} minutes</strong>. Once your password is updated, all existing sessions will be signed out for security.
    </div>
    <p style="margin:0;font-size:12px;line-height:1.5;color:#9CA3AF;word-break:break-all;">
      If the button doesn&apos;t work, copy this link into your browser: ${safeUrl}
    </p>
  `;

  const html = renderBaseEmailLayout({
    preheader: "Reset your PulseFlow account password",
    heading: "Reset your password",
    bodyHtml,
    footerNote:
      "If you did not request a password reset, no changes were made to your account and you can safely ignore this email.",
  });

  const text = [
    `Hi ${name},`,
    "",
    "We received a request to reset your PulseFlow password.",
    `Reset your password here: ${resetUrl}`,
    "",
    `This single-use link expires in ${expiresInMinutes} minutes.`,
    "If you did not request this, you can safely ignore this email.",
  ].join("\n");

  return {
    subject: "Reset your PulseFlow password",
    html,
    text,
  };
}
