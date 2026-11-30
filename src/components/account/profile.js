"use client";

import { useState } from "react";
import { Form, Input, App } from "antd";
import { FiLock, FiSave } from "react-icons/fi";
import { initials, readResponse, passwordRules, useSessionActions } from "./session";
import styles from "../../styles/account/account.module.css";

export default function Profile({ client }) {
  const { message } = App.useApp();
  const { setClient } = useSessionActions();
  const [pwForm] = Form.useForm();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  const saveProfile = async (values) => {
    setSavingProfile(true);
    try {
      const res = await fetch("/api/client/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await readResponse(res);
      if (!result.ok) return message.error(result.error);
      setClient(result.data.client);
      message.success("Profile updated.");
    } catch {
      message.error("Network error. Please try again.");
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async ({ currentPassword, newPassword }) => {
    setSavingPw(true);
    try {
      const res = await fetch("/api/client/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const result = await readResponse(res);
      if (!result.ok) return message.error(result.error);
      pwForm.resetFields();
      message.success("Password updated. Other devices have been signed out.");
    } catch {
      message.error("Network error. Please try again.");
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className={styles.profileGrid}>
      <div className={styles.panel}>
        <div className={styles.avatarRow}>
          <div className={styles.bigAvatar}>{initials(client.name)}</div>
          <div>
            <strong>{client.name}</strong>
            <span>
              {client.email} · Member since {new Date(client.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </span>
          </div>
        </div>
        <Form
          layout="vertical"
          requiredMark={false}
          onFinish={saveProfile}
          initialValues={{ name: client.name, phone: client.phone, company: client.company }}
        >
          <Form.Item name="name" label="Full name" rules={[{ required: true, whitespace: true, message: "Please enter your name" }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item label="Email address" extra="Contact support to change your login email.">
            <Input value={client.email} disabled />
          </Form.Item>
          <Form.Item name="phone" label="Phone">
            <Input maxLength={40} />
          </Form.Item>
          <Form.Item name="company" label="Company">
            <Input maxLength={160} />
          </Form.Item>
          <button type="submit" className={styles.primaryBtn} disabled={savingProfile}>
            <FiSave /> {savingProfile ? "Saving…" : "Save changes"}
          </button>
        </Form>
      </div>

      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Security</h2>
        <p className={styles.panelSub}>Changing your password signs you out on every other device.</p>
        <Form form={pwForm} layout="vertical" requiredMark={false} onFinish={changePassword}>
          <Form.Item name="currentPassword" label="Current password" rules={[{ required: true, message: "Enter your current password" }]}>
            <Input.Password prefix={<FiLock />} autoComplete="current-password" />
          </Form.Item>
          <Form.Item name="newPassword" label="New password" rules={passwordRules} hasFeedback>
            <Input.Password prefix={<FiLock />} autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="Confirm new password"
            dependencies={["newPassword"]}
            hasFeedback
            rules={[
              { required: true, message: "Please confirm your password" },
              ({ getFieldValue }) => ({
                validator: (_, value) =>
                  !value || getFieldValue("newPassword") === value
                    ? Promise.resolve()
                    : Promise.reject(new Error("Passwords do not match")),
              }),
            ]}
          >
            <Input.Password prefix={<FiLock />} autoComplete="new-password" />
          </Form.Item>
          <button type="submit" className={styles.primaryBtn} disabled={savingPw}>
            {savingPw ? "Updating…" : "Update password"}
          </button>
        </Form>
      </div>
    </div>
  );
}
