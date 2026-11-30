"use client";

import { useMemo, useState } from "react";
import { Drawer, Timeline } from "antd";
import { FiFolder, FiPlus } from "react-icons/fi";
import { StatusBadge, STATUS_META, formatDate } from "./status";
import styles from "../../styles/account/account.module.css";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active", match: (o) => ["pending", "in-progress", "in-review"].includes(o.status) },
  { key: "delivered", label: "Delivered", match: (o) => o.status === "delivered" },
  { key: "cancelled", label: "Cancelled", match: (o) => o.status === "cancelled" },
];

const money = (n) =>
  typeof n === "number" ? n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : null;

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

function deliveryText(order) {
  if (order.status === "delivered") return formatDate(order.deliveredAt);
  if (order.status === "cancelled") return "—";
  return order.estimatedDelivery ? formatDate(order.estimatedDelivery) : "To be confirmed";
}

export default function Projects({ orders, onNew }) {
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null);

  const visible = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter);
    return f?.match ? orders.filter(f.match) : orders;
  }, [orders, filter]);

  const open = orders.find((o) => o._id === openId);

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
        {FILTERS.map((f) => (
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
        {visible.map((o) => (
          <button key={o._id} className={styles.projectCard} onClick={() => setOpenId(o._id)}>
            <div className={styles.projectTop}>
              <span className={styles.serviceTag}>{o.service?.name}</span>
              <span className={styles.orderNo}>{o.orderNumber}</span>
            </div>
            <div className={styles.projectTop}>
              <h3 className={styles.projectTitle}>{o.title}</h3>
              <StatusBadge status={o.status} />
            </div>
            <Progress value={o.progress || 0} />
            <div className={styles.metaGrid}>
              <div>
                <small>Started</small>
                <span>{formatDate(o.createdAt)}</span>
              </div>
              <div>
                <small>{o.status === "delivered" ? "Delivered" : "Est. delivery"}</small>
                <span>{deliveryText(o)}</span>
              </div>
              <div>
                <small>Payment</small>
                <span>{o.paymentStatus === "paid" ? "Paid" : money(o.price) ? `${money(o.price)} due` : "Quote pending"}</span>
              </div>
            </div>
          </button>
        ))}
      </div>
      {!visible.length && <p className={styles.panelSub}>No projects in this view.</p>}

      <Drawer
        open={!!open}
        onClose={() => setOpenId(null)}
        width={520}
        rootClassName={styles.portalVars}
        zIndex={10050} /* above the fixed site navbar (9999) */
        title={open ? `${open.orderNumber} · ${open.service?.name}` : ""}
        styles={{ body: { paddingTop: 12 } }}
      >
        {open && (
          <>
            <div className={styles.projectTop} style={{ marginBottom: 18 }}>
              <h3 className={styles.projectTitle}>{open.title}</h3>
              <StatusBadge status={open.status} />
            </div>

            <div className={styles.detailBlock}>
              <Progress value={open.progress || 0} />
              <div className={styles.metaGrid} style={{ marginTop: 14 }}>
                <div>
                  <small>Started</small>
                  <span>{formatDate(open.createdAt)}</span>
                </div>
                <div>
                  <small>{open.status === "delivered" ? "Delivered" : "Est. delivery"}</small>
                  <span>{deliveryText(open)}</span>
                </div>
                <div>
                  <small>Your deadline</small>
                  <span>{formatDate(open.preferredDeadline)}</span>
                </div>
              </div>
            </div>

            <div className={styles.detailBlock}>
              <h4>Payment</h4>
              <p className={styles.detailText}>
                {money(open.price) ? `Agreed price: ${money(open.price)}` : "Our team will confirm a quote after reviewing your request."}
                {"\n"}Status: {open.paymentStatus === "paid" ? "Paid" : "Unpaid"}
                <span className={styles.soonTag}>Online payment coming soon</span>
              </p>
            </div>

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
    </>
  );
}
