import { NextRequest, NextResponse } from "next/server";
import { QuotaError } from "@/lib/payments/entitlements";
import { sendEmailEngine } from "@/lib/email/dispatcher";
import { validateEmailWithMx } from "@/lib/email/validator";
import { getAuthContext } from "@/lib/auth/workspace-auth";

/**
 * POST /api/v1/emails/send
 * Authorization: Bearer sk_live_... (or authenticated browser session)
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    if (!auth) {
      return NextResponse.json(
        { error: "Unauthorized. Missing or invalid 'Authorization: Bearer sk_live_...' header or active session." },
        { status: 401 }
      );
    }

    const workspace = auth.workspace;
    const body = await req.json();
    const { from, to, subject, html, text, reply_to, track_opens, track_clicks, headers, attachments } = body;

    if (!from || !to || !subject) {
      return NextResponse.json(
        { error: "Missing required parameters: 'from', 'to', and 'subject' are mandatory." },
        { status: 422 }
      );
    }

    const recipientList = Array.isArray(to) ? to : [to];
    // Pre-flight recipient syntax & DNS MX validation (prevents hard bounces and mailbox suspensions)
    for (const recipient of recipientList) {
      const val = await validateEmailWithMx(recipient);
      if (!val.isValid) {
        return NextResponse.json(
          { error: `Invalid recipient address '${recipient}': ${val.reason}` },
          { status: 422 }
        );
      }
    }

    // Dispatch email
    const result = await sendEmailEngine({
      workspaceId: workspace.id,
      from,
      to: recipientList,
      subject,
      html,
      text,
      replyTo: reply_to,
      trackOpens: track_opens !== false,
      trackClicks: track_clicks !== false,
      headers,
      attachments,
    });

    return NextResponse.json(result, { status: result.status === "failed" ? 502 : result.status === "queued" ? 202 : 200 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to dispatch email." },
      { status: error instanceof QuotaError ? 429 : 422 }
    );
  }
}
