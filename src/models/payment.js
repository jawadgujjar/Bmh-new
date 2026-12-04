import mongoose from "mongoose";

/**
 * One payment against a client order.
 *
 *   pending   → Stripe checkout opened, not paid yet
 *   review    → money received by Stripe, waiting for the admin to verify
 *   paid      → admin approved: counts towards the order, invoice available
 *   rejected  → admin rejected (Stripe payments are refunded)
 *   expired   → checkout abandoned / failed
 */
export const PAYMENT_RECORD_STATUSES = ["pending", "review", "paid", "rejected", "expired"];

const PaymentSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true, index: true },

    amount: { type: Number, required: true, min: 0.5 }, // USD
    currency: { type: String, default: "usd" },
    method: { type: String, enum: ["stripe", "bank-transfer", "cash", "other"], default: "stripe" },
    status: { type: String, enum: PAYMENT_RECORD_STATUSES, default: "pending", index: true },

    // Stripe references
    // No default: a sparse unique index skips missing fields but NOT nulls,
    // so a null default makes the 2nd payment fail with a duplicate key.
    stripeSessionId: { type: String, index: { unique: true, sparse: true } },
    stripePaymentIntentId: { type: String, default: null },
    stripeRefundId: { type: String, default: null },
    cardBrand: { type: String, default: "" },
    cardLast4: { type: String, default: "" },
    receiptUrl: { type: String, default: "" },

    paidAt: { type: Date, default: null }, // money received
    reviewedAt: { type: Date, default: null }, // admin approved / rejected
    reviewedBy: { type: String, default: "" },
    adminNote: { type: String, default: "", maxlength: 1000 },
    reference: { type: String, default: "", maxlength: 120 }, // manual payments (bank ref…)

    // Assigned when the admin approves
    invoiceNumber: { type: String, index: { unique: true, sparse: true } },
    invoicedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.Payment || mongoose.model("Payment", PaymentSchema);
