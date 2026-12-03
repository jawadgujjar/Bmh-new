"use client";

import { useEffect, useMemo, useState } from "react";
import { App, Button, Card, Checkbox, Col, DatePicker, Form, Input, Modal, Progress, Row, Segmented, Select, Space, Statistic, Switch, Table, Tag, Typography } from "antd";
import dayjs from "dayjs";
import { EyeOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { AdminTheme, GOLD, INK, PRIORITY, STATUS, PayTag, StatusTag, RoundTag, balanceOf, fmtDate, money, periodText } from "./orders/meta";
import OrderManager from "./orders/OrderManager";

const { Text } = Typography;

function NewProjectModal({ open, onClose, onCreated }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [clients, setClients] = useState([]);
  const [services, setServices] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    Promise.all([
      fetch("/api/admin/clients", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/client/services", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([c, s]) => {
        setClients(c.data || []);
        setServices(s.data || []);
      })
      .catch(() => message.error("Could not load clients / services"));
  }, [open, message]);

  const submit = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/client-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...v, periodStart: v.periodStart ? v.periodStart.startOf("day").toISOString() : null }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not create the project");
      message.success(`Project ${json.data.orderNumber} created`);
      form.resetFields();
      onCreated(json.data._id);
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title="New project for a client" okText="Create project" onOk={submit} okButtonProps={{ loading: saving }} onCancel={onClose} destroyOnHidden>
      <Form form={form} layout="vertical" initialValues={{ priority: "normal", notify: true, engagement: "one-time", autoRenew: true, periodStart: dayjs() }} preserve={false}>
        <Form.Item name="clientId" label="Client" rules={[{ required: true, message: "Select a client" }]}>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Search clients"
            options={clients.map((c) => ({ value: c._id, label: `${c.name} · ${c.email}` }))}
          />
        </Form.Item>
        <Form.Item name="serviceId" label="Service" rules={[{ required: true, message: "Select a service" }]}>
          <Select
            showSearch
            optionFilterProp="label"
            placeholder="Select a service"
            options={services.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Form.Item>
        <Form.Item name="title" label="Project title" rules={[{ required: true, message: "Give the project a title" }]}>
          <Input maxLength={160} />
        </Form.Item>
        <Form.Item name="details" label="Brief">
          <Input.TextArea rows={4} maxLength={5000} />
        </Form.Item>
        <Form.Item name="engagement" label="Type of work">
          <Segmented
            options={[
              { value: "one-time", label: "One-time project" },
              { value: "monthly", label: "Monthly plan" },
            ]}
          />
        </Form.Item>
        <Form.Item noStyle shouldUpdate={(a, b) => a.engagement !== b.engagement}>
          {({ getFieldValue }) =>
            getFieldValue("engagement") === "monthly" && (
              <Space size="large" wrap align="end">
                <Form.Item name="periodStart" label="First month starts on">
                  <DatePicker format="MMM D, YYYY" />
                </Form.Item>
                <Form.Item name="autoRenew" label="Auto-renew" valuePropName="checked">
                  <Switch checkedChildren="On" unCheckedChildren="Off" />
                </Form.Item>
              </Space>
            )
          }
        </Form.Item>
        <Form.Item name="priority" label="Priority">
          <Select options={Object.entries(PRIORITY).map(([value, p]) => ({ value, label: p.label }))} style={{ width: 180 }} />
        </Form.Item>
        <Form.Item name="notify" valuePropName="checked">
          <Checkbox>Email the client that the project was opened</Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  );
}

