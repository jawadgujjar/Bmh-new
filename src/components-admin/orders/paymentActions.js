"use client";

import { useState } from "react";
import { App, Button, DatePicker, Form, Input, InputNumber, Modal, Select, Space, Tooltip } from "antd";
import { CheckOutlined, CloseOutlined, FilePdfOutlined, LinkOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { downloadFile, money } from "./meta";

/** Approve / reject / invoice buttons for one payment row. */
export function PaymentActions({ payment, onDone, size = "small" }) {
  const { message, modal } = App.useApp();
  const [busy, setBusy] = useState(false);

  const act = (action) => {
    let note = "";
    const isApprove = action === "approve";
    modal.confirm({
      title: isApprove ? `Approve ${money(payment.amount)}?` : `Reject ${money(payment.amount)}?`,
      icon: null,
      width: 460,
      content: (
        <div>
          <p style={{ color: "#666", marginBottom: 12 }}>
            {isApprove
              ? "Confirm you've checked this payment in Stripe. It will be marked Paid, an invoice number is issued and the client is emailed."
              : payment.method === "stripe"
                ? "The payment is refunded to the client's card through Stripe and the client is emailed."
                : "The payment is marked rejected and the client is emailed."}
          </p>
          <Input.TextArea
            rows={3}
            maxLength={1000}
            placeholder={isApprove ? "Note (optional, internal)" : "Reason (shown to the client)"}
            onChange={(e) => (note = e.target.value)}
          />
        </div>
      ),
      okText: isApprove ? "Approve payment" : payment.method === "stripe" ? "Reject & refund" : "Reject",
      okButtonProps: { danger: !isApprove },
      onOk: async () => {
        setBusy(true);
        try {
          const res = await fetch(`/api/admin/payments/${payment._id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action, note }),
          });
          const json = await res.json();
          if (!json.success) throw new Error(json.error || "Action failed");
          message.success(json.message);
          onDone?.();
        } catch (err) {
          message.error(err.message);
          throw err; // keep the dialog open
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const invoice = async () => {
    setBusy(true);
    try {
      await downloadFile(`/api/admin/payments/${payment._id}/invoice`, `${payment.invoiceNumber}.pdf`);
    } catch (err) {
      message.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Space size={6} wrap>
      {payment.status === "review" && (
        <>
          <Button size={size} type="primary" icon={<CheckOutlined />} loading={busy} onClick={() => act("approve")}>
            Approve
          </Button>
          <Button size={size} danger icon={<CloseOutlined />} disabled={busy} onClick={() => act("reject")}>
            Reject
          </Button>
        </>
      )}
      {payment.status === "paid" && payment.invoiceNumber && (
        <Button size={size} icon={<FilePdfOutlined />} loading={busy} onClick={invoice}>
          {payment.invoiceNumber}
        </Button>
      )}
      {payment.receiptUrl && (
        <Tooltip title="Stripe receipt">
          <Button size={size} type="text" icon={<LinkOutlined />} href={payment.receiptUrl} target="_blank" rel="noopener noreferrer" />
        </Tooltip>
      )}
    </Space>
  );
}

/**
 * Record a payment received outside Stripe (bank transfer, cash…).
 * Pass `order` to lock it to one project, or `orders` to choose from a list.
 */
export function RecordPaymentModal({ open, onClose, onDone, order, orders = [] }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const orderId = Form.useWatch("orderId", form);
  const selected = order || orders.find((o) => o._id === orderId);
  const open$ = typeof selected?.price === "number" ? Math.max(0, Math.round((selected.price - (selected.amountPaid || 0)) * 100) / 100) : null;

  const submit = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          orderId: order?._id || values.orderId,
          paidAt: values.paidAt ? values.paidAt.toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not record the payment");
      message.success(json.message);
      form.resetFields();
      onDone?.();
      onClose();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Record a manual payment"
      okText="Record payment & issue invoice"
      onOk={submit}
      okButtonProps={{ loading: saving }}
      onCancel={onClose}
      destroyOnHidden
    >
      <p style={{ color: "#777", marginTop: 0 }}>
        For money received outside Stripe. It's marked <strong>Paid</strong> straight away and the client gets an invoice.
      </p>
      <Form form={form} layout="vertical" initialValues={{ method: "bank-transfer", paidAt: dayjs() }} preserve={false}>
        {!order && (
          <Form.Item name="orderId" label="Project" rules={[{ required: true, message: "Select a project" }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select a project"
              options={orders.map((o) => ({
                value: o._id,
                label: `${o.orderNumber} · ${o.title}${o.client?.name ? ` (${o.client.name})` : ""}`,
              }))}
            />
          </Form.Item>
        )}
        <Space size="middle" style={{ display: "flex" }} wrap>
          <Form.Item
            name="amount"
            label={`Amount (USD)${open$ !== null ? ` · ${money(open$)} open` : ""}`}
            rules={[{ required: true, message: "Enter the amount" }]}
          >
            <InputNumber min={0.01} max={open$ ?? undefined} precision={2} prefix="$" style={{ width: 200 }} />
          </Form.Item>
          <Form.Item name="method" label="Method">
            <Select
              style={{ width: 170 }}
              options={[
                { value: "bank-transfer", label: "Bank transfer" },
                { value: "cash", label: "Cash" },
                { value: "other", label: "Other" },
              ]}
            />
          </Form.Item>
          <Form.Item name="paidAt" label="Received on">
            <DatePicker format="MMM D, YYYY" disabledDate={(d) => d && d > dayjs().endOf("day")} />
          </Form.Item>
        </Space>
        <Form.Item name="reference" label="Reference (shown on invoice)">
          <Input maxLength={120} placeholder="e.g. bank transaction ID" />
        </Form.Item>
        <Form.Item name="note" label="Internal note">
          <Input.TextArea rows={2} maxLength={1000} />
        </Form.Item>
      </Form>
    </Modal>
  );
}
