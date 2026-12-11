"use client";

import { useMemo, useState } from "react";
import { App, Drawer, Input, Modal, Timeline } from "antd";
import { FiFolder, FiPlus, FiRepeat, FiCalendar, FiChevronRight } from "react-icons/fi";
import { StatusBadge, STATUS_META, formatDate, money } from "./status";
import { awaitingFirstPayment, nextDueDate } from "@/lib/billingDates";
import { PaymentPanel, openBalance } from "./billing";
import Documents from "./documents";
import styles from "../../styles/account/account.module.css";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active", match: (o) => ["pending", "in-progress", "in-review", "on-hold"].includes(o.status) },
  { key: "monthly", label: "Monthly plans", match: (o) => o.engagement === "monthly" },
  { key: "delivered", label: "Delivered", match: (o) => o.status === "delivered" },
  { key: "cancelled", label: "Cancelled", match: (o) => o.status === "cancelled" },
];

const seriesKey = (o) => String(o.seriesId || o._id);
const roundLabel = (o) => (o.engagement === "monthly" ? `Month ${o.cycle || 1}` : (o.cycle || 1) > 1 ? `Round ${o.cycle}` : null);
const shortDate = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** Start date: the payment day once paid, "After payment" while waiting for it. */
const startText = (o) => {
  if (awaitingFirstPayment(o) && !o.startedAt) return typeof o.price === "number" ? "After payment" : "—";
  if (o.engagement === "monthly" && o.period?.start) return formatDate(o.period.start);
  return formatDate(o.startedAt || o.createdAt);
};

const periodText = (o) => (o.period?.start && o.period?.end ? `${shortDate(o.period.start)} – ${formatDate(o.period.end)}` : "");

