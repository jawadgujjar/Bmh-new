"use client";

import { useState } from "react";
import { App, InputNumber, Modal, Spin } from "antd";
import { FiCreditCard, FiDownload, FiLock, FiFileText } from "react-icons/fi";
import { PaymentBadge, formatDate, money } from "./status";
import { awaitingFirstPayment, nextDueDate } from "@/lib/billingDates";
import styles from "../../styles/account/account.module.css";

const round2 = (n) => Math.round(n * 100) / 100;

/** What's still open on an order (total − approved − being verified). */
export function openBalance(order) {
  if (typeof order.price !== "number") return null;
  return Math.max(0, round2(order.price - (order.amountPaid || 0) - (order.amountInReview || 0)));
}

async function startCheckout(orderId, amount) {
  const res = await fetch(`/api/client/orders/${orderId}/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(amount ? { amount } : {}),
  });
  const json = await res.json();
  if (!json.success || !json.url) throw new Error(json.error || "Could not start the payment.");
  window.location.href = json.url; // Stripe-hosted checkout
}

/** Pricing + pay online, shown inside the project drawer. */
export function PaymentPanel({ order }) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const [partialOpen, setPartialOpen] = useState(false);
  const [amount, setAmount] = useState(null);

  const priced = typeof order.price === "number";
  const due = openBalance(order);
  const paidPct = priced && order.price > 0 ? Math.min(100, Math.round(((order.amountPaid || 0) / order.price) * 100)) : 0;
  const hourly = order.pricing?.type === "hourly";
  const monthly = order.engagement === "monthly";
  const shortDate = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const period = order.period?.start && order.period?.end ? `${shortDate(order.period.start)} – ${formatDate(order.period.end)}` : "";
  const canPay = priced && due >= 1 && order.status !== "cancelled";

  const pay = async (value) => {
    setBusy(true);
    try {
      await startCheckout(order._id, value);
    } catch (err) {
      message.error(err.message);
      setBusy(false);
    }
  };

  if (!priced) {
    return (
      <div className={styles.detailBlock}>
        <h4>Price & payment</h4>
        <p className={styles.detailText}>
          {monthly
            ? "Our team will confirm your monthly fee shortly. You'll be able to pay each month securely online here."
            : "Our team will confirm the price after reviewing your request. You'll be able to pay securely online here."}
        </p>
      </div>
    );
  }

  return (
    <div className={styles.detailBlock}>
      <h4>Price & payment</h4>
      <div className={styles.priceHero}>
        <div>
          <small>{monthly ? `Monthly fee · Month ${order.cycle || 1}` : hourly ? "Hourly project" : "Project total"}</small>
          <div className={styles.priceBig}>
            {money(order.price)}
            {monthly && <span className={styles.perMonth}>/ month</span>}
          </div>
          {hourly && (
            <div className={styles.priceSub}>
              {money(order.pricing.hourlyRate)}/hour × {order.pricing.hours} hours{monthly ? " per month" : ""}
            </div>
          )}
          {monthly && (
            <div className={styles.priceSub}>
              {period
                ? `This month: ${period}${nextDueDate(order) && !order.nextOrder ? ` · next payment due ${formatDate(nextDueDate(order))}` : ""}`
                : "Your plan starts on the day you pay. Each next payment is due on that same date every month."}
            </div>
          )}
          {!monthly && awaitingFirstPayment(order) && (
            <div className={styles.priceSub}>Work starts on the day you make your payment.</div>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <small>Paid</small>
          <strong style={{ fontSize: 18 }}>{paidPct}%</strong>
        </div>
      </div>
      <div className={styles.payBar}>
        <div className={styles.payBarFill} style={{ width: `${paidPct}%` }} />
      </div>
      <div className={styles.payGrid}>
        <div>
          <small>Paid</small>
          <strong style={{ color: "#3ddc97" }}>{money(order.amountPaid || 0)}</strong>
        </div>
        <div>
          <small>Verifying</small>
          <strong style={{ color: order.amountInReview ? "#f5b74f" : undefined }}>{money(order.amountInReview || 0)}</strong>
        </div>
        <div>
          <small>Balance due</small>
          <strong>{money(due)}</strong>
        </div>
      </div>

      {canPay ? (
        <>
          <div className={styles.payActions}>
            <button className={styles.primaryBtn} disabled={busy} onClick={() => pay(null)}>
              {busy ? <Spin size="small" /> : <FiCreditCard />} {monthly ? `Pay this month's ${money(due)}` : `Pay ${money(due)} now`}
            </button>
            {due > 1 && (
              <button
                className={styles.ghostBtn}
                disabled={busy}
                onClick={() => {
                  setAmount(null);
                  setPartialOpen(true);
                }}
              >
                Pay a part
              </button>
            )}
          </div>
          <p className={styles.payHint}>
            <FiLock /> Secure checkout by Stripe. Your invoice is available once our team verifies the payment.
          </p>
        </>
      ) : order.paymentStatus === "paid" ? (
        <p className={styles.detailText} style={{ color: "#3ddc97" }}>
          {monthly ? `Month ${order.cycle || 1} is fully paid. Next month's fee will appear here when it starts.` : "Fully paid. Thank you!"}
        </p>
      ) : order.amountInReview ? (
        <p className={styles.detailText}>Your payment is being verified by our team.</p>
      ) : null}

      <Modal
        open={partialOpen}
        title="Pay part of the balance"
        okText={amount ? `Continue to pay ${money(amount)}` : "Continue"}
        okButtonProps={{ disabled: !amount || amount < 1 || amount > due, loading: busy }}
        onOk={() => pay(amount)}
        onCancel={() => setPartialOpen(false)}
        zIndex={10060}
        rootClassName={styles.portalVars}
      >
        <p style={{ color: "rgba(255,255,255,0.65)" }}>Enter any amount between $1 and {money(due)}.</p>
        <InputNumber
          autoFocus
          size="large"
          min={1}
          max={due}
          precision={2}
          prefix="$"
          value={amount}
          onChange={setAmount}
          style={{ width: "100%" }}
          placeholder={String(due)}
        />
      </Modal>
    </div>
  );
}

