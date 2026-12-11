"use client";

import { FiActivity, FiCalendar, FiShield, FiLock } from "react-icons/fi";
import styles from "../../styles/account/account.module.css";
import PortalTheme from "./theme";

const FEATURES = [
  { icon: <FiActivity size={18} />, title: "Live project progress", text: "See exactly where every project stands, step by step." },
  { icon: <FiCalendar size={18} />, title: "Clear delivery dates", text: "Know when your work will be delivered, always." },
  { icon: <FiShield size={18} />, title: "Private & secure", text: "Your account and project details stay protected." },
];

/** Two-column layout shared by login, signup, forgot and reset pages. */
export default function AuthShell({ title, subtitle, children }) {
  return (
    <PortalTheme>
      <section className={styles.page}>
        <div className={styles.authGrid}>
          <div className={styles.authIntro}>
            <span className={styles.eyebrow}>Client Portal</span>
            <h1>
              Your projects, <span className={styles.gradientText}>one premium workspace.</span>
            </h1>
            <p>
              Choose a service, share your vision and follow your project from first brief to final
              delivery, all in one place with Brand Marketing Hub.
            </p>
            <ul className={styles.featureList}>
              {FEATURES.map((f) => (
                <li key={f.title}>
                  <span className={styles.featureIcon}>{f.icon}</span>
                  <div>
                    <strong>{f.title}</strong>
                    <span>{f.text}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className={styles.authCard}>
            <h2>{title}</h2>
            <p className={styles.authSub}>{subtitle}</p>
            {children}
            <div className={styles.trustLine}>
              <FiLock size={12} /> Secured with encrypted sessions
            </div>
          </div>
        </div>
      </section>
    </PortalTheme>
  );
}

export function Notice({ type = "error", children }) {
  if (!children) return null;
  return (
    <div className={`${styles.notice} ${type === "success" ? styles.noticeSuccess : type === "info" ? styles.noticeInfo : styles.noticeError}`} role="alert">
      {children}
    </div>
  );
}
