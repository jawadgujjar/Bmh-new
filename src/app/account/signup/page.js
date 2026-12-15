"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Form, Input, Row, Col } from "antd";
import { FiMail, FiLock, FiUser, FiPhone, FiBriefcase, FiArrowRight } from "react-icons/fi";
import AuthShell, { Notice } from "@/components/account/authshell";
import Captcha, { RECAPTCHA_SITE_KEY } from "@/components/captcha/captcha";
import { useClientSession, useSessionActions, readResponse, passwordRules } from "@/components/account/session";
import styles from "@/styles/account/account.module.css";

/* Full page load, not router.replace: while logged out the browser cached
   "/account → /account/login" (middleware redirect / navbar prefetch), and a
   client-side navigation would reuse it and leave the user on this page. */
const goToDashboard = () => window.location.replace("/account");

export default function ClientSignupPage() {
  const { data: client } = useClientSession();
  const { setClient } = useSessionActions();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaReset, setCaptchaReset] = useState(0);

  useEffect(() => {
    if (client) goToDashboard();
  }, [client]);

  const onFinish = async ({ confirm, ...values }) => {
    setError("");
    if (RECAPTCHA_SITE_KEY && !captchaToken) return setError('Please tick "I\'m not a robot" to continue.');
    setLoading(true);
    try {
      const res = await fetch("/api/client/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, captchaToken }),
      });
      const result = await readResponse(res);
      if (!result.ok) {
        // 409 = this email already has an account
        setError(
          result.status === 409 ? (
            <span>
              An account with <strong>{values.email}</strong> already exists.{" "}
              <Link href="/account/login" className={styles.linkGold}>Log in</Link> or{" "}
              <Link href="/account/forgot-password" className={styles.linkGold}>reset your password</Link>.
            </span>
          ) : (
            result.error
          )
        );
        setCaptchaReset((n) => n + 1);
        return;
      }
      setClient(result.data.client);
      goToDashboard();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="Join in a minute and start your first project today.">
      <Notice>{error}</Notice>
      <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
        <Form.Item name="name" label="Full name" rules={[{ required: true, whitespace: true, message: "Please enter your name" }]}>
          <Input prefix={<FiUser />} placeholder="John Carter" autoComplete="name" maxLength={120} />
        </Form.Item>
        <Form.Item name="email" label="Email address" rules={[{ required: true, type: "email", message: "Please enter a valid email" }]}>
          <Input prefix={<FiMail />} placeholder="you@company.com" autoComplete="email" />
        </Form.Item>
        <Row gutter={14}>
          <Col xs={24} sm={12}>
            <Form.Item name="phone" label="Phone (optional)">
              <Input prefix={<FiPhone />} placeholder="+1 555 000 0000" autoComplete="tel" maxLength={40} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="company" label="Company (optional)">
              <Input prefix={<FiBriefcase />} placeholder="Your business" autoComplete="organization" maxLength={160} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name="password" label="Password" rules={passwordRules} hasFeedback>
          <Input.Password prefix={<FiLock />} placeholder="Min. 8 characters, letters & numbers" autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirm"
          label="Confirm password"
          dependencies={["password"]}
          hasFeedback
          rules={[
            { required: true, message: "Please confirm your password" },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || getFieldValue("password") === value
                  ? Promise.resolve()
                  : Promise.reject(new Error("Passwords do not match")),
            }),
          ]}
        >
          <Input.Password prefix={<FiLock />} placeholder="Repeat your password" autoComplete="new-password" />
        </Form.Item>
        <Captcha onToken={setCaptchaToken} resetSignal={captchaReset} />
        <button type="submit" className={`${styles.primaryBtn} ${styles.block}`} disabled={loading}>
          {loading ? "Creating account…" : "Create account"} {!loading && <FiArrowRight />}
        </button>
      </Form>
      <p className={styles.authFooter}>
        Already have an account? <Link href="/account/login">Log in</Link>
      </p>
    </AuthShell>
  );
}
