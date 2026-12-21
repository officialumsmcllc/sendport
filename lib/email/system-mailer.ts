import { mtaConfig } from "@/lib/email/mta";
import { dispatchDirectToMx } from "@/lib/email/direct-mx";

export interface SystemEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
}

/**
 * Universal System & Transactional Mailer.
 * Dispatches platform emails from "no-reply@getsendport.com"
 * 
 * Dispatch cascade:
 * 1. High-Speed SMTP / Amazon SES Relay (Over Port 465 SSL or 587 STARTTLS)
 * 2. Hostinger Enterprise HTTP Engine (engine.getsendport.com over HTTPS 443)
 * 3. Direct-to-MX DNS Dispatch (opportunistic Port 25 STARTTLS)
 */
export async function sendSystemEmail(options: SystemEmailOptions): Promise<boolean> {
  const fromName = options.fromName || "Sendport";
  const fromAddress = `"${fromName}" <no-reply@getsendport.com>`;
  const plainText = options.text || options.html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

  // Priority 1: Dedicated Autonomous VPS MTA Server (mail.getsendport.com - 165.140.241.63)
  try {
    const { mtaServerUrl, mtaSecretKey } = mtaConfig();
    const mtaRes = await fetch(`${mtaServerUrl}/v1/deliver`, {
      redirect: "error",
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-MTA-Key": mtaSecretKey,
      },
      body: JSON.stringify({
        from_address: fromAddress,
        to_addresses: [options.to],
        subject: options.subject,
        html: options.html,
        text: plainText,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (mtaRes.ok) {
      console.log(`[SYSTEM MAILER] Delivered to ${options.to} via Dedicated VPS MTA (${mtaServerUrl})`);
      return true;
    }
  } catch (mtaErr) {
    console.warn("[SYSTEM MAILER] VPS MTA attempt failed:", mtaErr);
  }

  // Priority 2: High-Speed SMTP / Amazon SES Relay (Port 465 SSL / 587 STARTTLS)
  // Essential for Render & cloud hosts where direct Port 25 is blocked
  if (process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_HOST) {
    try {
      const nodemailer = (await import("nodemailer")).default;
      const port = parseInt(process.env.SMTP_PORT || "465", 10);
      const isSecure = process.env.SMTP_SECURE === "true" || port === 465;

      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: isSecure,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
        connectionTimeout: 15000,
        greetingTimeout: 15000,
        socketTimeout: 20000,
        tls: {
          rejectUnauthorized: false,
          minVersion: "TLSv1.2",
        },
      });

      await transporter.sendMail({
        from: fromAddress,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: plainText,
      });

      console.log(`[SYSTEM MAILER] Delivered to ${options.to} via High-Speed SMTP/SES Relay.`);
      return true;
    } catch (smtpErr) {
      console.warn("[SYSTEM MAILER] SMTP/SES delivery attempt failed:", smtpErr);
    }
  }


  // Priority 3: Direct MX Dispatch (Direct to recipient mail server)
  try {
    const directResult = await dispatchDirectToMx({
      from: fromAddress,
      to: [options.to],
      subject: options.subject,
      html: options.html,
      text: plainText,
      messageId: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    });

    if (directResult.success) {
      console.log(`[SYSTEM MAILER] Successfully delivered to ${options.to} via Direct MX.`);
      return true;
    }
  } catch (err) {
    console.warn("[SYSTEM MAILER] Direct MX dispatch attempt failed:", err);
  }

  console.error(`[SYSTEM MAILER CRITICAL] All delivery tiers failed for recipient: ${options.to}`);
  return false;
}

// -------------------------------------------------------------
// BRANDED TRANSACTIONAL EMAIL TEMPLATES
// -------------------------------------------------------------

const emailHeader = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 580px; margin: 0 auto; padding: 28px; background: #0b0f19; border: 1px solid #1e293b; border-radius: 16px; color: #f8fafc;">
  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; padding-bottom: 20px; border-bottom: 1px solid #1e293b;">
    <div style="font-size: 20px; font-weight: 900; letter-spacing: -0.5px; color: #38bdf8;">
      Sendport <span style="font-size: 11px; padding: 2px 6px; background: #0284c7; color: #ffffff; border-radius: 4px; font-weight: 700;">ENGINE</span>
    </div>
    <span style="font-size: 11px; font-family: monospace; color: #64748b;">getsendport.com</span>
  </div>
`;

const emailFooter = `
  <hr style="border: none; border-top: 1px solid #1e293b; margin: 28px 0 20px 0;" />
  <div style="display: flex; justify-content: space-between; font-size: 11px; color: #64748b; font-family: monospace;">
    <span>Sendport Technologies &bull; Next-Gen Email Delivery</span>
    <a href="https://getsendport.com/docs" style="color: #38bdf8; text-decoration: none;">API Docs</a>
  </div>
</div>
`;

/**
 * 1. Welcome Onboarding Email (Signup)
 */
function onboardingEmail(title: string, description: string, action: string, url: string, note: string, code?: string) {
  const escape = (v: string) => v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;background:#f3f6fc">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f3f6fc"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:520px;border:1px solid #dce4ef;border-radius:16px">
<tr><td style="padding:26px 28px;border-bottom:1px solid #e5eaf3;font:bold 22px Arial,sans-serif;color:#2457df">Sendport</td></tr>
<tr><td style="padding:28px;font:16px/25px Arial,sans-serif;color:#40516c">
<h1 style="margin:0 0 14px;font:bold 25px/32px Arial,sans-serif;color:#112347">${escape(title)}</h1>
<p style="margin:0 0 22px">${escape(description)}</p>
${code ? `<div dir="ltr" style="margin-bottom:22px;background:#eef4ff;border-radius:10px;text-align:center;color:#153a94;font:bold 30px/72px monospace;letter-spacing:5px">${escape(code)}</div>` : ""}
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#2457df" style="border-radius:8px;padding:13px 22px"><a href="${escape(url)}" style="color:#fff;text-decoration:none;font:bold 16px Arial,sans-serif">${escape(action)}</a></td></tr></table>
<p style="margin:22px 0 0;color:#546580;font:14px/22px Arial,sans-serif">${escape(note)}</p></td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #e5eaf3;font:14px Arial,sans-serif"><a style="color:#2457df" href="https://getsendport.com/docs">Sendport documentation</a></td></tr>
</table></td></tr></table></body></html>`;
}

