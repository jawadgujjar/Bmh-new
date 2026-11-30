"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Table, Tag, Button, message, Modal, Input, Select, DatePicker, Space, Card, Row, Col, Statistic, Popconfirm, Tooltip, Form,
} from "antd";
import { StopOutlined, CheckCircleOutlined, KeyOutlined, ReloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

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
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [blockTarget, setBlockTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [blockForm] = Form.useForm();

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
    { title: "Orders", dataIndex: "orders", key: "orders", width: 80, sorter: (a, b) => a.orders - b.orders },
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
      render: (_, c) =>
        c.status === "blocked" ? (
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
        ),
    },
  ];

  return (
    <div style={{ padding: 20 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }} wrap>
        <h2 style={{ margin: 0, color: "#000" }}>Clients</h2>
        <Button icon={<ReloadOutlined />} onClick={fetchData}>
          Refresh
        </Button>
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

      <Table rowKey="_id" columns={columns} dataSource={filtered} loading={loading} bordered scroll={{ x: 1300 }} />

      <Modal
        open={!!blockTarget}
        title={blockTarget ? `Block ${blockTarget.name}` : ""}
        okText="Block client"
        okButtonProps={{ danger: true, loading: busyId === blockTarget?._id }}
        onOk={submitBlock}
        onCancel={() => setBlockTarget(null)}
        destroyOnClose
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
