"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Table, Tag, Button, message, Modal, Input, Select, DatePicker, Space, Card, Row, Col, Statistic, Popconfirm, Tooltip, Form,
  Checkbox, Alert, Typography, Drawer, Empty, Descriptions, Progress,
} from "antd";
import {
  StopOutlined, CheckCircleOutlined, KeyOutlined, ReloadOutlined, UserAddOutlined, CopyOutlined, EyeOutlined, LockOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { AdminTheme, GOLD, INK, PaymentTag, PayTag, StatusTag, METHOD, fmtDate, fmtDateTime, money } from "./orders/meta";
import { PaymentActions } from "./orders/paymentActions";
import OrderManager from "./orders/OrderManager";

const { Text } = Typography;

/** Shows freshly generated login details once, with copy buttons. */
function CredentialsModal({ creds, onClose }) {
  const copy = (text) => navigator.clipboard?.writeText(text).then(() => message.success("Copied"));
  if (!creds) return null;
  const all = `Login: ${creds.loginUrl}\nEmail: ${creds.email}\nPassword: ${creds.password}`;
  return (
    <Modal open title="Client login details" onCancel={onClose} footer={<Button type="primary" onClick={onClose}>Done</Button>}>
      {creds.emailSent === false ? (
        <Alert type="warning" showIcon message="The email could not be sent. Share these details with the client yourself." style={{ marginBottom: 16 }} />
      ) : creds.emailSent ? (
        <Alert type="success" showIcon message={`These details were emailed to ${creds.email}.`} style={{ marginBottom: 16 }} />
      ) : (
        <Alert type="info" showIcon message="No email was sent. Share these details with the client yourself." style={{ marginBottom: 16 }} />
      )}
      <Descriptions bordered size="small" column={1}>
        <Descriptions.Item label="Login page">{creds.loginUrl}</Descriptions.Item>
        <Descriptions.Item label="Email (username)">
          <Space>{creds.email}<Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copy(creds.email)} /></Space>
        </Descriptions.Item>
        <Descriptions.Item label="Password">
          <Space>
            <Text code style={{ fontSize: 16 }}>{creds.password}</Text>
            <Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copy(creds.password)} />
          </Space>
        </Descriptions.Item>
      </Descriptions>
      <Button block style={{ marginTop: 16 }} icon={<CopyOutlined />} onClick={() => copy(all)}>Copy all</Button>
      <Text type="secondary" style={{ display: "block", marginTop: 12, fontSize: 12 }}>
        <LockOutlined /> The password is shown only now and is stored encrypted. The client can change it from Profile &amp; Security.
      </Text>
    </Modal>
  );
}