/** "Payments & invoices" tab. */
export function PaymentsTab({ payments, loading, orders, onOpenProject }) {
  const { message } = App.useApp();
  const [downloading, setDownloading] = useState(null);

  const download = async (p) => {
    setDownloading(p._id);
    try {
      const res = await fetch(`/api/client/payments/${p._id}/invoice`, { cache: "no-store" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Download failed");
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `${p.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (err) {
      message.error(err.message);
    } finally {
      setDownloading(null);
    }
  };

  if (loading) {
    return (
      <div className={styles.loadingScreen}>
        <Spin />
      </div>
    );
  }

  const paidTotal = payments.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount, 0);
  const dueTotal = orders.reduce((s, o) => s + (o.status === "cancelled" ? 0 : openBalance(o) || 0), 0);
  const dueOrders = orders.filter((o) => o.status !== "cancelled" && (openBalance(o) || 0) >= 1);

  return (
    <>
      <div className={styles.payGrid} style={{ marginBottom: 20 }}>
        <div>
          <small>Total paid</small>
          <strong style={{ color: "#3ddc97" }}>{money(paidTotal)}</strong>
        </div>
        <div>
          <small>Invoices</small>
          <strong>{payments.filter((p) => p.status === "paid").length}</strong>
        </div>
        <div>
          <small>Balance due</small>
          <strong style={{ color: dueTotal ? "#ffa500" : undefined }}>{money(dueTotal)}</strong>
        </div>
      </div>

      {dueOrders.length > 0 && (
        <div className={styles.payList} style={{ marginBottom: 24 }}>
          {dueOrders.map((o) => (
            <div key={o._id} className={styles.payItem}>
              <div>
                <h4>
                  {o.title}
                  {o.engagement === "monthly" ? ` · Month ${o.cycle || 1}` : ""}
                </h4>
                <p>
                  {o.orderNumber} · {o.engagement === "monthly" ? `Monthly fee ${money(o.price)}` : `Total ${money(o.price)}`} · Paid {money(o.amountPaid || 0)}
                </p>
              </div>
              <div className={styles.payAmount}>{money(openBalance(o))}</div>
              <button className={styles.invoiceBtn} onClick={() => onOpenProject(o._id)}>
                <FiCreditCard /> Pay now
              </button>
            </div>
          ))}
        </div>
      )}

      {!payments.length ? (
        <div className={`${styles.panel} ${styles.empty}`}>
          <div className={styles.emptyIcon}>
            <FiFileText size={30} />
          </div>
          <h3>No payments yet</h3>
          <p>When you pay for a project, the payment and its invoice appear here.</p>
        </div>
      ) : (
        <div className={styles.payList}>
          {payments.map((p) => (
            <div key={p._id} className={styles.payItem}>
              <div>
                <h4>{p.order?.title || "Project"}</h4>
                <p>
                  {formatDate(p.paidAt || p.createdAt)} · {p.order?.orderNumber}
                  {p.cardLast4 ? ` · Card ···· ${p.cardLast4}` : p.method !== "stripe" ? ` · ${p.method.replace("-", " ")}` : ""}
                </p>
                <div style={{ marginTop: 6 }}>
                  <PaymentBadge status={p.status} />
                </div>
              </div>
              <div className={styles.payAmount}>{money(p.amount)}</div>
              {p.status === "paid" && p.invoiceNumber ? (
                <button className={styles.invoiceBtn} disabled={downloading === p._id} onClick={() => download(p)}>
                  {downloading === p._id ? <Spin size="small" /> : <FiDownload />} {p.invoiceNumber}
                </button>
              ) : p.status === "review" ? (
                <span className={styles.waitNote}>Invoice after verification</span>
              ) : (
                <span className={styles.waitNote}>{p.adminNote || "—"}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
