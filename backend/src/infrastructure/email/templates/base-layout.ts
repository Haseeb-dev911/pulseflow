export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface BaseEmailLayoutParams {
  preheader: string;
  heading: string;
  bodyHtml: string;
  footerNote?: string;
}

export function renderBaseEmailLayout({
  preheader,
  heading,
  bodyHtml,
  footerNote = "If you did not request this email, you can safely ignore it.",
}: BaseEmailLayoutParams): string {
  const safePreheader = escapeHtml(preheader);
  const safeHeading = escapeHtml(heading);
  const safeFooterNote = escapeHtml(footerNote);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeading}</title>
  <style>
    @media only screen and (max-width: 600px) {
      .pf-container { width: 100% !important; padding: 16px !important; }
      .pf-card { padding: 24px 20px !important; }
      .pf-button { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F4F5F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${safePreheader}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#F4F5F8;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" class="pf-container" width="560" cellspacing="0" cellpadding="0" border="0" style="width:560px;max-width:100%;">
          <tr>
            <td style="padding-bottom:20px;text-align:center;">
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                  <td style="background-color:#4F46E5;border-radius:10px;width:36px;height:36px;text-align:center;vertical-align:middle;color:#FFFFFF;font-weight:700;font-size:18px;">P</td>
                  <td style="padding-left:10px;font-size:20px;font-weight:700;color:#111827;letter-spacing:-0.02em;">PulseFlow</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td class="pf-card" style="background-color:#FFFFFF;border:1px solid #E5E7EB;border-radius:14px;padding:36px 32px;box-shadow:0 2px 8px rgba(17,24,39,0.04);">
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#111827;">${safeHeading}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 12px 0 12px;text-align:center;font-size:12px;line-height:1.6;color:#6B7280;">
              <p style="margin:0 0 6px 0;">${safeFooterNote}</p>
              <p style="margin:0;color:#9CA3AF;">&copy; ${new Date().getUTCFullYear()} PulseFlow. Workspace collaboration &amp; project execution.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
