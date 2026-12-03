"use client";

import { useEffect, useMemo, useState } from "react";
import { App, Button, Card, Col, DatePicker, Input, Row, Select, Space, Statistic, Table, Typography } from "antd";
import { PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { AdminTheme, INK, GOLD, METHOD, PAYMENT_RECORD, PaymentTag, fmtDateTime, money } from "./orders/meta";
import { PaymentActions, RecordPaymentModal } from "./orders/paymentActions";
import OrderManager from "./orders/OrderManager";

const { Text } = Typography;

function Payments() {
  const { message } = App.useApp();
  const [data, setData] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [clientId, setClientId] = useState("all");
  const [range, setRange] = useState(null);
  const [recordOpen, setRecordOpen] = useState(false);
  const [openOrder, setOpenOrder] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [p, o] = await Promise.all([
        fetch("/api/admin/payments", { cache: "no-store" }).then((r) => r.json()),
        fetch("/api/admin/client-orders", { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (!p.success) throw new Error(p.error || "Failed to load payments");
      setData(p.data);
      setOrders(o.data || []);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clients = useMemo(() => {
    const map = new Map();
    data.forEach((p) => p.client && map.set(p.client._id, p.client));
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((p) => {
      if (status !== "all" && p.status !== status) return false;
      if (clientId !== "all" && p.client?._id !== clientId) return false;
      if (range) {
        const d = dayjs(p.paidAt || p.createdAt);
        if (d.isBefore(range[0].startOf("day")) || d.isAfter(range[1].endOf("day"))) return false;
      }
      if (!q) return true;
      return [p.invoiceNumber, p.client?.name, p.client?.email, p.order?.orderNumber, p.order?.title, p.reference, p.cardLast4].some((v) =>
        v?.toLowerCase().includes(q)
      );
    });
  }, [data, search, status, clientId, range]);

  const stats = useMemo(() => {
    const paid = data.filter((p) => p.status === "paid");
    const monthStart = dayjs().startOf("month");
    return {
      received: paid.reduce((s, p) => s + p.amount, 0),
      month: paid.filter((p) => dayjs(p.paidAt || p.createdAt).isAfter(monthStart)).reduce((s, p) => s + p.amount, 0),
      awaitingCount: data.filter((p) => p.status === "review").length,
      awaiting: data.filter((p) => p.status === "review").reduce((s, p) => s + p.amount, 0),
      invoices: paid.length,
    };
  }, [data]);

  const filteredTotal = filtered.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount, 0);

  const columns = [
    { title: "Date", key: "date", width: 170, render: (_, p) => fmtDateTime(p.paidAt || p.createdAt), sorter: (a, b) => new Date(a.paidAt || a.createdAt) - new Date(b.paidAt || b.createdAt), defaultSortOrder: "descend" },
    {
      title: "Client",
      key: "client",
      render: (_, p) =>
        p.client ? (
          <div>
            <div>{p.client.name}</div>
            <div style={{ color: "#888", fontSize: 12 }}>{p.client.email}</div>
          </div>
        ) : (
          "—"
        ),
    },
    {
      title: "Project",
      key: "order",
      render: (_, p) =>
        p.order ? (
          <a onClick={() => setOpenOrder(p.order._id)}>
            <div>{p.order.title}</div>
            <div style={{ color: "#888", fontSize: 12 }}>{p.order.orderNumber}</div>
          </a>
        ) : (
          "—"
        ),
    },
    { title: "Amount", dataIndex: "amount", key: "amount", render: (a) => <Text strong>{money(a)}</Text>, sorter: (a, b) => a.amount - b.amount },
    {
      title: "Method",
      key: "method",
      render: (_, p) => (
        <span>
          {METHOD[p.method] || p.method}
          {p.cardLast4 && <Text type="secondary"> ···· {p.cardLast4}</Text>}
          {p.reference && <div style={{ fontSize: 12, color: "#888" }}>{p.reference}</div>}
        </span>
      ),
    },
    { title: "Status", dataIndex: "status", key: "status", render: (s) => <PaymentTag status={s} /> },
    { title: "Invoice / actions", key: "actions", fixed: "right", width: 230, render: (_, p) => <PaymentActions payment={p} onDone={fetchData} /> },
  ];

  return (
    <div style={{ padding: 20 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }} wrap>
        <div>
          <h2 style={{ margin: 0, color: INK }}>Payments</h2>
          <Text type="secondary">Verify Stripe payments, record manual ones and download invoices.</Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchData}>Refresh</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setRecordOpen(true)}>Record payment</Button>
        </Space>
      </Space>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} md={6}>
          <Card hoverable onClick={() => setStatus("review")} style={stats.awaitingCount ? { borderColor: GOLD } : undefined}>
            <Statistic title={`Awaiting approval (${stats.awaitingCount})`} value={money(stats.awaiting)} valueStyle={{ color: stats.awaitingCount ? "#d48806" : INK }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="Received this month" value={money(stats.month)} valueStyle={{ color: "#1f9d55" }} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="Total received" value={money(stats.received)} valueStyle={{ color: INK }} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="Invoices issued" value={stats.invoices} valueStyle={{ color: INK }} /></Card>
        </Col>
      </Row>

      <Space style={{ marginBottom: 16 }} wrap>
        <Input.Search placeholder="Search invoice #, client, project, reference…" allowClear onChange={(e) => setSearch(e.target.value)} style={{ width: 320 }} />
        <Select
          value={status}
          onChange={setStatus}
          style={{ width: 190 }}
          options={[{ value: "all", label: "All statuses" }, ...["review", "paid", "rejected", "expired"].map((s) => ({ value: s, label: PAYMENT_RECORD[s].label }))]}
        />
        <Select
          value={clientId}
          onChange={setClientId}
          style={{ width: 220 }}
          showSearch
          optionFilterProp="label"
          options={[{ value: "all", label: "All clients" }, ...clients.map((c) => ({ value: c._id, label: c.name }))]}
        />
        <DatePicker.RangePicker value={range} onChange={setRange} format="MMM D, YYYY" />
      </Space>

      <Table
        rowKey="_id"
        columns={columns}
        dataSource={filtered}
        loading={loading}
        scroll={{ x: 1150 }}
        style={{ background: "#fff", borderRadius: 10 }}
        footer={() => (
          <Text type="secondary">
            {filtered.length} payment{filtered.length === 1 ? "" : "s"} · Paid in this view: <Text strong>{money(filteredTotal)}</Text>
          </Text>
        )}
      />

      <RecordPaymentModal open={recordOpen} onClose={() => setRecordOpen(false)} onDone={fetchData} orders={orders.filter((o) => o.status !== "cancelled")} />
      <OrderManager orderId={openOrder} onClose={() => setOpenOrder(null)} onChanged={fetchData} />
    </div>
  );
}

export default function PaymentsAdmin() {
  return (
    <AdminTheme>
      <Payments />
    </AdminTheme>
  );
}
