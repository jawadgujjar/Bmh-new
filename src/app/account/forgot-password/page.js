"use client";

import { useState } from "react";
import Link from "next/link";
import { Form, Input } from "antd";
import { FiMail, FiArrowRight } from "react-icons/fi";
import AuthShell, { Notice } from "@/components/account/authshell";
import Captcha, { RECAPTCHA_SITE_KEY } from "@/components/captcha/captcha";
import { readResponse } from "@/components/account/session";
import styles from "@/styles/account/account.module.css";

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);

  const onFinish = async ({ email }) => {
    setError("");
    if (RECAPTCHA_SITE_KEY && !captchaToken) return setError('Please tick "I\'m not a robot" to continue.');
    setLoading(true);
    try {
      const res = await fetch("/api/client/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, captchaToken }),
      });
      const result = await readResponse(res);
      if (!result.ok) {
        setError(result.error);
        setCaptchaReset((n) => n + 1);
        return;
      }
      setDone(result.data.message);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Submit a request and our team will verify it. Once approved, a secure reset link is emailed to you."
    >
      {done ? (
        <>
          <Notice type="success">{done}</Notice>
          <Link href="/account/login" className={`${styles.primaryBtn} ${styles.block}`}>
            Back to login
          </Link>
        </>
      ) : (
        <>
          <Notice>{error}</Notice>
          <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
            <Form.Item
              name="email"
              label="Your account email"
              rules={[{ required: true, type: "email", message: "Please enter a valid email" }]}
            >
              <Input prefix={<FiMail />} placeholder="you@company.com" autoComplete="email" />
            </Form.Item>
            <Captcha onToken={setCaptchaToken} resetSignal={captchaReset} />
            <button type="submit" className={`${styles.primaryBtn} ${styles.block}`} disabled={loading}>
              {loading ? "Sending request…" : "Request password reset"} {!loading && <FiArrowRight />}
            </button>
          </Form>
        </>
      )}
      <p className={styles.authFooter}>
        Remembered it? <Link href="/account/login">Log in</Link>
      </p>
    </AuthShell>
  );
}
