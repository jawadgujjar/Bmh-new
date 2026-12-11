"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, App, Avatar, Button, Card, Checkbox, Col, Collapse, DatePicker, Descriptions, Drawer, Empty, Form, Input,
  InputNumber, Modal, Progress, Row, Segmented, Select, Skeleton, Slider, Space, Statistic, Steps, Switch, Table, Tabs, Tag, Timeline,
  Typography,
} from "antd";
import {
  CalendarOutlined, CheckCircleFilled, ClockCircleOutlined, DollarOutlined, FieldTimeOutlined, HistoryOutlined, LockOutlined,
  MailOutlined, PhoneOutlined, PlusOutlined, ProjectOutlined, ReloadOutlined, SaveOutlined, UserOutlined, SyncOutlined,
  ArrowRightOutlined, RedoOutlined, PaperClipOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
  FLOW, GOLD, INK, METHOD, PRIORITY, STATUS, PayTag, PaymentTag, StatusTag, RoundTag, balanceOf, daysBetween, fmtDate, fmtDateTime, money,
  periodText, roundLabel,
} from "./meta";
import { PaymentActions, RecordPaymentModal } from "./paymentActions";
import FilesTab, { useProjectFiles } from "./filesTab";
import { awaitingFirstPayment, nextDueDate } from "@/lib/billingDates";

const { Text, Paragraph } = Typography;

const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

const KIND_COLOR = { status: GOLD, pricing: "#7a4fd6", payment: "#1f9d55", progress: "#1677ff", created: INK, note: "#8c8c8c", file: "#13a8a8" };
const KIND_LABEL = { status: "Status", pricing: "Pricing", payment: "Payment", progress: "Progress", created: "Created", note: "Update", file: "File" };

/** When did the project first reach each step of the normal flow? */
function stepDates(order) {
  const dates = { pending: order.createdAt };
  for (const u of order.updates || []) {
    if (u.status && !dates[u.status] && u.kind !== "payment" && u.kind !== "pricing") dates[u.status] = u.createdAt;
  }
  if (order.startedAt && !dates["in-progress"]) dates["in-progress"] = order.startedAt;
  if (order.deliveredAt) dates.delivered = order.deliveredAt;
  return dates;
}

// Older updates were saved without a `kind`
const kindOf = (u, i) => u.kind || (i === 0 ? "created" : /^Status changed/i.test(u.message || "") ? "status" : "note");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function OrderTimeline({ order, compact = false }) {
  const items = (order.updates || []).map((u, i) => ({ ...u, kind: kindOf(u, i) })).reverse();
  if (!items.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No activity yet" />;
  return (
    <Timeline
      items={items.map((u) => ({
        color: KIND_COLOR[u.kind] || STATUS[u.status]?.hex || GOLD,
        children: (
          <div style={{ paddingBottom: compact ? 0 : 4 }}>
            <Space size={6} wrap style={{ marginBottom: 2 }}>
              <Text strong style={{ fontSize: 13 }}>{fmtDateTime(u.createdAt)}</Text>
              <Tag bordered={false} style={{ fontSize: 11 }}>{KIND_LABEL[u.kind] || "Update"}</Tag>
              {u.status && u.kind === "status" && <StatusTag status={u.status} />}
              {typeof u.progress === "number" && <Text type="secondary" style={{ fontSize: 12 }}>{u.progress}%</Text>}
              {u.by === "client" && <Tag color="cyan">Client</Tag>}
            </Space>
            <div style={{ whiteSpace: "pre-wrap", color: "#333" }}>{u.message}</div>
          </div>
        ),
      }))}
    />
  );
}

/* ======================= Tab 1: Client info ======================= */
function ClientTab({ order, allOrders }) {
  const c = order.client;
  if (!c) return <Alert type="warning" showIcon message="This client account was deleted." />;
  const billed = allOrders.reduce((s, o) => s + (o.price || 0), 0);
  const paid = allOrders.reduce((s, o) => s + (o.amountPaid || 0), 0);
  const active = allOrders.filter((o) => ["pending", "in-progress", "in-review", "on-hold"].includes(o.status)).length;
  const initials = c.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card styles={{ body: { padding: 20 } }}>
        <Space size={16} align="center" wrap>
          <Avatar size={64} style={{ background: `linear-gradient(135deg, ${GOLD}, #8a5a14)`, fontSize: 24, fontWeight: 600 }}>
            {initials}
          </Avatar>
          <div>
            <div style={{ fontSize: 20, fontWeight: 600, color: INK }}>{c.name}</div>
            {c.company && <Text type="secondary">{c.company}</Text>}
            <div style={{ marginTop: 6 }}>
              <Space size={14} wrap>
                <a href={`mailto:${c.email}`}><MailOutlined /> {c.email}</a>
                {c.phone && <a href={`tel:${c.phone}`}><PhoneOutlined /> {c.phone}</a>}
              </Space>
            </div>
          </div>
          {c.status === "blocked" && <Tag color="red">Blocked</Tag>}
        </Space>
      </Card>

      <Row gutter={[12, 12]}>
        {[
          { title: "Projects", value: allOrders.length },
          { title: "Active now", value: active },
          { title: "Total billed", value: money(billed) },
          { title: "Total paid", value: money(paid), color: "#1f9d55" },
        ].map((s) => (
          <Col xs={12} md={6} key={s.title}>
            <Card size="small">
              <Statistic title={s.title} value={s.value} valueStyle={{ fontSize: 20, color: s.color || INK }} />
            </Card>
          </Col>
        ))}
      </Row>

      <Card size="small" title="Account">
        <Descriptions size="small" column={{ xs: 1, md: 2 }} colon={false} styles={{ label: { color: "#888" } }}>
          <Descriptions.Item label="Client since">{fmtDate(c.createdAt)}</Descriptions.Item>
          <Descriptions.Item label="Last login">{fmtDateTime(c.lastLoginAt)}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Card size="small" title="Project brief">
        <Descriptions size="small" column={{ xs: 1, md: 2 }} colon={false} styles={{ label: { color: "#888", minWidth: 120 } }}>
          <Descriptions.Item label="Service">{order.service?.name || "—"}</Descriptions.Item>
          <Descriptions.Item label="Submitted">{fmtDateTime(order.createdAt)}</Descriptions.Item>
          <Descriptions.Item label="Client budget">{order.budget || "—"}</Descriptions.Item>
          <Descriptions.Item label="Client deadline">{fmtDate(order.preferredDeadline)}</Descriptions.Item>
          <Descriptions.Item label="Brief" span={2}>
            <Paragraph style={{ whiteSpace: "pre-wrap", margin: 0, maxHeight: 220, overflow: "auto" }}>{order.details || "—"}</Paragraph>
          </Descriptions.Item>
        </Descriptions>
      </Card>
    </Space>
  );
}

