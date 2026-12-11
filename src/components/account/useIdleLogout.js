"use client";

import { useEffect, useRef } from "react";
import { IDLE_MS } from "@/lib/clientSessionPolicy";

const KEY = "bmhPortalActivity"; // shared by all open portal tabs
const PING_MS = 5 * 60 * 1000; // renew the server session at most every 5 min
const EVENTS = ["mousemove", "mousedown", "keydown", "scroll", "touchstart", "wheel"];

/**
 * Logs the client out after IDLE_MINUTES without activity in any portal tab,
 * and keeps the server session alive while they are active.
 */
export default function useIdleLogout(enabled, onExpire) {
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;

  useEffect(() => {
    if (!enabled) return;
    let lastWrite = 0;
    let lastPing = Date.now();
    let done = false;

    const lastActivity = () => {
      const shared = Number(localStorage.getItem(KEY)) || 0;
      return Math.max(shared, lastWrite);
    };
    const expire = () => {
      if (done) return;
      done = true;
      expireRef.current?.();
    };
    const ping = () => {
      lastPing = Date.now();
      fetch("/api/client/auth/me", { cache: "no-store" })
        .then((r) => {
          if (r.status === 401 || r.status === 403) expire();
        })
        .catch(() => {});
    };
    const onActivity = () => {
      const now = Date.now();
      if (now - lastWrite < 10_000) return; // cheap throttle
      if (now - lastActivity() > IDLE_MS) return expire(); // came back too late
      lastWrite = now;
      localStorage.setItem(KEY, String(now));
      if (now - lastPing > PING_MS) ping();
    };
    const check = () => {
      if (Date.now() - lastActivity() > IDLE_MS) expire();
    };
    const onVisible = () => document.visibilityState === "visible" && check();

    lastWrite = Date.now();
    localStorage.setItem(KEY, String(lastWrite));
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(check, 30_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [enabled]);
}