export async function sendWelcomeEmail(user: { email: string; name?: string | null }): Promise<boolean> {
  const title = "Welcome to Sendport";
  const intro = "Your workspace is ready. Connect the domain you use for email so recipients can verify who sent it.";
  const url = "https://getsendport.com/dashboard/domains";
  const note = "Have your DNS login handy. We’ll show you which records to add or update. Once verified, send a test from the API playground.";
  return sendSystemEmail({ to: user.email, subject: title,
    html: onboardingEmail(title, intro, "Set up my domain", url, note),
    text: [title, intro, url, note].join("\n\n") });
}

/**
 * 2. Package Upgrade & Payment Approval Confirmation Email
 */
export async function sendPlanUpgradeEmail(
  user: { email: string; name?: string | null },
  plan: string,
  dailyQuota: number
): Promise<boolean> {
  const name = user.name || "Customer";
  const planDisplay = plan === "SCALE_PRO" ? "Scale Pro" : plan === "GROWTH" ? "Growth" : plan;

  const html = `
${emailHeader}
  <div style="display: inline-block; background: #065f46; color: #34d399; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 20px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
    ✓ Account Upgraded
  </div>
  <h2 style="color: #ffffff; font-size: 22px; font-weight: 800; margin-top: 0; margin-bottom: 12px;">Congratulations, ${name}! 🎉</h2>
  <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
    Your payment has been verified and your Sendport workspace has been upgraded to the <strong>${planDisplay} Plan</strong>!
  </p>

  <div style="background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 20px; margin: 24px 0;">
    <p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 800; color: #34d399; text-transform: uppercase; letter-spacing: 0.5px;">Your New Active Limits:</p>
    <div style="display: flex; justify-content: space-between; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #1f2937;">
      <span style="font-size: 13px; color: #94a3b8;">Active Plan:</span>
      <span style="font-size: 13px; font-weight: 800; color: #ffffff;">${planDisplay}</span>
    </div>
    <div style="display: flex; justify-content: space-between; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #1f2937;">
      <span style="font-size: 13px; color: #94a3b8;">Daily Sending Limit:</span>
      <span style="font-size: 13px; font-weight: 800; color: #38bdf8;">${dailyQuota.toLocaleString()} emails/day</span>
    </div>
    <div style="display: flex; justify-content: space-between;">
      <span style="font-size: 13px; color: #94a3b8;">Primary Inbox Placement:</span>
      <span style="font-size: 13px; font-weight: 800; color: #34d399;">Active (2048-bit DKIM)</span>
    </div>
  </div>

  <div style="text-align: center; margin: 28px 0 20px 0;">
    <a href="https://getsendport.com/dashboard" style="background: #0284c7; color: #ffffff; padding: 13px 28px; font-size: 14px; font-weight: 800; text-decoration: none; border-radius: 10px; display: inline-block; box-shadow: 0 4px 14px rgba(2, 132, 199, 0.4);">
      Go to Dashboard &rarr;
    </a>
  </div>
${emailFooter}
  `;

  return sendSystemEmail({
    to: user.email,
    subject: `🎉 Your Sendport Workspace is upgraded to ${planDisplay}!`,
    html,
  });
}

