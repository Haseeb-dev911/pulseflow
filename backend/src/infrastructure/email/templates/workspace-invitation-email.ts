import { ROLE_LABELS, type Role } from "../../../shared/constants/rbac.js";
import { escapeHtml, renderBaseEmailLayout } from "./base-layout.js";

export interface WorkspaceInvitationEmailData {
  workspaceName: string;
  inviterName: string;
  inviterTitle?: string;
  role: Role;
  acceptUrl: string;
  expiresInDays?: number;
}

export function buildWorkspaceInvitationEmail({
  workspaceName,
  inviterName,
  inviterTitle,
  role,
  acceptUrl,
  expiresInDays = 7,
}: WorkspaceInvitationEmailData): { subject: string; html: string; text: string } {
  const safeWorkspace = escapeHtml(workspaceName);
  const safeInviter = escapeHtml(inviterName);
  const safeTitle = inviterTitle ? escapeHtml(inviterTitle) : "";
  const safeRoleLabel = escapeHtml(ROLE_LABELS[role] ?? role);
  const safeUrl = escapeHtml(acceptUrl);

  const inviterLine = safeTitle
    ? `<strong>${safeInviter}</strong> (${safeTitle})`
    : `<strong>${safeInviter}</strong>`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#374151;">
      ${inviterLine} invited you to collaborate in the <strong>${safeWorkspace}</strong> workspace on PulseFlow.
    </p>
    <div style="margin:20px 0;padding:18px 20px;background-color:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        <tr>
          <td style="font-size:13px;color:#6B7280;padding-bottom:6px;">Workspace</td>
          <td style="font-size:14px;font-weight:600;color:#111827;text-align:right;padding-bottom:6px;">${safeWorkspace}</td>
        </tr>
        <tr>
          <td style="font-size:13px;color:#6B7280;">Assigned Role</td>
          <td style="text-align:right;">
            <span style="display:inline-block;padding:4px 10px;background-color:#EEF2FF;color:#4338CA;border-radius:9999px;font-size:12px;font-weight:600;">
              ${safeRoleLabel}
            </span>
          </td>
        </tr>
      </table>
    </div>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;">
      <tr>
        <td style="border-radius:8px;background-color:#4F46E5;">
          <a href="${safeUrl}" class="pf-button" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:8px;">
            Accept Invitation
          </a>
        </td>
      </tr>
    </table>
    <p style="margin:0 0 8px 0;font-size:13px;line-height:1.6;color:#6B7280;">
      This invitation expires in <strong>${expiresInDays} days</strong>.
    </p>
    <p style="margin:0;font-size:12px;line-height:1.5;color:#9CA3AF;word-break:break-all;">
      If the button doesn&apos;t work, copy this link into your browser: ${safeUrl}
    </p>
  `;

  const html = renderBaseEmailLayout({
    preheader: `${inviterName} invited you to join ${workspaceName} on PulseFlow`,
    heading: `Join ${workspaceName} on PulseFlow`,
    bodyHtml,
  });

  const text = [
    `${inviterName}${inviterTitle ? ` (${inviterTitle})` : ""} invited you to join ${workspaceName} on PulseFlow.`,
    `Assigned Role: ${ROLE_LABELS[role] ?? role}`,
    "",
    `Accept invitation: ${acceptUrl}`,
    "",
    `This invitation expires in ${expiresInDays} days.`,
  ].join("\n");

  return {
    subject: `You're invited to join ${workspaceName} on PulseFlow`,
    html,
    text,
  };
}
