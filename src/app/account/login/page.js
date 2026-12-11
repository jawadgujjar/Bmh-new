"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Form, Input } from "antd";
import { FiMail, FiLock, FiArrowRight } from "react-icons/fi";
import AuthShell, { Notice } from "@/components/account/authshell";
import Captcha, { RECAPTCHA_SITE_KEY } from "@/components/captcha/captcha";
import { useClientSession, useSessionActions, readResponse } from "@/components/account/session";
import styles from "@/styles/account/account.module.css";

export default function ClientLoginPage() {
  const router = useRouter();
  const { data: client } = useClientSession();
  const { setClient } = useSessionActions();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);

  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (client) router.replace("/account");
  }, [client, router]);

  // Sent here after the session ended (idle / 12-hour limit)
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("expired")) setExpired(true);
  }, []);

  const onFinish = async (values) => {
    setError("");
    if (RECAPTCHA_SITE_KEY && !captchaToken) return setError('Please tick "I\'m not a robot" to continue.');
    setLoading(true);
    try {
      const res = await fetch("/api/client/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, captchaToken }),
      });
      const result = await readResponse(res);
      if (!result.ok) {
        setError(result.error);
        setCaptchaReset((n) => n + 1);
        return;
      }
      setClient(result.data.client);
      router.replace("/account");
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Log in to manage your services and track your projects.">
      {expired && !error && <Notice type="info">For your security you were logged out after a period of inactivity. Please log in again.</Notice>}
      <Notice>{error}</Notice>
      <Form layout="vertical" onFinish={onFinish} requiredMark={false} autoComplete="on">
        <Form.Item
          name="email"
          label="Email address"
          rules={[{ required: true, type: "email", message: "Please enter a valid email" }]}
        >
          <Input prefix={<FiMail />} placeholder="you@company.com" autoComplete="email" />
        </Form.Item>
        <Form.Item name="password" label="Password" rules={[{ required: true, message: "Please enter your password" }]}>
          <Input.Password prefix={<FiLock />} placeholder="Your password" autoComplete="current-password" />
        </Form.Item>
        <div className={styles.formRow}>
          <Link href="/account/forgot-password" className={styles.linkGold}>
            Forgot password?
          </Link>
        </div>
        <Captcha onToken={setCaptchaToken} resetSignal={captchaReset} />
        <button type="submit" className={`${styles.primaryBtn} ${styles.block}`} disabled={loading}>
          {loading ? "Signing in…" : "Log in"} {!loading && <FiArrowRight />}
        </button>
      </Form>
      <p className={styles.authFooter}>
        New to Brand Marketing Hub? <Link href="/account/signup">Create an account</Link>
      </p>
    </AuthShell>
  );
}
