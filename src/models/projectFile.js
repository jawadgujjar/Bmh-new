import mongoose from "mongoose";

/**
 * A document shared on a client project (by the client or by our team).
 * The bytes live in MongoDB GridFS (bucket "projectFiles"); this is the index.
 * Files belong to the whole project: every month / round of a series sees them.
 */
const ProjectFileSchema = new mongoose.Schema(
  {
    client: { type: mongoose.Schema.Types.ObjectId, ref: "Client", required: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true }, // round it was shared on
    seriesKey: { type: String, required: true, index: true }, // String(order.seriesId || order._id)
    gridId: { type: mongoose.Schema.Types.ObjectId, required: true },

    name: { type: String, required: true, maxlength: 180 },
    ext: { type: String, default: "" },
    size: { type: Number, required: true },
    contentType: { type: String, default: "application/octet-stream" },
    note: { type: String, default: "", maxlength: 300 },

    uploadedBy: { type: String, enum: ["client", "team"], required: true },
    uploaderName: { type: String, default: "" },
  },
  { timestamps: true }
);

ProjectFileSchema.index({ seriesKey: 1, createdAt: -1 });

export default mongoose.models.ProjectFile || mongoose.model("ProjectFile", ProjectFileSchema);
