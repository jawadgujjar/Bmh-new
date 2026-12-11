import mongoose from "mongoose";

// A service a client has requested from the client portal (or that the admin
// opened for them).
export const ORDER_STATUSES = ["pending", "in-progress", "in-review", "on-hold", "delivered", "cancelled"];
export const ORDER_PRIORITIES = ["low", "normal", "high", "urgent"];
export const PAYMENT_STATUSES = ["unpaid", "partial", "paid"];
export const ENGAGEMENTS = ["one-time", "monthly"];

const UpdateSchema = new mongoose.Schema(
  {
    message: { type: String, default: "", maxlength: 2000 },
    status: { type: String, enum: ORDER_STATUSES },
    progress: { type: Number, min: 0, max: 100 },
    by: { type: String, enum: ["client", "team"], default: "team" },
    // "status" | "progress" | "note" | "pricing" | "payment" | "created"
    kind: { type: String, default: "note" },
  },
  { timestamps: true }
);

// Admin-only notes: never sent to the client
const InternalNoteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, maxlength: 2000 },
    by: { type: String, default: "" },
  },
  { timestamps: true }
);

const OrderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },

    service: {
      subcategoryId: { type: mongoose.Schema.Types.ObjectId, ref: "SubCategory" },
      name: { type: String, required: true },
      category: { type: String, default: "" },
    },
    title: { type: String, required: true, maxlength: 160 },
    details: { type: String, default: "", maxlength: 5000 },
    budget: { type: String, default: "", maxlength: 60 },
    preferredDeadline: { type: Date, default: null },

    status: { type: String, enum: ORDER_STATUSES, default: "pending", index: true },
    priority: { type: String, enum: ORDER_PRIORITIES, default: "normal" },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    assignedTo: { type: String, default: "", maxlength: 120 },
    startedAt: { type: Date, default: null }, // set when work first starts
    // Day the client made the first approved payment. Work starts on this
    // day, and for monthly plans Month 1 (and so the billing date) too.
    activatedAt: { type: Date, default: null },
    // Monthly: day of the month each payment is due (from the first payment).
    // Short months use their last day (31 → Feb 28 → Mar 31).
    billingDay: { type: Number, default: null, min: 1, max: 31 },
    estimatedDelivery: { type: Date, default: null },
    deliveredAt: { type: Date, default: null }, // set automatically on "delivered"

    // Pricing: a fixed total, or hourly rate × hours. `price` is the computed
    // total in USD (kept for older code / reports).
    pricing: {
      type: { type: String, enum: ["fixed", "hourly"], default: "fixed" },
      fixedAmount: { type: Number, default: null, min: 0 },
      hourlyRate: { type: Number, default: null, min: 0 },
      hours: { type: Number, default: null, min: 0 },
    },
    price: { type: Number, default: null, min: 0 },
    amountPaid: { type: Number, default: 0, min: 0 }, // sum of admin-approved payments
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "unpaid" },

    /* ---- Repeat / monthly work ----------------------------------------
       Every round of the same project is its own order (own status,
       progress, delivery, price, payments and invoice). Rounds are linked
       by `seriesId` (the first order's _id) and numbered by `cycle`.
       - one-time: a new round is opened when the client orders it again
       - monthly:  each month is a round with a billing period          */
    engagement: { type: String, enum: ENGAGEMENTS, default: "one-time" },
    seriesId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null, index: true },
    cycle: { type: Number, default: 1, min: 1 },
    previousOrder: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    nextOrder: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
    period: {
      start: { type: Date, default: null },
      end: { type: Date, default: null },
    },
    autoRenew: { type: Boolean, default: true }, // monthly: start next month on delivery

    updates: { type: [UpdateSchema], default: [] },
    internalNotes: { type: [InternalNoteSchema], default: [], select: false },
  },
  { timestamps: true }
);

/** Total in USD from the pricing block (null when not priced yet). */
export function computeTotal(pricing = {}) {
  if (pricing.type === "hourly") {
    if (typeof pricing.hourlyRate !== "number" || typeof pricing.hours !== "number") return null;
    return Math.round(pricing.hourlyRate * pricing.hours * 100) / 100;
  }
  return typeof pricing.fixedAmount === "number" ? pricing.fixedAmount : null;
}

/** unpaid / partial / paid from the total and what has been approved. */
export function paymentStatusFor(total, paid) {
  if (!paid || paid <= 0) return "unpaid";
  if (typeof total === "number" && paid + 0.005 >= total) return "paid";
  return "partial";
}

export default mongoose.models.Order || mongoose.model("Order", OrderSchema);

/** Series key for any order (older orders have no seriesId). */
export const seriesKeyOf = (o) => String(o.seriesId || o._id);
