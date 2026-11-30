"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Form, Input } from "antd";
import { FiLock, FiArrowRight } from "react-icons/fi";
import AuthShell, { Notice } from "@/components/account/authshell";
import { readResponse, passwordRules } from "@/components/account/session";
import styles from "@/styles/account/account.module.css";

function ResetForm() {
  const token = useSearchParams().get("token") || "";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(token ? "" : "This reset link is invalid or incomplete.");
  const [done, setDone] = useState("");

  const onFinish = async ({ password }) => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/client/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = await readResponse(res);
      if (!result.ok) return setError(result.error);
      setDone(result.data.message);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <>
        <Notice type="success">{done}</Notice>
        <Link href="/account/login" className={`${styles.primaryBtn} ${styles.block}`}>
          Log in now <FiArrowRight />
        </Link>
      </>
    );
  }

  return (
    <>
      <Notice>{error}</Notice>
      {token ? (
        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item name="password" label="New password" rules={passwordRules} hasFeedback>
            <Input.Password prefix={<FiLock />} placeholder="Min. 8 characters, letters & numbers" autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="Confirm new password"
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
            <Input.Password prefix={<FiLock />} placeholder="Repeat your new password" autoComplete="new-password" />
          </Form.Item>
          <button type="submit" className={`${styles.primaryBtn} ${styles.block}`} disabled={loading}>
            {loading ? "Saving…" : "Set new password"}
          </button>
        </Form>
      ) : (
        <Link href="/account/forgot-password" className={`${styles.primaryBtn} ${styles.block}`}>
          Request a new link
        </Link>
      )}
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Choose a new password" subtitle="Your reset was approved. Set a strong new password below.">
      <Suspense fallback={null}>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
