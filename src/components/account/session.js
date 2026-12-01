"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";

export const SESSION_KEY = ["clientSession"];

async function fetchSession() {
  const res = await fetch("/api/client/auth/me", { cache: "no-store", credentials: "same-origin" });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data.client || null;
}

/** Logged-in client (or null). Shared by the navbar and the portal pages. */
export function useClientSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
    refetchOnMount: true,
    retry: false,
  });
}

export function useSessionActions() {
  const queryClient = useQueryClient();
  return {
    setClient: (client) => queryClient.setQueryData(SESSION_KEY, client),
    logout: async () => {
      await fetch("/api/client/auth/logout", { method: "POST" }).catch(() => {});
      queryClient.setQueryData(SESSION_KEY, null);
    },
  };
}

export const initials = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "U";

/** Turns a fetch Response into { ok, data, error } with friendly messages. */
export async function readResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (res.ok) return { ok: true, data };
  let error = data.error || data.message || "Something went wrong. Please try again.";
  if (res.status === 429) error = "Too many attempts. Please wait a few minutes and try again.";
  return { ok: false, data, error, status: res.status };
}

/** antd Form rules mirroring the server password policy. */
export const passwordRules = [
  { required: true, message: "Please choose a password" },
  { min: 8, message: "At least 8 characters" },
  { pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, message: "Use letters and numbers" },
];

