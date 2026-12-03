import mongoose from "mongoose";

// Website customers (client portal). Kept separate from the staff `User`
// model so a customer account can never carry an admin/staff role.
const ClientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, default: "", trim: true, maxlength: 40 },
    company: { type: String, default: "", trim: true, maxlength: 160 },
    password: { type: String, required: true, select: false }, // bcrypt hash

    // Block / suspend (managed from the admin portal)
    status: { type: String, enum: ["active", "blocked"], default: "active" },
    blockedUntil: { type: Date, default: null }, // null + blocked = permanent
    blockReason: { type: String, default: "", maxlength: 500 },

    // Bumped on block / password change so every existing session is invalidated
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date, default: null },
    createdByAdmin: { type: Boolean, default: false }, // account opened from the admin portal

    // Password reset: client requests → admin approves → e-mail with link
    resetRequest: {
      status: { type: String, enum: ["none", "pending", "approved", "rejected"], default: "none" },
      requestedAt: { type: Date, default: null },
      reviewedAt: { type: Date, default: null },
      origin: { type: String, default: "" }, // site the request came from (allow-listed)
    },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpires: { type: Date, default: null, select: false },
  },
  { timestamps: true }
);

export default mongoose.models.Client || mongoose.model("Client", ClientSchema);
