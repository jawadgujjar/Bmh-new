import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Meeting from "@/models/meeting";
import { requireAuth } from "@/lib/apiAuth";
import { safeError, escapeHtml, cleanString } from "@/lib/security";
import { isObjectId } from "@/lib/clientAuth";
import { getCalendarClient } from "@/lib/googleCalendar";
import { sendMail, brandedEmail, SITE_URL } from "@/lib/mailer";
import { formatInZone, zoneAbbr, ADMIN_TIME_ZONE } from "@/lib/meetingTime";

export const dynamic = "force-dynamic";

/* Client's own time for e-mails: "Wed, Dec 17, 2026, 10:00 AM (GMT+5)" */
const clientTime = (m) => {
  const tz = m.timeZone || ADMIN_TIME_ZONE;
  return `${formatInZone(m.startTime, tz)} (${zoneAbbr(m.startTime, tz)})`;
};

/**
 * Accept or reject a booked meeting.
 *   { action: "accept" | "reject", note?: string, notify?: boolean }
 * Reject also removes the Google Calendar event (and its Meet link).
 */
export async function PATCH(req, { params }) {
  const auth = requireAuth(req, ["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!isObjectId(id)) return NextResponse.json({ success: false, error: "Invalid meeting" }, { status: 400 });

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    if (!["accept", "reject"].includes(action)) {
      return NextResponse.json({ success: false, error: "Unknown action" }, { status: 400 });
    }
    const note = cleanString(body.note, 1000);
    const notify = body.notify !== false;

    await dbConnect();
    const meeting = await Meeting.findById(id);
    if (!meeting) return NextResponse.json({ success: false, error: "Meeting not found" }, { status: 404 });
    if (meeting.status === "rejected") {
      return NextResponse.json({ success: false, error: "This meeting was already rejected." }, { status: 409 });
    }
    if (action === "accept" && meeting.status === "accepted") {
      return NextResponse.json({ success: true, data: meeting });
    }

    // Reject: cancel the calendar event first, so the Meet link stops working
    let calendarWarning = "";
    if (action === "reject" && meeting.eventId) {
      try {
        const calendar = await getCalendarClient();
        if (calendar) {
          await calendar.events.delete({ calendarId: "primary", eventId: meeting.eventId, sendUpdates: "none" });
        } else {
          calendarWarning = "Google Calendar is not connected, so the calendar event was not removed.";
        }
      } catch (err) {
        // Already deleted in Google Calendar (404/410) is fine
        const code = err?.code || err?.response?.status;
        if (code !== 404 && code !== 410) {
          console.error("[admin.meetings] calendar delete failed", err?.message || err);
          calendarWarning = "The calendar event could not be removed. Please delete it in Google Calendar.";
        }
      }
    }

    meeting.status = action === "accept" ? "accepted" : "rejected";
    meeting.adminNote = note;
    meeting.decidedAt = new Date();
    meeting.decidedBy = auth.user?.email || "";
    await meeting.save();

    let mailWarning = "";
    if (notify) {
      const sent = await sendMail({
          to: meeting.email,
          subject:
            action === "accept"
              ? "Your consultation is confirmed - Brand Marketing Hub"
              : "About your consultation request - Brand Marketing Hub",
          html: brandedEmail(
            action === "accept"
              ? {
                  heading: "See you soon!",
                  bodyHtml: `<p>Hi ${escapeHtml(meeting.name)},</p>
                     <p>Our team has confirmed your free consultation on <strong>${escapeHtml(clientTime(meeting))}</strong>.</p>
                     ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}
                     <p>Use the button below to join at the scheduled time.</p>`,
                  cta: meeting.meetLink ? { label: "Join Google Meet", url: meeting.meetLink } : undefined,
                }
              : {
                  heading: "We couldn't keep this meeting",
                  bodyHtml: `<p>Hi ${escapeHtml(meeting.name)},</p>
                     <p>Unfortunately we can't make the consultation on <strong>${escapeHtml(clientTime(meeting))}</strong>, so it has been cancelled.</p>
                     ${note ? `<p style="background:#1f1f1f;padding:12px;border-radius:8px;white-space:pre-wrap;">${escapeHtml(note)}</p>` : ""}
                     <p>You're welcome to book another time that suits you.</p>`,
                  cta: { label: "Book Another Time", url: SITE_URL },
                }
          ),
        });
      if (!sent) mailWarning = "The email to the client could not be sent.";
    }

    return NextResponse.json({
      success: true,
      data: meeting,
      warning: [calendarWarning, mailWarning].filter(Boolean).join(" "),
    });
  } catch (err) {
    return safeError(err, { context: "admin.meetings.PATCH" });
  }
}