/**
 * 3. Subscription Expiry Warning Email
 */
export async function sendPlanExpiryWarningEmail(
  user: { email: string; name?: string | null },
  plan: string,
  daysLeft: number
): Promise<boolean> {
  const name = user.name || "Customer";
  const planDisplay = plan === "SCALE_PRO" ? "Scale Pro" : plan === "GROWTH" ? "Growth" : plan;

  const html = `
${emailHeader}
  <div style="display: inline-block; background: #78350f; color: #f59e0b; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 20px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
    ⚠️ Expiration Notice
  </div>
  <h2 style="color: #ffffff; font-size: 22px; font-weight: 800; margin-top: 0; margin-bottom: 12px;">Subscription Expiring in ${daysLeft} Day${daysLeft === 1 ? "" : "s"}</h2>
  <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
    Hello ${name}, your Sendport <strong>${planDisplay}</strong> plan subscription is scheduled to expire in <strong>${daysLeft} days</strong>.
  </p>
  <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
    To prevent any interruptions to your transactional emails and API dispatch limits, please renew your subscription or submit a payment slip in your billing dashboard.
  </p>

  <div style="text-align: center; margin: 28px 0 20px 0;">
    <a href="https://getsendport.com/dashboard/billing" style="background: #f59e0b; color: #0f172a; padding: 13px 28px; font-size: 14px; font-weight: 800; text-decoration: none; border-radius: 10px; display: inline-block;">
      Renew Subscription &rarr;
    </a>
  </div>
${emailFooter}
  `;

  return sendSystemEmail({
    to: user.email,
    subject: `⚠️ Reminder: Your Sendport ${planDisplay} subscription expires in ${daysLeft} days`,
    html,
  });
}

/**
 * 3b. Subscription Plan Expired Action Email
 */
export async function sendSubscriptionExpiredEmail(
  user: { email: string; name?: string | null },
  plan: string
): Promise<boolean> {
  const name = user.name || "Customer";
  const planDisplay = plan === "SCALE_PRO" ? "Scale Pro" : plan === "GROWTH" ? "Growth" : plan;

  const html = `
${emailHeader}
  <div style="display: inline-block; background: #881337; color: #fb7185; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 20px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
    🚨 Action Required: Plan Expired
  </div>
  <h2 style="color: #ffffff; font-size: 22px; font-weight: 800; margin-top: 0; margin-bottom: 12px;">Your ${planDisplay} Subscription Has Expired</h2>
  <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin-bottom: 16px;">
    Hello ${name}, your monthly Sendport <strong>${planDisplay}</strong> plan subscription has expired.
  </p>
  <div style="background: rgba(244, 63, 94, 0.08); border-left: 3px solid #f43f5e; padding: 14px 18px; border-radius: 8px; margin-bottom: 24px;">
    <p style="color: #fda4af; font-size: 13px; font-weight: 700; margin: 0 0 6px 0;">
      Daily Quota Reset to Free Tier (100 emails/day)
    </p>
    <p style="color: #cbd5e1; font-size: 13px; line-height: 1.5; margin: 0;">
      To prevent your ongoing email dispatches from pausing or bouncing, please renew your subscription now. Your custom DKIM keys and domains remain active.
    </p>
  </div>
  <div style="text-align: center; margin: 28px 0 24px 0;">
    <a href="https://getsendport.com/dashboard/billing?renew=true#payment-section" style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: #0f172a; padding: 14px 32px; font-size: 14px; font-weight: 900; text-decoration: none; border-radius: 12px; display: inline-block; box-shadow: 0 4px 14px rgba(245, 158, 11, 0.35);">
      ⚡ Renew Subscription Now &rarr;
    </a>
  </div>
  <p style="color: #64748b; font-size: 12px; text-align: center; margin: 0;">
    Instant auto-activation available via Cryptomus Web3 (USDT, BTC, ETH). Zero delay.
  </p>
${emailFooter}
  `;

  return sendSystemEmail({
    to: user.email,
    subject: `🚨 Urgent: Your Sendport ${planDisplay} plan has expired – Renew to reactivate quota`,
    html,
  });
}

/**
 * 4. Password Reset Code Email
 */
