import mongoose from "mongoose";

// Atomic sequences (e.g. invoice numbers)
const CounterSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model("Counter", CounterSchema);

/** Next value of a named sequence (1, 2, 3…), safe under concurrency. */
export async function nextSequence(key) {
  const doc = await Counter.findOneAndUpdate({ key }, { $inc: { seq: 1 } }, { upsert: true, new: true });
  return doc.seq;
}

export default Counter;
