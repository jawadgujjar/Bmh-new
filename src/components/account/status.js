import styles from "../../styles/account/account.module.css";

export const STATUS_META = {
  pending: { label: "Pending review", color: "#f5b74f" },
  "in-progress": { label: "In progress", color: "#4ea8ff" },
  "in-review": { label: "In review", color: "#b18cff" },
  delivered: { label: "Delivered", color: "#3ddc97" },
  cancelled: { label: "Cancelled", color: "#ff6b6b" },
};

export function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.pending;
  return (
    <span className={styles.badge} style={{ "--c": meta.color }}>
      <span className={styles.badgeDot} />
      {meta.label}
    </span>
  );
}

export const formatDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
