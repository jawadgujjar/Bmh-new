"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { notification } from "antd";

const POLL_MS = 30_000;

const LABELS = {
  clients: "client update",
  "client-orders": "client order",
  getaquote: "Get a Quote request",
  calltoactionquote: "Call-to-Action quote",
  contactus: "Contact Us message",
  newsletter: "newsletter subscriber",
  payments: "payment",
  meetings: "meeting booking",
};

/**
 * Unseen counts per sidebar section (admin only). Polls the server, pops a
 * toast when something new arrives and shows the total in the tab title.
 */
export default function useAdminNotifications(enabled) {
  const [counts, setCounts] = useState({});
  const [toast, contextHolder] = notification.useNotification();
  const prev = useRef(null);
  const baseTitle = useRef("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const { data } = await res.json();
      if (!data) return;

      // Pop a toast for anything that grew since the last poll
      if (prev.current) {
        Object.entries(data).forEach(([key, n]) => {
          const diff = n - (prev.current[key] || 0);
          if (diff > 0) {
            toast.info({
              message: `${diff} new ${LABELS[key] || key}${diff > 1 ? "s" : ""}`,
              description: "Open the section in the sidebar to view it.",
              placement: "topRight",
              duration: 10,
            });
          }
        });
      }
      prev.current = data;
      setCounts(data);
    } catch {
      // network hiccup — try again next poll
    }
  }, [toast]);

  // Poll only while the admin tab is visible; check right away when it comes back
  useEffect(() => {
    if (!enabled) return;
    let id = null;
    const start = () => {
      if (id) return;
      load();
      id = setInterval(load, POLL_MS);
    };
    const stop = () => {
      clearInterval(id);
      id = null;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, load]);

  // "(3) Admin Panel" in the browser tab while something is unseen
  useEffect(() => {
    if (!enabled) return;
    if (!baseTitle.current) baseTitle.current = document.title.replace(/^\(\d+\)\s*/, "");
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    document.title = total ? `(${total}) ${baseTitle.current}` : baseTitle.current;
  }, [counts, enabled]);

  const markSeen = useCallback(
    (section) => {
      if (!enabled || !counts[section]) return;
      setCounts((c) => ({ ...c, [section]: 0 }));
      if (prev.current) prev.current = { ...prev.current, [section]: 0 };
      fetch("/api/admin/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section }),
      }).catch(() => {});
    },
    [enabled, counts]
  );

  // contextHolder must be rendered for the pop-ups to appear
  return { counts, markSeen, contextHolder };
}