/** One client's projects and payments. */
function ClientDrawer({ client, onClose }) {
  const [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [openOrder, setOpenOrder] = useState(null);

  const load = async () => {
    if (!client) return;
    setLoading(true);
    try {
      const [o, p] = await Promise.all([
        fetch("/api/admin/client-orders", { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/admin/payments?client=${client._id}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      setOrders((o.data || []).filter((x) => x.client?._id === client._id));
      setPayments(p.data || []);
    } catch {
      message.error("Could not load the client's projects");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client?._id]);

  return (
    <Drawer open={!!client} onClose={onClose} width="min(900px, 100vw)" title={client ? `${client.name}${client.company ? ` · ${client.company}` : ""}` : ""} destroyOnHidden>
      {client && (
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Descriptions size="small" bordered column={{ xs: 1, md: 2 }}>
            <Descriptions.Item label="Email">{client.email}</Descriptions.Item>
            <Descriptions.Item label="Phone">{client.phone || "—"}</Descriptions.Item>
            <Descriptions.Item label="Client since">{fmtDate(client.createdAt)}</Descriptions.Item>
            <Descriptions.Item label="Last login">{fmtDateTime(client.lastLoginAt)}</Descriptions.Item>
            <Descriptions.Item label="Total billed">{money(client.billed)}</Descriptions.Item>
            <Descriptions.Item label="Total paid"><Text strong style={{ color: "#1f9d55" }}>{money(client.paid)}</Text></Descriptions.Item>
          </Descriptions>

          <Card size="small" title={`Projects (${orders.length})`} loading={loading} styles={{ body: { padding: 0 } }}>
            <Table
              rowKey="_id"
              size="small"
              pagination={false}
              dataSource={orders}
              scroll={{ x: 700 }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No projects yet" /> }}
              columns={[
                { title: "Project", key: "t", render: (_, o) => <div><Text strong>{o.title}</Text><div style={{ fontSize: 12, color: "#888" }}>{o.orderNumber} · {fmtDate(o.createdAt)}</div></div> },
                { title: "Status", key: "s", render: (_, o) => <div><StatusTag status={o.status} /><Progress percent={o.progress || 0} size="small" strokeColor={GOLD} /></div> },
                { title: "Price", key: "p", render: (_, o) => <div>{money(o.price)}<div><PayTag status={o.paymentStatus || "unpaid"} /></div></div> },
                { title: "", key: "a", render: (_, o) => <Button size="small" icon={<EyeOutlined />} onClick={() => setOpenOrder(o._id)}>Manage</Button> },
              ]}
            />
          </Card>

          <Card size="small" title={`Payments (${payments.length})`} loading={loading} styles={{ body: { padding: 0 } }}>
            <Table
              rowKey="_id"
              size="small"
              pagination={false}
              dataSource={payments}
              scroll={{ x: 700 }}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No payments yet" /> }}
              columns={[
                { title: "Date", key: "d", render: (_, p) => fmtDateTime(p.paidAt || p.createdAt) },
                { title: "Project", key: "o", render: (_, p) => p.order?.orderNumber || "—" },
                { title: "Amount", key: "a", render: (_, p) => <Text strong>{money(p.amount)}</Text> },
                { title: "Method", key: "m", render: (_, p) => METHOD[p.method] || p.method },
                { title: "Status", key: "s", render: (_, p) => <PaymentTag status={p.status} /> },
                { title: "", key: "x", render: (_, p) => <PaymentActions payment={p} onDone={load} /> },
              ]}
            />
          </Card>
        </Space>
      )}
      <OrderManager orderId={openOrder} onClose={() => setOpenOrder(null)} onChanged={load} />
    </Drawer>
  );
}

const DURATIONS = [
  { value: "1d", label: "1 day", days: 1 },
  { value: "3d", label: "3 days", days: 3 },
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
  { value: "custom", label: "Until a specific date" },
  { value: "permanent", label: "Permanently" },
];

const fmt = (d) => (d ? new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—");

export default function ClientsAdmin() {
  return (
    <AdminTheme>
      <Clients />
    </AdminTheme>
  );
}

function Clients() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [blockTarget, setBlockTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [blockForm] = Form.useForm();
  const [addOpen, setAddOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addForm] = Form.useForm();
  const [creds, setCreds] = useState(null);
  const [viewing, setViewing] = useState(null);

  const loginUrl = typeof window !== "undefined" ? `${window.location.origin}/account/login` : "/account/login";

  const submitAdd = async () => {
    const values = await addForm.validateFields();
    setAdding(true);
    try {
      const res = await fetch("/api/admin/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.error || "Could not create the client");
      setAddOpen(false);
      addForm.resetFields();
      setCreds({ ...result.credentials, emailSent: result.emailSent, loginUrl });
      fetchData();
    } catch (err) {
      message.error(err.message);
    } finally {
      setAdding(false);
    }
  };

  const newPassword = async (c) => {
    setBusyId(c._id);
    try {
      const res = await fetch(`/api/admin/clients/${c._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "new-password" }),
      });
      const result = await res.json();
      if (!result.success) throw new Error(result.error || "Action failed");
      setCreds({ ...result.credentials, emailSent: result.emailSent, loginUrl });
      fetchData();
    } catch (err) {
      message.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/clients", { cache: "no-store" });
      const result = await res.json();
      if (result.success) setData(result.data);
      else message.error(result.error || "Failed to fetch clients");
    } catch {
      message.error("Error fetching clients");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const act = async (id, body) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/clients/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (result.success) {
        if (result.emailSent === false) message.warning(result.message);
        else message.success(result.message);
        fetchData();
        return true;
      }
      message.error(result.error || "Action failed");
    } catch {
      message.error("Action failed");
    } finally {
      setBusyId(null);
    }
    return false;
  };

  const submitBlock = async () => {
    const { duration, until, reason } = await blockForm.validateFields();
    let untilIso = null;
    if (duration === "custom") untilIso = until.toISOString();
    else if (duration !== "permanent") {
      const days = DURATIONS.find((d) => d.value === duration).days;
      untilIso = dayjs().add(days, "day").toISOString();
    }
    const ok = await act(blockTarget._id, { action: "block", until: untilIso, reason });
    if (ok) {
      setBlockTarget(null);
      blockForm.resetFields();
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((c) => {
      if (statusFilter === "blocked" && c.status !== "blocked") return false;
      if (statusFilter === "active" && c.status !== "active") return false;
      if (statusFilter === "reset" && c.resetRequest?.status !== "pending") return false;
      if (!q) return true;
      return [c.name, c.email, c.company, c.phone].some((v) => v?.toLowerCase().includes(q));
    });
  }, [data, search, statusFilter]);

  const pendingResets = data.filter((c) => c.resetRequest?.status === "pending").length;

  const columns = [
    {
      title: "Client",
      key: "client",
      render: (_, c) => (
        <div>
          <strong>{c.name}</strong>
          {c.company && <div style={{ color: "#888", fontSize: 12 }}>{c.company}</div>}
        </div>
      ),
      sorter: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: "Contact",
      key: "contact",
      width: 240,
      render: (_, c) => (
        <div>
          <div>{c.email}</div>
          {c.phone && <div style={{ color: "#888", fontSize: 12 }}>{c.phone}</div>}
        </div>
      ),
    },
    {
      title: "Projects",
      key: "orders",
      width: 110,
      sorter: (a, b) => a.orders - b.orders,
      render: (_, c) => (
        <div>
          <Text strong>{c.orders}</Text>
          {c.activeOrders > 0 && <div style={{ fontSize: 12, color: "#1677ff" }}>{c.activeOrders} active</div>}
        </div>
      ),
    },
    {
      title: "Billed / paid",
      key: "billing",
      width: 140,
      sorter: (a, b) => a.paid - b.paid,
      render: (_, c) =>
        c.billed ? (
          <div>
            <div>{money(c.billed)}</div>
            <div style={{ fontSize: 12, color: "#1f9d55" }}>{money(c.paid)} paid</div>
          </div>
        ) : (
          <span style={{ color: "#bbb" }}>—</span>
        ),
    },
    {
      title: "Status",
      key: "status",
      render: (_, c) =>
        c.status === "blocked" ? (
          <Tooltip title={c.blockReason || "No reason given"}>
            <Tag color="red" style={{ whiteSpace: "normal" }}>{c.blockedUntil ? `Blocked until ${fmt(c.blockedUntil)}` : "Blocked permanently"}</Tag>
          </Tooltip>
        ) : (
          <Tag color="green">Active</Tag>
        ),
    },
    {
      title: "Password reset",
      key: "reset",
      width: 230,
      render: (_, c) => {
        const s = c.resetRequest?.status;
        if (s === "pending") {
          return (
            <Space direction="vertical" size={4}>
              <Tag color="gold" style={{ whiteSpace: "normal" }}>Requested {fmt(c.resetRequest.requestedAt)}</Tag>
              <Space>
                <Popconfirm
                  title="Approve password reset?"
                  description="A one-time reset link will be emailed to the client."
                  onConfirm={() => act(c._id, { action: "approve-reset" })}
                >
                  <Button size="small" type="primary" icon={<KeyOutlined />} loading={busyId === c._id}>
                    Approve
                  </Button>
                </Popconfirm>
                <Button size="small" danger onClick={() => act(c._id, { action: "reject-reset" })} disabled={busyId === c._id}>
                  Reject
                </Button>
              </Space>
            </Space>
          );
        }
        if (s === "approved") return <Tag color="blue" style={{ whiteSpace: "normal" }}>Link sent {fmt(c.resetRequest.reviewedAt)}</Tag>;
        if (s === "rejected") return <Tag>Rejected</Tag>;
        return <span style={{ color: "#bbb" }}>—</span>;
      },
    },
    { title: "Joined", dataIndex: "createdAt", key: "createdAt", render: fmt, sorter: (a, b) => new Date(a.createdAt) - new Date(b.createdAt) },
    { title: "Last login", dataIndex: "lastLoginAt", key: "lastLoginAt", render: fmt },
    {
      title: "Action",
      key: "action",
      fixed: "right",
      width: 310,
      render: (_, c) => (
        <Space size={6} wrap>
          <Button icon={<EyeOutlined />} onClick={() => setViewing(c)}>View</Button>
          <Popconfirm
            title="Generate a new password?"
            description="The client is signed out and the new password is emailed to them."
            onConfirm={() => newPassword(c)}
          >
            <Button icon={<KeyOutlined />} loading={busyId === c._id}>New password</Button>
          </Popconfirm>
          {c.status === "blocked" ? (
          <Popconfirm title="Unblock this client?" onConfirm={() => act(c._id, { action: "unblock" })}>
            <Button icon={<CheckCircleOutlined />} loading={busyId === c._id}>
              Unblock
            </Button>
          </Popconfirm>
        ) : (
          <Button
            danger
            icon={<StopOutlined />}
            onClick={() => {
              blockForm.setFieldsValue({ duration: "1d", until: null, reason: "" });
              setBlockTarget(c);
            }}
          >
            Block
          </Button>
        )}
        </Space>
      ),
    },
  ];

  return (
    <div style={{ padding: 20 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }} wrap>
        <div>
          <h2 style={{ margin: 0, color: INK }}>Clients</h2>
          <Text type="secondary">Create client accounts, share login details and see each client's projects and payments.</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>
            Refresh
          </Button>
          <Button
            type="primary"
            icon={<UserAddOutlined />}
            onClick={() => {
              addForm.setFieldsValue({ sendEmail: true });
              setAddOpen(true);
            }}
          >
            Add client
          </Button>
        </Space>
      </Space>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} md={6}>
          <Card><Statistic title="Total clients" value={data.length} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="Active" value={data.filter((c) => c.status === "active").length} valueStyle={{ color: "#3f8600" }} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="Blocked" value={data.filter((c) => c.status === "blocked").length} valueStyle={{ color: "#cf1322" }} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card
            hoverable
            onClick={() => setStatusFilter("reset")}
          >
            <Statistic title="Pending reset requests" value={pendingResets} valueStyle={{ color: pendingResets ? "#d48806" : undefined }} />
          </Card>
        </Col>
      </Row>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search placeholder="Search name, email, company…" allowClear onChange={(e) => setSearch(e.target.value)} style={{ width: 300 }} />
        <Select
          value={statusFilter}
          onChange={setStatusFilter}
          style={{ width: 200 }}
          options={[
            { value: "all", label: "All clients" },
            { value: "active", label: "Active" },
            { value: "blocked", label: "Blocked" },
            { value: "reset", label: "Pending reset requests" },
          ]}
        />
      </Space>

      <Table rowKey="_id" columns={columns} dataSource={filtered} loading={loading} scroll={{ x: 1500 }} style={{ background: "#fff", borderRadius: 10 }} />

      <Modal
        open={addOpen}
        title="Add a client"
        okText="Create account"
        onOk={submitAdd}
        okButtonProps={{ loading: adding }}
        onCancel={() => setAddOpen(false)}
        destroyOnHidden
      >
        <p style={{ color: "#777", marginTop: 0 }}>
          A secure password is generated automatically. The client logs in with their email and this password, then can track projects and pay online.
        </p>
        <Form form={addForm} layout="vertical" preserve={false} initialValues={{ sendEmail: true }}>
          <Form.Item name="name" label="Full name" rules={[{ required: true, message: "Enter the client's name" }]}>
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="email" label="Email (used to log in)" rules={[{ required: true, type: "email", message: "Enter a valid email" }]}>
            <Input maxLength={254} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="phone" label="Phone">
                <Input maxLength={40} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="company" label="Company">
                <Input maxLength={160} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="sendEmail" valuePropName="checked">
            <Checkbox>Email the login details to the client</Checkbox>
          </Form.Item>
        </Form>
      </Modal>

      <CredentialsModal creds={creds} onClose={() => setCreds(null)} />
      <ClientDrawer client={viewing} onClose={() => setViewing(null)} />

      <Modal
        open={!!blockTarget}
        title={blockTarget ? `Block ${blockTarget.name}` : ""}
        okText="Block client"
        okButtonProps={{ danger: true, loading: busyId === blockTarget?._id }}
        onOk={submitBlock}
        onCancel={() => setBlockTarget(null)}
        destroyOnHidden
      >
        <p style={{ color: "#666" }}>The client is signed out immediately and cannot log in until the block ends or you unblock them.</p>
        <Form form={blockForm} layout="vertical" initialValues={{ duration: "1d" }}>
          <Form.Item name="duration" label="Block for" rules={[{ required: true }]}>
            <Select options={DURATIONS.map(({ value, label }) => ({ value, label }))} />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(a, b) => a.duration !== b.duration}>
            {({ getFieldValue }) =>
              getFieldValue("duration") === "custom" && (
                <Form.Item name="until" label="Blocked until" rules={[{ required: true, message: "Pick an end date" }]}>
                  <DatePicker showTime style={{ width: "100%" }} disabledDate={(d) => d && d < dayjs().startOf("day")} />
                </Form.Item>
              )
            }
          </Form.Item>
          <Form.Item name="reason" label="Reason (internal)">
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