export async function sendPasswordResetEmail(
  user: { email: string },
  recoveryCode: string
): Promise<boolean> {
  const html = `
${emailHeader}
  <h2 style="color: #ffffff; font-size: 20px; font-weight: 800; margin-top: 0; margin-bottom: 12px;">Password Reset Request</h2>
  <p style="color: #94a3b8; font-size: 14px; line-height: 1.6;">
    You requested a password reset for your Sendport account. Use the 6-digit verification code below to set a new password:
  </p>
  <div style="text-align: center; margin: 28px 0;">
    <span style="font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #38bdf8; background: #111827; border: 1px solid #1f2937; padding: 14px 28px; border-radius: 12px; display: inline-block;">${recoveryCode}</span>
  </div>
  <p style="color: #64748b; font-size: 12px; text-align: center; margin-bottom: 0;">
    This code expires in 15 minutes. If you did not request this, you can safely ignore this email.
  </p>
${emailFooter}
  `;

  return sendSystemEmail({
    to: user.email,
    subject: "Your Sendport Password Reset Code",
    html,
  });
}

/**
 * 5. Email Address Verification Email (for new users)
 */
export async function sendEmailVerificationEmail(
  user: { email: string; name?: string | null },
  verificationCode: string,
  verifyUrl?: string
): Promise<boolean> {
  const actionUrl = verifyUrl || `https://getsendport.com/signup?verify=${encodeURIComponent(user.email)}`;
  const title = "Verify your email address";
  const intro = "Enter this six-digit code on the Sendport verification page to finish setting up your account.";
  const note = "Keep this code private. If you didn’t request it, you can ignore this email.";
  return sendSystemEmail({ to: user.email, subject: "Verify your Sendport email address",
    html: onboardingEmail(title, intro, "Open verification page", actionUrl, note, verificationCode),
    text: [intro, verificationCode, actionUrl, note].join("\n\n") });
}

/**
 * 6. Daily Quota Warning & Exhaustion Alert
 */
export async function sendQuotaWarningEmail(
  user: { email: string; name?: string | null },
  workspaceName: string,
  used: number,
  limit: number
): Promise<boolean> {
  const percentage = Math.round((used / limit) * 100);
  const isFull = used >= limit;

  const html = `
${emailHeader}
  <div style="display: inline-block; background: ${isFull ? '#7f1d1d' : '#78350f'}; color: ${isFull ? '#f87171' : '#f59e0b'}; font-size: 11px; font-weight: 800; padding: 4px 10px; border-radius: 20px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
    ${isFull ? '🚨 Quota Exceeded' : '⚠️ Quota Warning (90%)'}
  </div>
  <h2 style="color: #ffffff; font-size: 22px; font-weight: 800; margin-top: 0; margin-bottom: 12px;">
    ${isFull ? 'Daily Sending Limit Reached' : 'Approaching Daily Email Limit'}
  </h2>
  <p style="color: #94a3b8; font-size: 14px; line-height: 1.6; margin-bottom: 20px;">
    Your workspace <strong>${workspaceName}</strong> has dispatched <strong>${used.toLocaleString()} of ${limit.toLocaleString()}</strong> emails today (${percentage}%).
  </p>

  <div style="background: #111827; border: 1px solid #1f2937; border-radius: 12px; padding: 18px; margin: 20px 0;">
    <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px;">
      <span style="color: #94a3b8;">Today's Usage:</span>
      <span style="font-weight: 800; color: ${isFull ? '#f87171' : '#f59e0b'};">${used} / ${limit}</span>
    </div>
    <div style="background: #1e293b; height: 8px; border-radius: 4px; overflow: hidden;">
      <div style="background: ${isFull ? '#ef4444' : '#f59e0b'}; height: 100%; width: ${Math.min(percentage, 100)}%;"></div>
    </div>
  </div>

  <p style="color: #94a3b8; font-size: 13px; line-height: 1.6;">
    Daily quotas automatically reset at 00:00 UTC. To increase your limit immediately or add pay-as-you-go credits, upgrade your workspace plan:
  </p>

  <div style="text-align: center; margin: 24px 0 20px 0;">
    <a href="https://getsendport.com/dashboard/billing" style="background: #0284c7; color: #ffffff; padding: 12px 26px; font-size: 14px; font-weight: 800; text-decoration: none; border-radius: 10px; display: inline-block;">
      Upgrade Limits in Billing &rarr;
    </a>
  </div>
${emailFooter}
  `;

  return sendSystemEmail({
    to: user.email,
    subject: `${isFull ? '🚨 Action Required:' : '⚠️ Warning:'} ${workspaceName} reached ${percentage}% of daily email quota`,
    html,
  });
}