/* ======================= Monthly plan / rounds ======================= */
function RoundsCard({ order, onSaved, onOpenOrder }) {
  const { message } = App.useApp();
  const [saving, setSaving] = useState(false);
  const [nextOpen, setNextOpen] = useState(false);
  const [nextNote, setNextNote] = useState("");
  const [nextNotify, setNextNotify] = useState(true);
  const [periodStart, setPeriodStart] = useState(order.period?.start ? dayjs(order.period.start) : null);
  const [periodEnd, setPeriodEnd] = useState(order.period?.end ? dayjs(order.period.end) : null);
  const monthly = order.engagement === "monthly";

  useEffect(() => {
    setPeriodStart(order.period?.start ? dayjs(order.period.start) : null);
    setPeriodEnd(order.period?.end ? dayjs(order.period.end) : null);
  }, [order]);

  const patch = async (body, okMsg) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/client-orders/${order._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notify: false, ...body }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Update failed");
      message.success(okMsg);
      onSaved();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startNext = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/client-orders/${order._id}/next-round`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: nextNote, notify: nextNotify }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not start the next round");
      message.success(`${monthly ? `Month ${json.data.cycle}` : `Round ${json.data.cycle}`} created (${json.data.orderNumber})`);
      setNextOpen(false);
      setNextNote("");
      onSaved();
      onOpenOrder(json.data._id);
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const nextLabel = monthly ? `Start month ${(order.cycle || 1) + 1}` : "Start this project again";

  return (
    <Card
      title={<span><SyncOutlined /> Engagement</span>}
      extra={<RoundTag order={order} />}
    >
      <Space direction="vertical" size={14} style={{ width: "100%" }}>
        <Space wrap size={16} align="center">
          <Segmented
            value={order.engagement || "one-time"}
            disabled={saving}
            onChange={(v) => patch({ engagement: v }, v === "monthly" ? "Switched to a monthly plan" : "Switched to a one-time project")}
            options={[
              { value: "one-time", label: "One-time project" },
              { value: "monthly", label: "Monthly plan" },
            ]}
          />
          <Text type="secondary">
            {monthly
              ? order.period?.start
                ? `Each month is its own round with its own progress, delivery, price and invoice. Billing date: the ${ordinal(order.billingDay || new Date(order.period.start).getDate())} of every month.`
                : "Month 1 starts on the day the client pays. The next payment is then due on that same date every month."
              : "Delivered once. If the client wants it again, start a new round and the history stays linked."}
          </Text>
        </Space>

        {monthly && (
          <Row gutter={[16, 8]} align="bottom">
            <Col xs={24} md={9}>
              <Text type="secondary" style={{ fontSize: 12 }}>This month&apos;s period</Text>
              <DatePicker.RangePicker
                value={[periodStart, periodEnd]}
                format="MMM D, YYYY"
                style={{ width: "100%" }}
                onChange={(v) => {
                  setPeriodStart(v?.[0] || null);
                  setPeriodEnd(v?.[1] || null);
                }}
              />
            </Col>
            <Col xs={24} md={9}>
              <Space>
                <Switch checked={order.autoRenew !== false} loading={saving} onChange={(v) => patch({ autoRenew: v }, v ? "Auto-renew on" : "Auto-renew off")} />
                <span>Start the next month automatically when this one is delivered</span>
              </Space>
            </Col>
            <Col xs={24} md={6} style={{ textAlign: "right" }}>
              <Button
                icon={<SaveOutlined />}
                loading={saving}
                disabled={!periodStart}
                onClick={() =>
                  patch(
                    { periodStart: periodStart?.startOf("day").toISOString(), periodEnd: periodEnd ? periodEnd.toISOString() : null },
                    "Period saved"
                  )
                }
              >
                Save period
              </Button>
            </Col>
          </Row>
        )}

        {order.nextOrder ? (
          <Alert
            type="info"
            showIcon
            message={`This ${monthly ? "month" : "round"} is closed. Work continues in the next ${monthly ? "month" : "round"}.`}
            action={
              <Button size="small" type="primary" icon={<ArrowRightOutlined />} onClick={() => onOpenOrder(order.nextOrder)}>
                Open next
              </Button>
            }
          />
        ) : (
          <Space wrap>
            <Button type={order.status === "delivered" ? "primary" : "default"} icon={monthly ? <SyncOutlined /> : <RedoOutlined />} onClick={() => setNextOpen(true)}>
              {nextLabel}
            </Button>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {monthly
                ? order.autoRenew !== false
                  ? "Happens automatically when you mark this month Delivered. Use the button to start it early."
                  : "Auto-renew is off, so start the next month with this button."
                : "Creates a new round (status Pending) linked to this one. Old deliveries and invoices stay untouched."}
            </Text>
          </Space>
        )}
      </Space>

      <Modal
        open={nextOpen}
        title={nextLabel}
        okText="Create"
        onOk={startNext}
        okButtonProps={{ loading: saving }}
        onCancel={() => setNextOpen(false)}
        destroyOnHidden
      >
        <p style={{ color: "#666" }}>
          {monthly
            ? "A new month is created with status In progress, a fresh progress bar, the same monthly fee and its own payments and invoice. This month stays in the history as it is."
            : "A new round is created with status Pending and the same price (you can change it). This round stays in the history as it is."}
        </p>
        <Input.TextArea rows={3} maxLength={2000} placeholder="Message for the client (optional)" value={nextNote} onChange={(e) => setNextNote(e.target.value)} />
        <Checkbox checked={nextNotify} onChange={(e) => setNextNotify(e.target.checked)} style={{ marginTop: 12 }}>
          Email the client
        </Checkbox>
      </Modal>
    </Card>
  );
}

/* ======================= Tab 2: Project status ======================= */
function StatusTab({ order, onSaved, onOpenOrder }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const status = Form.useWatch("status", form);

  useEffect(() => {
    form.setFieldsValue({
      status: order.status,
      progress: order.progress || 0,
      priority: order.priority || "normal",
      assignedTo: order.assignedTo || "",
      startedAt: order.startedAt ? dayjs(order.startedAt) : null,
      estimatedDelivery: order.estimatedDelivery ? dayjs(order.estimatedDelivery) : null,
      message: "",
      internalNote: "",
      notify: true,
    });
  }, [order, form]);

  const dates = stepDates(order);
  const flowIndex = FLOW.indexOf(order.status);
  const lastReached = flowIndex >= 0 ? flowIndex : Math.max(0, ...FLOW.map((s, i) => (dates[s] ? i : 0)));
  const stepStatus = order.status === "cancelled" ? "error" : order.status === "on-hold" ? "wait" : order.status === "delivered" ? "finish" : "process";

  const due = order.estimatedDelivery && !["delivered", "cancelled"].includes(order.status) ? daysBetween(dayjs().startOf("day"), order.estimatedDelivery) : null;

  const save = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/client-orders/${order._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...v,
          startedAt: v.startedAt ? v.startedAt.toISOString() : null,
          estimatedDelivery: v.estimatedDelivery ? v.estimatedDelivery.toISOString() : null,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Update failed");
      message.success("Project updated");
      onSaved();
      if (json.nextRound) {
        message.info(`Month ${json.nextRound.cycle} started automatically (${json.nextRound.orderNumber}).`, 6);
      }
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card styles={{ body: { padding: "22px 20px 10px" } }}>
        <Steps
          current={lastReached}
          status={stepStatus}
          responsive
          items={FLOW.map((s) => ({
            title: STATUS[s].label,
            description: dates[s] ? fmtDate(dates[s]) : " ",
          }))}
        />
        {order.status === "on-hold" && <Alert style={{ marginTop: 12 }} type="warning" showIcon message="This project is on hold." />}
        {order.status === "cancelled" && <Alert style={{ marginTop: 12 }} type="error" showIcon message="This project was cancelled." />}
      </Card>

      <Row gutter={[12, 12]}>
        {[
          { icon: <CalendarOutlined />, label: "Submitted", value: fmtDate(order.createdAt) },
          {
            icon: <FieldTimeOutlined />,
            label: "Work started",
            value: order.startedAt || dates["in-progress"] ? fmtDate(order.startedAt || dates["in-progress"]) : awaitingFirstPayment(order) ? "On first payment" : "—",
            extra: nextDueDate(order) && !order.nextOrder ? <Tag color="gold">Next payment due {fmtDate(nextDueDate(order))}</Tag> : null,
          },
          {
            icon: <ClockCircleOutlined />,
            label: "Est. delivery",
            value: fmtDate(order.estimatedDelivery),
            extra:
              due === null ? null : due < 0 ? <Tag color="red">{plural(-due, "day")} overdue</Tag> : <Tag color={due <= 3 ? "orange" : "default"}>{due === 0 ? "Due today" : `${plural(due, "day")} left`}</Tag>,
          },
          {
            icon: <CheckCircleFilled style={{ color: order.deliveredAt ? "#1f9d55" : undefined }} />,
            label: "Delivered",
            value: order.deliveredAt ? fmtDateTime(order.deliveredAt) : "—",
          },
        ].map((d) => (
          <Col xs={12} md={6} key={d.label}>
            <Card size="small" style={{ height: "100%" }}>
              <Text type="secondary" style={{ fontSize: 12 }}>{d.icon} {d.label}</Text>
              <div style={{ fontWeight: 600, marginTop: 4, color: INK }}>{d.value}</div>
              {d.extra}
            </Card>
          </Col>
        ))}
      </Row>

      <RoundsCard order={order} onSaved={onSaved} onOpenOrder={onOpenOrder} />

      <Card title="Update project">
        <Form form={form} layout="vertical" requiredMark={false}>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="status" label="Status">
                <Select options={Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))} />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="priority" label="Priority">
                <Select options={Object.entries(PRIORITY).map(([value, p]) => ({ value, label: p.label }))} />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="assignedTo" label="Project lead">
                <Input maxLength={120} placeholder="Team member" prefix={<UserOutlined style={{ color: "#bbb" }} />} />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="startedAt" label="Start date">
                <DatePicker format="MMM D, YYYY" style={{ width: "100%" }} placeholder="Set when work starts" />
              </Form.Item>
            </Col>
            <Col xs={12} md={8}>
              <Form.Item name="estimatedDelivery" label="Estimated delivery">
                <DatePicker format="MMM D, YYYY" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="Delivered on">
                <Input
                  disabled
                  value={status === "delivered" ? (order.deliveredAt && order.status === "delivered" ? fmtDateTime(order.deliveredAt) : "Set automatically on save") : "—"}
                />
              </Form.Item>
            </Col>
          </Row>
          {status === "delivered" && order.status !== "delivered" && (
            <Alert
              style={{ marginBottom: 16 }}
              type="success"
              showIcon
              message={
                order.engagement === "monthly"
                  ? `Saving closes this month (100%, delivered today).${order.autoRenew !== false && !order.nextOrder ? ` Month ${(order.cycle || 1) + 1} starts automatically.` : ""}`
                  : "Saving marks the project 100% complete and records today's date as the delivery date."
              }
            />
          )}
          <Form.Item name="progress" label="Progress">
            <Slider disabled={status === "delivered"} marks={{ 0: "0%", 25: "25%", 50: "50%", 75: "75%", 100: "100%" }} tooltip={{ formatter: (v) => `${v}%` }} />
          </Form.Item>
          <Form.Item name="message" label="Message to the client (shows on their timeline)">
            <Input.TextArea rows={3} maxLength={2000} showCount placeholder="e.g. The homepage design is ready for your review." />
          </Form.Item>
          <Form.Item name="internalNote" label={<span><LockOutlined /> Internal note (only admins see this)</span>}>
            <Input.TextArea rows={2} maxLength={2000} placeholder="e.g. Waiting on logo files from the client." />
          </Form.Item>
          <Space style={{ width: "100%", justifyContent: "space-between" }} wrap>
            <Form.Item name="notify" valuePropName="checked" noStyle>
              <Checkbox>Email the client about status changes and messages</Checkbox>
            </Form.Item>
            <Button type="primary" size="large" icon={<SaveOutlined />} loading={saving} onClick={save}>
              Save update
            </Button>
          </Space>
        </Form>
      </Card>

      {order.internalNotes?.length > 0 && (
        <Card size="small" title={<span><LockOutlined /> Internal notes</span>}>
          <Timeline
            items={[...order.internalNotes].reverse().map((n) => ({
              color: "gray",
              children: (
                <div>
                  <div style={{ whiteSpace: "pre-wrap" }}>{n.text}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>{fmtDateTime(n.createdAt)} · {n.by}</Text>
                </div>
              ),
            }))}
          />
        </Card>
      )}
    </Space>
  );
}

/* ======================= Tab 3: Price & payments ======================= */
function PriceTab({ order, payments, onSaved }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const type = Form.useWatch("type", form) || "fixed";
  const engagement = Form.useWatch("engagement", form) || order.engagement || "one-time";
  const monthly = engagement === "monthly";
  const fixedAmount = Form.useWatch("fixedAmount", form);
  const hourlyRate = Form.useWatch("hourlyRate", form);
  const hours = Form.useWatch("hours", form);

  useEffect(() => {
    const p = order.pricing || {};
    form.setFieldsValue({
      engagement: order.engagement || "one-time",
      type: p.type || "fixed",
      // Older orders only stored `price`
      fixedAmount: p.fixedAmount ?? (p.type !== "hourly" ? order.price : null),
      hourlyRate: p.hourlyRate,
      hours: p.hours,
      notify: true,
    });
  }, [order, form]);

  const preview =
    type === "hourly"
      ? typeof hourlyRate === "number" && typeof hours === "number"
        ? Math.round(hourlyRate * hours * 100) / 100
        : null
      : typeof fixedAmount === "number"
        ? fixedAmount
        : null;

  const awaiting = payments.filter((p) => p.status === "review").reduce((s, p) => s + p.amount, 0);
  const balance = balanceOf(order);

  const save = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/client-orders/${order._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pricing: {
            type: v.type,
            fixedAmount: v.type === "fixed" ? v.fixedAmount ?? null : null,
            hourlyRate: v.type === "hourly" ? v.hourlyRate ?? null : null,
            hours: v.type === "hourly" ? v.hours ?? null : null,
          },
          engagement: v.engagement,
          notify: v.notify,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not save pricing");
      message.success("Pricing saved");
      onSaved();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { title: "Date", key: "date", render: (_, p) => fmtDateTime(p.paidAt || p.createdAt), width: 170 },
    { title: "Amount", dataIndex: "amount", key: "amount", render: (a) => <Text strong>{money(a)}</Text> },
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
    { title: "", key: "actions", render: (_, p) => <PaymentActions payment={p} onDone={onSaved} /> },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Row gutter={[12, 12]}>
        {[
          {
            title: order.engagement === "monthly" ? `Monthly fee (${roundLabel(order)})` : "Project total",
            value: money(order.price),
            sub: [
              order.engagement === "monthly" ? "Monthly plan" : "One-time",
              order.pricing?.type === "hourly" && typeof order.price === "number" ? `${money(order.pricing.hourlyRate)}/h × ${order.pricing.hours} h` : "Fixed price",
            ].join(" · "),
          },
          { title: "Paid (approved)", value: money(order.amountPaid || 0), color: "#1f9d55" },
          { title: "Awaiting approval", value: money(awaiting), color: awaiting ? "#d48806" : undefined },
          { title: "Balance due", value: balance === null ? "—" : money(balance), color: balance ? "#cf1322" : undefined },
        ].map((s) => (
          <Col xs={12} md={6} key={s.title}>
            <Card size="small" style={{ height: "100%" }}>
              <Statistic title={s.title} value={s.value} valueStyle={{ fontSize: 20, color: s.color || INK }} />
              {s.sub && <Text type="secondary" style={{ fontSize: 12 }}>{s.sub}</Text>}
            </Card>
          </Col>
        ))}
      </Row>
      {typeof order.price === "number" && order.price > 0 && (
        <Progress percent={Math.min(100, Math.round(((order.amountPaid || 0) / order.price) * 100))} strokeColor={GOLD} format={(p) => `${p}% paid`} />
      )}

      <Card title="Pricing" extra={<PayTag status={order.paymentStatus || "unpaid"} />}>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item name="engagement" label="Billing">
            <Segmented
              options={[
                { value: "one-time", label: "One-time project" },
                { value: "monthly", label: "Monthly plan" },
              ]}
            />
          </Form.Item>
          <Form.Item name="type" label="Pricing model">
            <Segmented
              options={[
                { value: "fixed", label: "Fixed price (total cost)" },
                { value: "hourly", label: "Hourly rate" },
              ]}
            />
          </Form.Item>
          {type === "fixed" ? (
            <Form.Item
              name="fixedAmount"
              label={monthly ? "Monthly fee (USD, charged every month)" : "Total project cost (USD)"}
              rules={[{ required: true, message: monthly ? "Enter the monthly fee" : "Enter the total" }]}
            >
              <InputNumber min={0} precision={2} prefix="$" style={{ width: 240 }} size="large" />
            </Form.Item>
          ) : (
            <Space size="large" wrap align="end">
              <Form.Item name="hourlyRate" label="Hourly rate (USD)" rules={[{ required: true, message: "Enter the rate" }]}>
                <InputNumber min={0} precision={2} prefix="$" suffix="/h" style={{ width: 200 }} size="large" />
              </Form.Item>
              <Form.Item name="hours" label={monthly ? "Hours per month" : "Hours (estimated or worked)"} rules={[{ required: true, message: "Enter the hours" }]}>
                <InputNumber min={0} step={0.5} precision={2} suffix="h" style={{ width: 200 }} size="large" />
              </Form.Item>
              <Form.Item label={monthly ? "Per month" : "Total"}>
                <div style={{ fontSize: 22, fontWeight: 600, color: GOLD, lineHeight: "40px" }}>{money(preview)}</div>
              </Form.Item>
            </Space>
          )}
          <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
            {monthly
              ? "This is the fee for this month. Each new month starts with the same fee and its own payment and invoice."
              : "The client sees this price on their dashboard and can pay it online with Stripe (in full or in parts)."}
          </Text>
          <Space style={{ width: "100%", justifyContent: "space-between" }} wrap>
            <Form.Item name="notify" valuePropName="checked" noStyle>
              <Checkbox>Email the client when the price changes</Checkbox>
            </Form.Item>
            <Button type="primary" size="large" icon={<SaveOutlined />} loading={saving} onClick={save}>
              Save pricing
            </Button>
          </Space>
        </Form>
      </Card>

      <Card
        title="Payments"
        extra={
          <Button icon={<PlusOutlined />} onClick={() => setRecordOpen(true)}>
            Record manual payment
          </Button>
        }
        styles={{ body: { padding: 0 } }}
      >
        <Table
          rowKey="_id"
          size="middle"
          columns={columns}
          dataSource={payments}
          pagination={false}
          scroll={{ x: 640 }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No payments yet" /> }}
        />
      </Card>

      <RecordPaymentModal open={recordOpen} onClose={() => setRecordOpen(false)} onDone={onSaved} order={order} />
    </Space>
  );
}

/* ======================= Tab 4: History ======================= */
function RoundsList({ order, seriesOrders, onOpenOrder }) {
  const rounds = [...seriesOrders, order].sort((a, b) => (a.cycle || 1) - (b.cycle || 1));
  const monthly = order.engagement === "monthly";
  const billed = rounds.reduce((s, o) => s + (o.price || 0), 0);
  const paid = rounds.reduce((s, o) => s + (o.amountPaid || 0), 0);
  return (
    <Card
      title={<span><SyncOutlined /> {monthly ? "All months of this plan" : "All rounds of this project"} ({rounds.length})</span>}
      extra={<Text type="secondary">Billed {money(billed)} · Paid {money(paid)}</Text>}
      styles={{ body: { padding: 0 } }}
    >
      <Table
        rowKey="_id"
        size="middle"
        pagination={false}
        dataSource={[...rounds].reverse()}
        scroll={{ x: 720 }}
        rowClassName={(o) => (o._id === order._id ? "ant-table-row-selected" : "")}
        columns={[
          {
            title: monthly ? "Month" : "Round",
            key: "r",
            render: (_, o) => (
              <div>
                <Text strong>{roundLabel(o) || "Round 1"}</Text>
                <div style={{ fontSize: 12, color: "#888" }}>{o.orderNumber}</div>
              </div>
            ),
          },
          { title: monthly ? "Period" : "Started", key: "p", render: (_, o) => (monthly ? periodText(o) || fmtDate(o.createdAt) : fmtDate(o.createdAt)) },
          { title: "Status", key: "s", render: (_, o) => <div><StatusTag status={o.status} />{o.deliveredAt && <div style={{ fontSize: 12, color: "#1f9d55" }}>Delivered {fmtDate(o.deliveredAt)}</div>}</div> },
          { title: "Price", key: "m", render: (_, o) => <div>{money(o.price)}<div><PayTag status={o.paymentStatus || "unpaid"} /></div></div> },
          {
            title: "",
            key: "a",
            render: (_, o) =>
              o._id === order._id ? <Tag>Viewing</Tag> : <Button size="small" onClick={() => onOpenOrder(o._id)}>Open</Button>,
          },
        ]}
      />
    </Card>
  );
}

function HistoryTab({ order, seriesOrders, otherOrders, onOpenOrder }) {
  const dates = stepDates(order);
  const duration = order.deliveredAt ? daysBetween(order.createdAt, order.deliveredAt) : daysBetween(order.createdAt, new Date());

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card size="small">
        <Descriptions size="small" column={{ xs: 1, md: 3 }} colon={false} styles={{ label: { color: "#888" } }}>
          <Descriptions.Item label="Submitted">{fmtDateTime(order.createdAt)}</Descriptions.Item>
          <Descriptions.Item label="Work started">{fmtDate(dates["in-progress"] || order.startedAt)}</Descriptions.Item>
          <Descriptions.Item label={order.deliveredAt ? "Delivered" : "Open for"}>
            {order.deliveredAt ? `${fmtDate(order.deliveredAt)} (${plural(duration, "day")})` : plural(duration, "day")}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {(seriesOrders.length > 0 || order.engagement === "monthly") && (
        <RoundsList order={order} seriesOrders={seriesOrders} onOpenOrder={onOpenOrder} />
      )}

      <Card title={<span><HistoryOutlined /> {roundLabel(order) ? `${roundLabel(order)} timeline` : "This project"}</span>}>
        <OrderTimeline order={order} />
      </Card>

      <Card title={<span><ProjectOutlined /> Other projects of this client ({otherOrders.length})</span>}>
        {otherOrders.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No other projects" />
        ) : (
          <Collapse
            accordion
            items={otherOrders.map((o) => ({
              key: o._id,
              label: (
                <Space wrap size={8}>
                  <Text strong>{o.title}</Text>
                  <Text type="secondary">{o.orderNumber}</Text>
                  <RoundTag order={o} />
                  <StatusTag status={o.status} />
                </Space>
              ),
              extra: <Text type="secondary">{fmtDate(o.createdAt)}</Text>,
              children: (
                <>
                  <Descriptions size="small" column={{ xs: 1, md: 3 }} colon={false} styles={{ label: { color: "#888" } }} style={{ marginBottom: 12 }}>
                    <Descriptions.Item label="Service">{o.service?.name}</Descriptions.Item>
                    <Descriptions.Item label="Progress">{o.progress || 0}%</Descriptions.Item>
                    <Descriptions.Item label="Delivered">{fmtDate(o.deliveredAt)}</Descriptions.Item>
                    <Descriptions.Item label="Total">{money(o.price)}</Descriptions.Item>
                    <Descriptions.Item label="Paid">{money(o.amountPaid || 0)}</Descriptions.Item>
                    <Descriptions.Item label="Payment"><PayTag status={o.paymentStatus || "unpaid"} /></Descriptions.Item>
                  </Descriptions>
                  <OrderTimeline order={o} compact />
                  <Button size="small" style={{ marginTop: 8 }} onClick={() => onOpenOrder(o._id)}>Open this project</Button>
                </>
              ),
            }))}
          />
        )}
      </Card>
    </Space>
  );
}

/* ======================= Drawer ======================= */
export default function OrderManager({ orderId, onClose, onChanged }) {
  const { message } = App.useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("client");
  // The drawer can move between rounds / projects of the same client
  const [currentId, setCurrentId] = useState(orderId);
  useEffect(() => setCurrentId(orderId), [orderId]);

  const load = useCallback(async () => {
    if (!currentId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/client-orders/${currentId}`, { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not load the project");
      setData(json.data);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [currentId, message]);

  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  useEffect(() => setTab("client"), [orderId]);

  const openOrder = (id) => {
    if (!id) return;
    setCurrentId(String(id));
  };

  const refresh = () => {
    load();
    onChanged?.();
  };

  const order = data?.order;
  const allOrders = useMemo(
    () => (order ? [order, ...(data.seriesOrders || []), ...(data.otherOrders || [])] : []),
    [order, data]
  );
  const awaiting = (data?.payments || []).filter((p) => p.status === "review").length;
  const projectFiles = useProjectFiles(currentId);

  return (
    <Drawer
      open={!!orderId}
      onClose={onClose}
      width="min(1040px, 100vw)"
      destroyOnHidden
      closable={false}
      styles={{ header: { display: "none" }, body: { padding: 0, background: "#f7f6f3" } }}
    >
      {!order ? (
        <div style={{ padding: 32 }}>
          <Skeleton active paragraph={{ rows: 10 }} />
        </div>
      ) : (
        <>
          <div style={{ background: `linear-gradient(135deg, ${INK} 0%, #2a2117 100%)`, color: "#fff", padding: "22px 28px 18px", borderBottom: `3px solid ${GOLD}` }}>
            <Space style={{ width: "100%", justifyContent: "space-between" }} align="start" wrap>
              <div>
                <Space size={8} wrap>
                  <Text style={{ color: GOLD, fontWeight: 600, letterSpacing: 1 }}>{order.orderNumber}</Text>
                  <RoundTag order={order} dark />
                  <StatusTag status={order.status} />
                  <Tag color={PRIORITY[order.priority || "normal"].color}>{PRIORITY[order.priority || "normal"].label} priority</Tag>
                  <PayTag status={order.paymentStatus || "unpaid"} />
                </Space>
                <div style={{ fontSize: 22, fontWeight: 600, marginTop: 6 }}>{order.title}</div>
                <Text style={{ color: "rgba(255,255,255,0.6)" }}>
                  {order.service?.name} · {order.client?.name || "Deleted client"}
                  {order.assignedTo ? ` · Lead: ${order.assignedTo}` : ""}
                  {order.engagement === "monthly" && periodText(order) ? ` · ${periodText(order)}` : ""}
                </Text>
              </div>
              <Space>
                <Button ghost icon={<ReloadOutlined />} loading={loading} onClick={load} />
                <Button ghost onClick={onClose}>Close</Button>
              </Space>
            </Space>
            <Progress
              percent={order.progress || 0}
              strokeColor={{ from: GOLD, to: "#f3c979" }}
              trailColor="rgba(255,255,255,0.12)"
              status={order.status === "cancelled" ? "exception" : undefined}
              format={(p) => <span style={{ color: "#fff" }}>{p}%</span>}
              style={{ marginTop: 12, marginBottom: 0 }}
            />
          </div>

          <div style={{ padding: "4px 28px 28px" }}>
            <Tabs
              activeKey={tab}
              onChange={setTab}
              size="large"
              items={[
                { key: "client", label: <span><UserOutlined /> Client info</span>, children: <ClientTab order={order} allOrders={allOrders} /> },
                { key: "status", label: <span><ProjectOutlined /> Project status</span>, children: <StatusTab order={order} onSaved={refresh} onOpenOrder={openOrder} /> },
                {
                  key: "price",
                  label: (
                    <span>
                      <DollarOutlined /> Price & payments {awaiting > 0 && <Tag color="gold" style={{ marginInlineStart: 4 }}>{awaiting}</Tag>}
                    </span>
                  ),
                  children: <PriceTab order={order} payments={data.payments || []} onSaved={refresh} />,
                },
                {
                  key: "files",
                  label: (
                    <span>
                      <PaperClipOutlined /> Files {projectFiles.files.length > 0 && <Tag style={{ marginInlineStart: 4 }}>{projectFiles.files.length}</Tag>}
                    </span>
                  ),
                  children: (
                    <FilesTab
                      order={order}
                      files={projectFiles.files}
                      limits={projectFiles.limits}
                      loading={projectFiles.loading}
                      reload={projectFiles.reload}
                      onChanged={load}
                    />
                  ),
                },
                { key: "history", label: <span><HistoryOutlined /> History</span>, children: (
                    <HistoryTab order={order} seriesOrders={data.seriesOrders || []} otherOrders={data.otherOrders || []} onOpenOrder={openOrder} />
                  ),
                },
              ]}
            />
          </div>
        </>
      )}
    </Drawer>
  );
}
