"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Table, Tag, Button, message, Modal, Input, Select, DatePicker, Space, Progress, Form, Slider, InputNumber, Checkbox, Descriptions, Timeline,
} from "antd";
import { EditOutlined, ReloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

const STATUS = {
  pending: { label: "Pending review", color: "gold" },
  "in-progress": { label: "In progress", color: "blue" },
  "in-review": { label: "In review", color: "purple" },
  delivered: { label: "Delivered", color: "green" },
  cancelled: { label: "Cancelled", color: "red" },
};

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-US", { dateStyle: "medium" }) : "—");

export default function ClientOrdersAdmin() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm();

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/client-orders", { cache: "no-store" });
      const result = await res.json();
      if (result.success) setData(result.data);
      else message.error(result.error || "Failed to fetch orders");
    } catch {
      message.error("Error fetching orders");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openEditor = (order) => {
    setEditing(order);
    form.setFieldsValue({
      status: order.status,
      progress: order.progress || 0,
      estimatedDelivery: order.estimatedDelivery ? dayjs(order.estimatedDelivery) : null,
      price: order.price,
      message: "",
      notify: true,
    });
  };

  const save = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/client-orders/${editing._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          estimatedDelivery: values.estimatedDelivery ? values.estimatedDelivery.toISOString() : null,
          price: values.price ?? null,
        }),
      });
      const result = await res.json();
      if (result.success) {
        message.success("Order updated");
        setEditing(null);
        fetchData();
      } else {
        message.error(result.error || "Update failed");
      }
    } catch {
      message.error("Update failed");
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!q) return true;
      return [o.orderNumber, o.title, o.service?.name, o.client?.name, o.client?.email].some((v) => v?.toLowerCase().includes(q));
    });
  }, [data, search, statusFilter]);

  const columns = [
    { title: "Order #", dataIndex: "orderNumber", key: "orderNumber", width: 120 },
    {
      title: "Client",
      key: "client",
      render: (_, o) =>
        o.client ? (
          <div>
            <strong>{o.client.name}</strong>
            <div style={{ color: "#888", fontSize: 12 }}>{o.client.email}</div>
          </div>
        ) : (
          <span style={{ color: "#bbb" }}>Deleted client</span>
        ),
    },
    {
      title: "Project",
      key: "project",
      render: (_, o) => (
        <div>
          <strong>{o.title}</strong>
          <div style={{ color: "#888", fontSize: 12 }}>{o.service?.name}</div>
        </div>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (s) => <Tag color={STATUS[s]?.color}>{STATUS[s]?.label || s}</Tag>,
    },
    {
      title: "Progress",
      dataIndex: "progress",
      key: "progress",
      width: 160,
      render: (p, o) => <Progress percent={p || 0} size="small" status={o.status === "cancelled" ? "exception" : undefined} />,
    },
    { title: "Est. delivery", dataIndex: "estimatedDelivery", key: "estimatedDelivery", render: fmtDate },
    { title: "Price", dataIndex: "price", key: "price", render: (p) => (typeof p === "number" ? `$${p.toLocaleString()}` : "—") },
    { title: "Placed", dataIndex: "createdAt", key: "createdAt", render: fmtDate, sorter: (a, b) => new Date(a.createdAt) - new Date(b.createdAt) },
    {
      title: "Action",
      key: "action",
      fixed: "right",
      render: (_, o) => (
        <Button type="primary" icon={<EditOutlined />} onClick={() => openEditor(o)}>
          Manage
        </Button>
      ),
    },
  ];

  return (
    <div style={{ padding: 20 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }} wrap>
        <h2 style={{ margin: 0, color: "#000" }}>Client Orders</h2>
        <Button icon={<ReloadOutlined />} onClick={fetchData}>
          Refresh
        </Button>
      </Space>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search placeholder="Search order #, client, project…" allowClear onChange={(e) => setSearch(e.target.value)} style={{ width: 300 }} />
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 180 }}
          options={[{ value: "all", label: "All statuses" }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]}
        />
      </Space>

      <Table rowKey="_id" columns={columns} dataSource={filtered} loading={loading} bordered scroll={{ x: 1200 }} />

      <Modal
        open={!!editing}
        title={editing ? `${editing.orderNumber} · ${editing.title}` : ""}
        okText="Save update"
        onOk={save}
        okButtonProps={{ loading: saving }}
        onCancel={() => setEditing(null)}
        width={720}
        destroyOnClose
      >
        {editing && (
          <>
            <Descriptions size="small" column={2} bordered style={{ marginBottom: 20 }}>
              <Descriptions.Item label="Client">{editing.client?.name || "—"}</Descriptions.Item>
              <Descriptions.Item label="Email">{editing.client?.email || "—"}</Descriptions.Item>
              <Descriptions.Item label="Phone">{editing.client?.phone || "—"}</Descriptions.Item>
              <Descriptions.Item label="Company">{editing.client?.company || "—"}</Descriptions.Item>
              <Descriptions.Item label="Service">{editing.service?.name}</Descriptions.Item>
              <Descriptions.Item label="Budget">{editing.budget || "—"}</Descriptions.Item>
              <Descriptions.Item label="Client deadline">{fmtDate(editing.preferredDeadline)}</Descriptions.Item>
              <Descriptions.Item label="Payment">{editing.paymentStatus === "paid" ? "Paid" : "Unpaid"}</Descriptions.Item>
              <Descriptions.Item label="Brief" span={2}>
                <div style={{ whiteSpace: "pre-wrap", maxHeight: 160, overflow: "auto" }}>{editing.details || "—"}</div>
              </Descriptions.Item>
            </Descriptions>

            <Form form={form} layout="vertical">
              <Space style={{ width: "100%" }} size="large" wrap>
                <Form.Item name="status" label="Status" style={{ minWidth: 200 }}>
                  <Select options={Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))} />
                </Form.Item>
                <Form.Item name="estimatedDelivery" label="Estimated delivery">
                  <DatePicker format="MMM D, YYYY" />
                </Form.Item>
                <Form.Item name="price" label="Agreed price (USD)">
                  <InputNumber min={0} style={{ width: 160 }} placeholder="Not set" />
                </Form.Item>
              </Space>
              <Form.Item noStyle shouldUpdate={(a, b) => a.status !== b.status}>
                {({ getFieldValue }) => (
                  <Form.Item name="progress" label="Progress (%)">
                    <Slider marks={{ 0: "0", 25: "25", 50: "50", 75: "75", 100: "100" }} disabled={getFieldValue("status") === "delivered"} />
                  </Form.Item>
                )}
              </Form.Item>
              <Form.Item name="message" label="Update message for the client (shown on their timeline)">
                <Input.TextArea rows={3} maxLength={2000} placeholder="e.g. Homepage design is ready for your review." />
              </Form.Item>
              <Form.Item name="notify" valuePropName="checked">
                <Checkbox>Email the client about this update</Checkbox>
              </Form.Item>
            </Form>

            {editing.updates?.length > 0 && (
              <>
                <h4 style={{ color: "#000" }}>History</h4>
                <Timeline
                  items={[...editing.updates].reverse().map((u) => ({
                    color: STATUS[u.status]?.color || "gray",
                    children: (
                      <div>
                        <div style={{ whiteSpace: "pre-wrap" }}>{u.message}</div>
                        <small style={{ color: "#888" }}>
                          {new Date(u.createdAt).toLocaleString()} · {STATUS[u.status]?.label} · {u.progress ?? 0}%
                        </small>
                      </div>
                    ),
                  }))}
                />
              </>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
