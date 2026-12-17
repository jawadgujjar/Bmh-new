import mongoose from "mongoose";

// A free consultation booked from the website's "Schedule a Free Google
// Meet" form. Times are stored in UTC; timeZone is the visitor's own zone.
export const MEETING_STATUSES = ["scheduled", "accepted", "rejected"];

const MeetingSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    startTime: { type: Date, required: true, index: true },
    endTime: { type: Date, required: true },
    timeZone: { type: String, default: "" }, // visitor's IANA zone, e.g. Asia/Karachi
    country: { type: String, default: "" }, // ISO code, e.g. PK
    meetLink: { type: String, default: "" },
    eventId: { type: String, default: "" }, // Google Calendar event
    htmlLink: { type: String, default: "" },
    page: { type: String, default: "", maxlength: 300 }, // where it was booked

    status: { type: String, enum: MEETING_STATUSES, default: "scheduled", index: true },
    adminNote: { type: String, default: "", maxlength: 1000 }, // reason sent on reject
    decidedAt: { type: Date, default: null },
    decidedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

export default mongoose.models.Meeting || mongoose.model("Meeting", MeetingSchema);