function ClientOrders() {
  const { message } = App.useApp();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [payFilter, setPayFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [allRounds, setAllRounds] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [newOpen, setNewOpen] = useState(false);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // By default one row per project: the latest month / round of each series
  const rows = useMemo(() => {
    if (allRounds) return data.map((o) => ({ ...o, roundCount: 1 }));
    const latest = new Map();
    const counts = {};
    for (const o of data) {
      const key = String(o.seriesId || o._id);
      counts[key] = (counts[key] || 0) + 1;
      const cur = latest.get(key);
      if (!cur || (o.cycle || 1) > (cur.cycle || 1)) latest.set(key, o);
    }
    return [...latest.entries()].map(([key, o]) => ({ ...o, roundCount: counts[key] }));
  }, [data, allRounds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((o) => {
      if (typeFilter !== "all" && (o.engagement || "one-time") !== typeFilter) return false;
      if (statusFilter === "active" && !["pending", "in-progress", "in-review", "on-hold"].includes(o.status)) return false;
      if (!["all", "active"].includes(statusFilter) && o.status !== statusFilter) return false;
      if (payFilter !== "all" && (o.paymentStatus || "unpaid") !== payFilter) return false;
      if (!q) return true;
      return [o.orderNumber, o.title, o.service?.name, o.client?.name, o.client?.email, o.assignedTo].some((v) => v?.toLowerCase().includes(q));
    });
  }, [rows, search, statusFilter, payFilter, typeFilter]);

  const stats = useMemo(() => {
    const active = data.filter((o) => ["pending", "in-progress", "in-review", "on-hold"].includes(o.status)).length;
    const now = new Date();
    const overdue = data.filter((o) => o.estimatedDelivery && new Date(o.estimatedDelivery) < now && !["delivered", "cancelled"].includes(o.status)).length;
    const outstanding = data.reduce((s, o) => s + (o.status === "cancelled" ? 0 : balanceOf(o) || 0), 0);
    const monthlyPlans = new Set(
      data.filter((o) => o.engagement === "monthly" && !["cancelled"].includes(o.status) && !o.nextOrder).map((o) => String(o.seriesId || o._id))
    ).size;
    return { active, overdue, outstanding, monthlyPlans, delivered: data.filter((o) => o.status === "delivered").length };
  }, [data]);

  const columns = [
    {
      title: "Project",
      key: "project",
      render: (_, o) => (
        <div>
          <Space size={6} wrap>
            <Text strong>{o.title}</Text>
            <RoundTag order={o} />
            {o.priority && o.priority !== "normal" && <Tag color={PRIORITY[o.priority]?.color}>{PRIORITY[o.priority]?.label}</Tag>}
          </Space>
          <div style={{ color: "#888", fontSize: 12 }}>
            {o.orderNumber} · {o.service?.name}
            {o.engagement === "monthly" && periodText(o) ? ` · ${periodText(o)}` : ""}
          </div>
          {o.roundCount > 1 && (
            <div style={{ color: GOLD, fontSize: 12 }}>
              + {o.roundCount - 1} earlier {o.engagement === "monthly" ? "month" : "round"}
              {o.roundCount > 2 ? "s" : ""}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Client",
      key: "client",
      render: (_, o) =>
        o.client ? (
          <div>
            <div>{o.client.name}</div>
            <div style={{ color: "#888", fontSize: 12 }}>{o.client.email}</div>
          </div>
        ) : (
          <span style={{ color: "#bbb" }}>Deleted client</span>
        ),
    },
    {
      title: "Status",
      key: "status",
      width: 190,
      render: (_, o) => (
        <div>
          <StatusTag status={o.status} />
          <Progress percent={o.progress || 0} size="small" strokeColor={GOLD} status={o.status === "cancelled" ? "exception" : undefined} />
        </div>
      ),
    },
    {
      title: "Delivery",
      key: "delivery",
      render: (_, o) => {
        if (o.status === "delivered") return <span style={{ color: "#1f9d55" }}>Delivered {fmtDate(o.deliveredAt)}</span>;
        if (!o.estimatedDelivery) return <span style={{ color: "#bbb" }}>Not set</span>;
        const late = new Date(o.estimatedDelivery) < new Date() && o.status !== "cancelled";
        return <span style={{ color: late ? "#cf1322" : undefined }}>{fmtDate(o.estimatedDelivery)}{late ? " · overdue" : ""}</span>;
      },
    },
    {
      title: "Price",
      key: "price",
      render: (_, o) =>
        typeof o.price === "number" ? (
          <div>
            <Text strong>{money(o.price)}</Text>
            {o.pricing?.type === "hourly" && <Text type="secondary" style={{ fontSize: 12 }}> · hourly</Text>}
            <div><PayTag status={o.paymentStatus || "unpaid"} /></div>
          </div>
        ) : (
          <span style={{ color: "#bbb" }}>Not priced</span>
        ),
    },
    { title: "Submitted", dataIndex: "createdAt", key: "createdAt", render: fmtDate, sorter: (a, b) => new Date(a.createdAt) - new Date(b.createdAt) },
    {
      title: "",
      key: "action",
      fixed: "right",
      width: 120,
      render: (_, o) => (
        <Button type="primary" icon={<EyeOutlined />} onClick={() => setOpenId(o._id)}>
          Manage
        </Button>
      ),
    },
  ];

  return (
    <div style={{ padding: 20 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }} wrap>
        <div>
          <h2 style={{ margin: 0, color: INK }}>Client Orders</h2>
          <Text type="secondary">Projects, progress, pricing and payments in one place.</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>Refresh</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setNewOpen(true)}>New project</Button>
        </Space>
      </Space>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        {[
          { title: "Active projects", value: stats.active, onClick: () => setStatusFilter("active") },
          { title: "Overdue", value: stats.overdue, color: stats.overdue ? "#cf1322" : undefined },
          { title: "Monthly plans", value: stats.monthlyPlans, color: "#2f54eb", onClick: () => setTypeFilter("monthly") },
          { title: "Outstanding balance", value: money(stats.outstanding), color: stats.outstanding ? GOLD : undefined },
        ].map((s) => (
          <Col xs={12} md={6} key={s.title}>
            <Card hoverable={!!s.onClick} onClick={s.onClick}>
              <Statistic title={s.title} value={s.value} valueStyle={{ color: s.color || INK }} />
            </Card>
          </Col>
        ))}
      </Row>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search placeholder="Search order #, client, project, lead…" allowClear onChange={(e) => setSearch(e.target.value)} style={{ width: 320 }} />
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 180 }}
          options={[
            { value: "all", label: "All statuses" },
            { value: "active", label: "All active" },
            ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })),
          ]}
        />
        <Select
          value={typeFilter}
          onChange={setTypeFilter}
          style={{ width: 170 }}
          options={[
            { value: "all", label: "All types" },
            { value: "one-time", label: "One-time projects" },
            { value: "monthly", label: "Monthly plans" },
          ]}
        />
        <Space size={6}>
          <Switch size="small" checked={allRounds} onChange={setAllRounds} />
          <Text type="secondary">Show every month / round separately</Text>
        </Space>
        <Select
          value={payFilter}
          onChange={setPayFilter}
          style={{ width: 170 }}
          options={[
            { value: "all", label: "Any payment" },
            { value: "unpaid", label: "Unpaid" },
            { value: "partial", label: "Partially paid" },
            { value: "paid", label: "Paid" },
          ]}
        />
      </Space>

      <Table
        rowKey="_id"
        columns={columns}
        dataSource={filtered}
        loading={loading}
        scroll={{ x: 1150 }}
        onRow={(o) => ({ onDoubleClick: () => setOpenId(o._id) })}
        style={{ background: "#fff", borderRadius: 10 }}
      />

      <OrderManager orderId={openId} onClose={() => setOpenId(null)} onChanged={fetchData} />
      <NewProjectModal
        open={newOpen}
        onClose={() => setNewOpen(false)}
        onCreated={(id) => {
          setNewOpen(false);
          fetchData();
          setOpenId(id);
        }}
      />
    </div>
  );
}

export default function ClientOrdersAdmin() {
  return (
    <AdminTheme>
      <ClientOrders />
    </AdminTheme>
  );
}
