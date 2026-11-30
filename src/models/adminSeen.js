import mongoose from "mongoose";

// When an admin last opened each admin-panel section. Anything created after
// `seenAt` counts as a new notification for that section.
const AdminSeenSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  seenAt: { type: Date, required: true },
});

export default mongoose.models.AdminSeen || mongoose.model("AdminSeen", AdminSeenSchema);
