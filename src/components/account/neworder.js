"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Form, Input, Select, DatePicker, App, Row, Col } from "antd";
import dayjs from "dayjs";
import { FiSend } from "react-icons/fi";
import { readResponse } from "./session";
import styles from "../../styles/account/account.module.css";

const CATEGORY_LABELS = {
  "digital-marketing": "Digital Marketing",
  "web-development": "Web Development",
  "app-development": "App Development",
};

const BUDGETS = ["Under $1,000", "$1,000 – $5,000", "$5,000 – $10,000", "$10,000 – $25,000", "$25,000+", "Not sure yet"];

const STEPS = [
  { title: "Submit your request", text: "Choose a service and share your goals, it takes two minutes." },
  { title: "We confirm scope & quote", text: "Our specialists review your brief and set a delivery date." },
  { title: "Secure payment", text: "Pay safely right here in your portal.", soon: true },
  { title: "Track to delivery", text: "Follow live progress and updates until we deliver." },
];

export default function NewOrder({ onCreated }) {
  const [form] = Form.useForm();
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);

  const { data: services = [], isLoading } = useQuery({
    queryKey: ["clientServices"],
    queryFn: async () => {
      const res = await fetch("/api/client/services");
      const json = await res.json();
      return json.data || [];
    },
  });

  const options = useMemo(() => {
    const groups = {};
    services.forEach((s) => {
      (groups[s.category] ||= []).push({ value: s.id, label: s.name });
    });
    return Object.entries(groups).map(([cat, opts]) => ({ label: CATEGORY_LABELS[cat] || cat, options: opts }));
  }, [services]);

  const onFinish = async (values) => {
    setSaving(true);
    try {
      const res = await fetch("/api/client/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          preferredDeadline: values.preferredDeadline ? values.preferredDeadline.toISOString() : null,
        }),
      });
      const result = await readResponse(res);
      if (!result.ok) return message.error(result.error);
      message.success(`Request received! Your order number is ${result.data.data.orderNumber}.`);
      form.resetFields();
      onCreated?.(result.data.data);
    } catch {
      message.error("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.orderLayout}>
      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>Start a new project</h2>
        <p className={styles.panelSub}>Tell us what you need. The more detail you share, the faster we can begin.</p>
        <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
          <Form.Item name="serviceId" label="Service" rules={[{ required: true, message: "Please select a service" }]}>
            <Select
              showSearch
              loading={isLoading}
              placeholder="Choose a service"
              options={options}
              optionFilterProp="label"
              notFoundContent={isLoading ? "Loading services…" : "No services found"}
            />
          </Form.Item>
          <Form.Item
            name="title"
            label="Project title"
            rules={[{ required: true, whitespace: true, message: "Please name your project" }]}
          >
            <Input placeholder="e.g. Redesign of our company website" maxLength={160} />
          </Form.Item>
          <Form.Item name="details" label="Project details">
            <Input.TextArea
              rows={6}
              maxLength={5000}
              showCount
              placeholder="Goals, target audience, features, references or anything else we should know…"
            />
          </Form.Item>
          <Row gutter={14}>
            <Col xs={24} sm={12}>
              <Form.Item name="budget" label="Estimated budget">
                <Select placeholder="Select a range" options={BUDGETS.map((b) => ({ value: b, label: b }))} allowClear />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="preferredDeadline" label="Preferred deadline">
                <DatePicker
                  style={{ width: "100%" }}
                  format="MMM D, YYYY"
                  disabledDate={(d) => d && d < dayjs().endOf("day")}
                  placeholder="Optional"
                />
              </Form.Item>
            </Col>
          </Row>
          <button type="submit" className={styles.primaryBtn} disabled={saving}>
            {saving ? "Submitting…" : "Submit request"} {!saving && <FiSend />}
          </button>
        </Form>
      </div>

      <div className={styles.panel}>
        <h2 className={styles.panelTitle}>How it works</h2>
        <p className={styles.panelSub}>From idea to delivery in four simple steps.</p>
        <ol className={styles.steps}>
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className={styles.stepNum}>{i + 1}</span>
              <div>
                <strong>
                  {s.title}
                  {s.soon && <span className={styles.soonTag}>Coming soon</span>}
                </strong>
                <span>{s.text}</span>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
