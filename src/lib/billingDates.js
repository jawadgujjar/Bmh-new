/* Billing dates shared by the server and both portals (no server imports).

   A project starts on the day of its first payment. A monthly plan's
   Month 1 runs from that day for one calendar month, and every next
   payment is due on the same date of the following month:

     paid Dec 9  →  Month 1: Dec 9 – Jan 8  →  Month 2 due Jan 9 …   */

/** Date the next monthly payment is due (day after this period ends), or null. */
export function nextDueDate(order) {
  if (order?.engagement !== "monthly" || !order?.period?.end) return null;
  const d = new Date(order.period.end);
  d.setDate(d.getDate() + 1);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** True while the project is waiting for its first payment to start. */
export const awaitingFirstPayment = (order) =>
  !!order && !order.activatedAt && !(order.amountPaid > 0) && order.status === "pending";
