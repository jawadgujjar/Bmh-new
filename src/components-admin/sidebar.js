"use client";
import { useEffect, useState } from "react";
import styles from "../styles/admin/sidebar/sidebar.module.css";
import useAdminNotifications from "./useNotifications";

export default function AdminSidebar({ active, setActive, role }) {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  // Red badges for new leads / clients (admin-only APIs)
  const { counts, markSeen, contextHolder } = useAdminNotifications(isLoggedIn && role === "admin");

  useEffect(() => {
    const userData = localStorage.getItem("userData");
    const loginTimestamp = localStorage.getItem("loginTimestamp");
    const sessionActive = sessionStorage.getItem("isSessionActive");

    // 1. Agar session active nahi hai (Tab close karke dobara khola) 
    // Ya phir 24 ghante guzar chuke hain
    if (!userData || !sessionActive) {
      handleLogout();
      return;
    }

    if (loginTimestamp) {
      const currentTime = new Date().getTime();
      const oneDayInMs = 24 * 60 * 60 * 1000; // 24 Hours logic

      if (currentTime - parseInt(loginTimestamp) > oneDayInMs) {
        handleLogout();
      } else {
        setIsLoggedIn(true);
      }
    }
  }, []);

  const handleLogout = () => {
    // Sab kuch clear karein
    localStorage.removeItem("userData");
    localStorage.removeItem("username");
    localStorage.removeItem("role");
    localStorage.removeItem("loginTimestamp");
    sessionStorage.removeItem("isSessionActive");

    setIsLoggedIn(false);

    // Server-side auth cookie bhi clear karein, phir login par bhej dein
    fetch("/api/admin/logout", { method: "POST" }).finally(() => {
      window.location.href = "/auth/login";
    });
  };

  if (!isLoggedIn) return null;

  const links = [
    { id: "dashboard", label: "Dashboard" },
    { id: "sub-category", label: "Sub-Category" },
    { id: "pages", label: "Pages" },
    { id: "portfolio", label: "Portfolio" },
    { id: "getaquote", label: "Get a Quote" },
    { id: "selectedpages", label: "Select Category Pages" },
    { id: "calltoactionquote", label: "Call-to-Action Quote" },
    { id: "blogs", label: "Blogs" },
    { id: "ctas", label: "Call-To-Actions" },
    { id: "newsletter", label: "Newsletter" },
    { id: "contactus", label: "Contact Us" },
    { id: "meetings", label: "Meetings" },
    { id: "meeting-settings", label: "Meeting Settings" },
    { id: "clients", label: "Clients" },
    { id: "client-orders", label: "Client Orders" },
    { id: "payments", label: "Payments" }
  ];

  // Leads + meeting settings are admin-only (the APIs reject other roles too)
  const adminOnly = ["getaquote", "calltoactionquote", "newsletter", "contactus", "meetings", "meeting-settings", "clients", "client-orders", "payments"];
  const visibleLinks = role === "admin" ? links : links.filter((l) => !adminOnly.includes(l.id));

  return (
    <aside className={styles.sidebar}>
      {contextHolder}
      <h2 className={styles.sidebarTitle}>Admin Panel</h2>
      <ul className={styles.navList}>
        {visibleLinks.map((link) => (
          <li
            key={link.id}
            className={`${styles.navItem} ${active === link.id ? styles.active : ""}`}
            onClick={() => {
              setActive(link.id);
              markSeen(link.id);
            }}
          >
            <span className={styles.navLabel}>
              {link.label}
              {counts[link.id] > 0 && (
                <span className={styles.badge}>{counts[link.id] > 99 ? "99+" : counts[link.id]}</span>
              )}
            </span>
          </li>
        ))}
        <li>
          <button onClick={handleLogout} className={styles.logoutBtn}>
            Logout
          </button>
        </li>
      </ul>
    </aside>
  );
}