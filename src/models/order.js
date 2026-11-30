import mongoose from "mongoose";

// A service a client has requested from the client portal.
export const ORDER_STATUSES = ["pending", "in-progress", "in-review", "delivered", "cancelled"];

const UpdateSchema = new mongoose.Schema(
  {
    message: { type: String, default: "", maxlength: 2000 },
    status: { type: String, enum: ORDER_STATUSES },
    progress: { type: Number, min: 0, max: 100 },
    by: { type: String, enum: ["client", "team"], default: "team" },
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
    progress: { type: Number, min: 0, max: 100, default: 0 },
    estimatedDelivery: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },

    // Payment integration comes later; admin can set the agreed price now
    price: { type: Number, default: null, min: 0 },
    paymentStatus: { type: String, enum: ["unpaid", "paid"], default: "unpaid" },

    updates: { type: [UpdateSchema], default: [] },
  },
  { timestamps: true }
);

export default mongoose.models.Order || mongoose.model("Order", OrderSchema);