function Progress({ value }) {
  return (
    <div className={styles.progressWrap}>
      <div className={styles.progressHead}>
        <span>Progress</span>
        <strong>{value}%</strong>
      </div>
      <div className={styles.progressTrack}>
        <div className={styles.progressFill} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function RoundBadge({ order }) {
  const label = roundLabel(order);
  if (!label) return null;
  return (
    <span className={styles.roundBadge}>
      {order.engagement === "monthly" ? <FiCalendar size={11} /> : <FiRepeat size={11} />}
      {order.engagement === "monthly" ? `Monthly · ${label}` : label}
    </span>
  );
}

function deliveryText(order) {
  if (order.status === "delivered") return formatDate(order.deliveredAt);
  if (order.status === "cancelled") return "—";
  return order.estimatedDelivery ? formatDate(order.estimatedDelivery) : "To be confirmed";
}

function paymentText(o) {
  if (o.paymentStatus === "paid") return "Paid";
  if (typeof o.price !== "number") return "Quote pending";
  const due = openBalance(o);
  if (!due) return o.amountInReview ? "Verifying" : "Paid";
  return `${money(due)} due`;
}

export default function Projects({ orders, onNew, openId: controlledId, onOpenChange, onChanged, files = [], fileLimits, filesLoading, onFilesChanged }) {
  const { message } = App.useApp();
  const [filter, setFilter] = useState("all");
  const [localId, setLocalId] = useState(null);
  const [againFor, setAgainFor] = useState(null);
  const [againNote, setAgainNote] = useState("");
  const [sending, setSending] = useState(false);
  const openId = controlledId !== undefined ? controlledId : localId;
  const setOpenId = onOpenChange || setLocalId;

  // All rounds of each project, oldest first
  const seriesMap = useMemo(() => {
    const map = {};
    for (const o of orders) (map[seriesKey(o)] ||= []).push(o);
    Object.values(map).forEach((list) => list.sort((a, b) => (a.cycle || 1) - (b.cycle || 1)));
    return map;
  }, [orders]);

  // One card per project: its latest month / round
  const latest = useMemo(
    () =>
      Object.values(seriesMap)
        .map((list) => list[list.length - 1])
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [seriesMap]
  );

  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter);
    return f?.match ? latest.filter(f.match) : latest;
  }, [latest, filter]);

  const open = orders.find((o) => o._id === openId);
  const rounds = open ? seriesMap[seriesKey(open)] || [open] : [];
  const canOrderAgain = open && !open.nextOrder && ["delivered", "cancelled"].includes(open.status);

  const orderAgain = async () => {
    setSending(true);
    try {
      const res = await fetch(`/api/client/orders/${againFor._id}/again`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: againNote }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not send your request");
      message.success("Request sent! Our team will review it and confirm the details.");
      setAgainFor(null);
      setAgainNote("");
      await onChanged?.();
      setOpenId(json.data._id);
    } catch (err) {
      message.error(err.message);
    } finally {
      setSending(false);
    }
  };

  if (!orders.length) {
    return (
      <div className={`${styles.panel} ${styles.empty}`}>
        <div className={styles.emptyIcon}>
          <FiFolder size={30} />
        </div>
        <h3>No projects yet</h3>
        <p>Pick a service and tell us about your goals. We'll take it from there and keep you updated here.</p>
        <button className={styles.primaryBtn} onClick={onNew}>
          <FiPlus /> Start your first project
        </button>
      </div>
    );
  }

  return (
    <>
      <div className={styles.filterBar}>
        {FILTERS.filter((f) => f.key !== "monthly" || latest.some(f.match)).map((f) => (
          <button
            key={f.key}
            className={`${styles.chip} ${filter === f.key ? styles.chipActive : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={styles.projectGrid}>
        {visible.map((o) => {
          const count = seriesMap[seriesKey(o)]?.length || 1;
          const monthly = o.engagement === "monthly";
          return (
            <button key={o._id} className={styles.projectCard} onClick={() => setOpenId(o._id)}>
              <div className={styles.projectTop}>
                <span className={styles.serviceTag}>{o.service?.name}</span>
                <span className={styles.orderNo}>{o.orderNumber}</span>
              </div>
              <div className={styles.projectTop}>
                <h3 className={styles.projectTitle}>{o.title}</h3>
                <StatusBadge status={o.status} />
              </div>
              {(roundLabel(o) || count > 1) && (
                <div className={styles.roundRow}>
                  <RoundBadge order={o} />
                  {monthly && periodText(o) && <span>{periodText(o)}</span>}
                  {count > 1 && <span>{count - 1} earlier {monthly ? "month" : "round"}{count > 2 ? "s" : ""}</span>}
                </div>
              )}
              <Progress value={o.progress || 0} />
              <div className={styles.metaGrid}>
                <div>
                  <small>{monthly ? "Month started" : "Started"}</small>
                  <span>{startText(o)}</span>
                </div>
                <div>
                  <small>{o.status === "delivered" ? "Delivered" : "Est. delivery"}</small>
                  <span>{deliveryText(o)}</span>
                </div>
                <div>
                  <small>{monthly ? "This month" : "Payment"}</small>
                  <span>{paymentText(o)}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
      {!visible.length && <p className={styles.panelSub}>No projects in this view.</p>}

      <Drawer
        open={!!open}
        onClose={() => setOpenId(null)}
        width={540}
        rootClassName={styles.portalVars}
        zIndex={10050} /* above the fixed site navbar (9999) */
        title={open ? `${open.orderNumber} · ${open.service?.name}` : ""}
        styles={{ body: { paddingTop: 12 } }}
      >
        {open && (
          <>
            <div className={styles.projectTop} style={{ marginBottom: 10 }}>
              <h3 className={styles.projectTitle}>{open.title}</h3>
              <StatusBadge status={open.status} />
            </div>
            {roundLabel(open) && (
              <div className={styles.roundRow} style={{ marginBottom: 16 }}>
                <RoundBadge order={open} />
                {open.engagement === "monthly" && periodText(open) && <span>{periodText(open)}</span>}
              </div>
            )}

            {open.nextOrder && (
              <button className={styles.nextNotice} onClick={() => setOpenId(String(open.nextOrder))}>
                <span>
                  This {open.engagement === "monthly" ? "month" : "round"} is complete. View the{" "}
                  {open.engagement === "monthly" ? "current month" : "newer round"}
                </span>
                <FiChevronRight />
              </button>
            )}

            <div className={styles.detailBlock}>
              <Progress value={open.progress || 0} />
              <div className={styles.metaGrid} style={{ marginTop: 14 }}>
                <div>
                  <small>Started</small>
                  <span>{startText(open)}</span>
                </div>
                <div>
                  <small>{open.status === "delivered" ? "Delivered" : "Est. delivery"}</small>
                  <span>{deliveryText(open)}</span>
                </div>
                <div>
                  <small>{open.engagement === "monthly" ? (nextDueDate(open) && !open.nextOrder ? "Next payment due" : "Billing") : "Your deadline"}</small>
                  <span>
                    {open.engagement === "monthly"
                      ? nextDueDate(open) && !open.nextOrder
                        ? formatDate(nextDueDate(open))
                        : "Monthly"
                      : formatDate(open.preferredDeadline)}
                  </span>
                </div>
              </div>
            </div>

            {canOrderAgain && (
              <div className={styles.detailBlock}>
                <h4>Need this again?</h4>
                <p className={styles.detailText} style={{ marginBottom: 12 }}>
                  Start a new round of this project. Your past deliveries and invoices stay here.
                </p>
                <button className={styles.primaryBtn} onClick={() => setAgainFor(open)}>
                  <FiRepeat /> Order this again
                </button>
              </div>
            )}

            <PaymentPanel order={open} />

            <div className={styles.detailBlock}>
              <h4>Files & documents</h4>
              <Documents
                key={seriesKey(open)}
                project={open}
                orders={orders}
                files={files}
                limits={fileLimits}
                loading={filesLoading}
                onChanged={onFilesChanged}
              />
            </div>

            {rounds.length > 1 && (
              <div className={styles.detailBlock}>
                <h4>{open.engagement === "monthly" ? "All months" : "All rounds"}</h4>
                <div className={styles.roundList}>
                  {[...rounds].reverse().map((r) => (
                    <button
                      key={r._id}
                      className={`${styles.roundItem} ${r._id === open._id ? styles.roundItemActive : ""}`}
                      onClick={() => setOpenId(r._id)}
                    >
                      <div>
                        <strong>{roundLabel(r) || "Round 1"}</strong>
                        <small>{r.engagement === "monthly" && periodText(r) ? periodText(r) : formatDate(r.createdAt)}</small>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <StatusBadge status={r.status} />
                        <small>{paymentText(r)}</small>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(open.details || open.budget) && (
              <div className={styles.detailBlock}>
                <h4>Your brief</h4>
                {open.budget && <p className={styles.detailText}>Budget: {open.budget}{"\n"}</p>}
                {open.details && <p className={styles.detailText}>{open.details}</p>}
              </div>
            )}

            <div className={styles.detailBlock}>
              <h4>Activity</h4>
              <Timeline
                items={[...(open.updates || [])].reverse().map((u) => ({
                  color: STATUS_META[u.status]?.color || "#ffa500",
                  children: (
                    <div>
                      <div style={{ fontSize: 14, color: "rgba(255,255,255,0.88)", whiteSpace: "pre-wrap" }}>{u.message}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", marginTop: 2 }}>
                        {new Date(u.createdAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
                        {u.status ? ` · ${STATUS_META[u.status]?.label}` : ""}
                      </div>
                    </div>
                  ),
                }))}
              />
            </div>
          </>
        )}
      </Drawer>

      <Modal
        open={!!againFor}
        title={againFor ? `Order "${againFor.title}" again` : ""}
        okText="Send request"
        okButtonProps={{ loading: sending }}
        onOk={orderAgain}
        onCancel={() => setAgainFor(null)}
        zIndex={10060}
        rootClassName={styles.portalVars}
        destroyOnHidden
      >
        <p style={{ color: "rgba(255,255,255,0.65)" }}>
          We'll open a new round of this project and confirm the timeline and price with you. Anything different this time?
        </p>
        <Input.TextArea
          rows={4}
          maxLength={2000}
          value={againNote}
          onChange={(e) => setAgainNote(e.target.value)}
          placeholder="e.g. Same as last time, but for our new product line."
        />
      </Modal>
    </>
  );
}
