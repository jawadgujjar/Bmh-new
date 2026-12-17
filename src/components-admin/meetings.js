"use client";

import { useEffect, useMemo, useState } from "react";
import { App, Button, Card, Checkbox, Col, Input, Modal, Row, Segmented, Select, Space, Statistic, Table, Tag, Tooltip, Typography } from "antd";
import { CheckOutlined, CloseOutlined, CopyOutlined, ReloadOutlined, VideoCameraOutlined } from "@ant-design/icons";
import { AdminTheme, INK, GOLD } from "./orders/meta";
import { ADMIN_TIME_ZONE, ADMIN_ZONES, countryFlag, countryName, formatInZone, zoneAbbr, zoneCity } from "@/lib/meetingTime";

const { Text } = Typography;

const STATUS = {
  scheduled: { label: "New", color: "blue" },
  accepted: { label: "Accepted", color: "green" },
  rejected: { label: "Rejected", color: "red" },
};
const ZONE_KEY = "bmhMeetingsZone";
const DAY = 86_400_000;

/** "Today" / "Tomorrow" / "in 3 days" / "Past" for a meeting start. */
function whenTag(start, tz) {
  const now = Date.now();
  const t = new Date(start).getTime();
  if (t + 30 * 60_000 < now) return <Tag>Past</Tag>;
  if (t <= now) return <Tag color="volcano">Happening now</Tag>;
  const day = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: tz });
  const days = Math.round((new Date(day(t)) - new Date(day(now))) / DAY);
  if (days === 0) return <Tag color="orange">Today</Tag>;
  if (days === 1) return <Tag color="gold">Tomorrow</Tag>;
  return <Tag color="geekblue">in {days} days</Tag>;
}

function DecisionModal({ meeting, action, onClose, onDone }) {
  const { message } = App.useApp();
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [saving, setSaving] = useState(false);
  const reject = action === "reject";

  useEffect(() => {
    setNote("");
    setNotify(true);
  }, [meeting, action]);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/meetings/${meeting._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note, notify }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Could not update the meeting");
      message.success(reject ? "Meeting rejected" : "Meeting accepted");
      if (json.warning) message.warning(json.warning, 8);
      onDone();
      onClose();
    } catch (err) {
      message.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!meeting}
      title={reject ? "Reject this meeting?" : "Accept this meeting?"}
      okText={reject ? "Reject meeting" : "Accept meeting"}
      okButtonProps={{ danger: reject, loading: saving }}
      onOk={submit}
      onCancel={onClose}
      destroyOnHidden
    >
      {meeting && (
        <Space direction="vertical" style={{ width: "100%" }} size={12}>
          <div>
            <Text strong>{meeting.name}</Text> <Text type="secondary">({meeting.email})</Text>
            <div>
              {formatInZone(meeting.startTime, ADMIN_TIME_ZONE)} {zoneAbbr(meeting.startTime, ADMIN_TIME_ZONE)}
            </div>
          </div>
          {reject && (
            <Text type="secondary">
              The Google Calendar event and its Meet link will be removed.
            </Text>
          )}
          <Input.TextArea
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={reject ? "Reason (optional, shown to the client)" : "Message to the client (optional)"}
          />
          <Checkbox checked={notify} onChange={(e) => setNotify(e.target.checked)}>
            Email the client
          </Checkbox>
        </Space>
      )}
    </Modal>
  );
}

function Meetings() {
  const { message } = App.useApp();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("upcoming");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [zone, setZone] = useState(ADMIN_TIME_ZONE);
  const [decision, setDecision] = useState({ meeting: null, action: null });

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/meetings", { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Failed to load meetings");
      setData(json.data);
    } catch (err) {
      message.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const saved = localStorage.getItem(ZONE_KEY);
    if (saved && ADMIN_ZONES.some((z) => z.value === saved)) setZone(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changeZone = (z) => {
    setZone(z);
    localStorage.setItem(ZONE_KEY, z);
  };

  const isPast = (m) => new Date(m.startTime).getTime() + 30 * 60_000 < Date.now();

  const stats = useMemo(() => {
    const today = new Date().toLocaleDateString("en-CA", { timeZone: zone });
    const upcoming = data.filter((m) => !isPast(m) && m.status !== "rejected");
    return {
      upcoming: upcoming.length,
      today: upcoming.filter((m) => new Date(m.startTime).toLocaleDateString("en-CA", { timeZone: zone }) === today).length,
      awaiting: upcoming.filter((m) => m.status === "scheduled").length,
      total: data.length,
    };
  }, [data, zone]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = data.filter((m) => {
      if (view === "upcoming" && isPast(m)) return false;
      if (view === "past" && !isPast(m)) return false;
      if (status !== "all" && m.status !== status) return false;
      if (q && ![m.name, m.email, countryName(m.country), m.timeZone].join(" ").toLowerCase().includes(q)) return false;
      return true;
    });
    // Upcoming: soonest first. Past / all: latest first.
    return rows.sort((a, b) =>
      view === "upcoming" ? new Date(a.startTime) - new Date(b.startTime) : new Date(b.startTime) - new Date(a.startTime)
    );
  }, [data, view, status, search]);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success("Meet link copied");
    } catch {
      message.error("Could not copy");
    }
  };

  const columns = [
    {
      title: "Client",
      key: "client",
      render: (_, m) => (
        <div>
          <Text strong>{m.name}</Text>
          <div>
            <a href={`mailto:${m.email}`} style={{ fontSize: 12 }}>{m.email}</a>
          </div>
        </div>
      ),
    },
    {
      title: "Country",
      key: "country",
      width: 170,
      render: (_, m) =>
        m.country ? (
          <span>
            <span style={{ fontSize: 18, marginRight: 6 }}>{countryFlag(m.country)}</span>
            {countryName(m.country)}
          </span>
        ) : (
          <Text type="secondary">Unknown</Text>
        ),
    },
    {
      title: `Meeting time (${zoneAbbr(new Date(), zone)})`,
      key: "time",
      sorter: (a, b) => new Date(a.startTime) - new Date(b.startTime),
      render: (_, m) => (
        <div>
          <Text strong>
            {formatInZone(m.startTime, zone)} {zoneAbbr(m.startTime, zone)}
          </Text>{" "}
          {m.status !== "rejected" && whenTag(m.startTime, zone)}
          {m.timeZone && m.timeZone !== zone && (
            <div style={{ fontSize: 12, color: "#888" }}>
              Client&apos;s time: {formatInZone(m.startTime, m.timeZone)} {zoneAbbr(m.startTime, m.timeZone)} ({zoneCity(m.timeZone)})
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Meeting link",
      key: "link",
      width: 150,
      render: (_, m) =>
        m.meetLink && m.status !== "rejected" ? (
          <Space size={4}>
            <Button size="small" type="primary" icon={<VideoCameraOutlined />} href={m.meetLink} target="_blank" rel="noopener noreferrer">
              Join
            </Button>
            <Tooltip title="Copy link">
              <Button size="small" icon={<CopyOutlined />} onClick={() => copy(m.meetLink)} />
            </Tooltip>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Status",
      key: "status",
      width: 120,
      render: (_, m) => (
        <Tooltip title={m.decidedAt ? `${STATUS[m.status]?.label} by ${m.decidedBy || "admin"}${m.adminNote ? `: ${m.adminNote}` : ""}` : undefined}>
          <Tag color={STATUS[m.status]?.color}>{STATUS[m.status]?.label || m.status}</Tag>
        </Tooltip>
      ),
    },
    {
      title: "Booked on",
      key: "createdAt",
      width: 150,
      render: (_, m) => <Text type="secondary" style={{ fontSize: 12 }}>{formatInZone(m.createdAt, zone)}</Text>,
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 190,
      render: (_, m) =>
        m.status === "rejected" ? (
          <Text type="secondary">—</Text>
        ) : (
          <Space size={6}>
            {m.status !== "accepted" && (
              <Button size="small" icon={<CheckOutlined />} style={{ color: "#1f9d55", borderColor: "#1f9d55" }} onClick={() => setDecision({ meeting: m, action: "accept" })}>
                Accept
              </Button>
            )}
            <Button size="small" danger icon={<CloseOutlined />} onClick={() => setDecision({ meeting: m, action: "reject" })}>
              Reject
            </Button>
          </Space>
        ),
    },
  ];

  return (
    <div style={{ padding: 20 }}>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 20 }} wrap>
        <div>
          <h2 style={{ margin: 0, color: INK }}>Meetings</h2>
          <Text type="secondary">Free consultations booked from the website. Accept or reject each one.</Text>
        </div>
        <Space wrap>
          <Text type="secondary">Show times in</Text>
          <Select value={zone} onChange={changeZone} options={ADMIN_ZONES} style={{ width: 220 }} />
          <Button icon={<ReloadOutlined />} onClick={fetchData}>Refresh</Button>
        </Space>
      </Space>

      <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
        <Col xs={12} md={6}>
          <Card hoverable onClick={() => { setView("upcoming"); setStatus("scheduled"); }} style={stats.awaiting ? { borderColor: GOLD } : undefined}>
            <Statistic title="Awaiting your answer" value={stats.awaiting} valueStyle={{ color: stats.awaiting ? "#d48806" : INK }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="Today" value={stats.today} valueStyle={{ color: stats.today ? "#e8730c" : INK }} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card hoverable onClick={() => { setView("upcoming"); setStatus("all"); }}>
            <Statistic title="Upcoming" value={stats.upcoming} valueStyle={{ color: "#1677ff" }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card><Statistic title="All meetings" value={stats.total} valueStyle={{ color: INK }} /></Card>
        </Col>
      </Row>

      <Space style={{ marginBottom: 16 }} wrap>
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "upcoming", label: "Upcoming" },
            { value: "past", label: "Past" },
            { value: "all", label: "All" },
          ]}
        />
        <Select
          value={status}
          onChange={setStatus}
          style={{ width: 170 }}
          options={[{ value: "all", label: "All statuses" }, ...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))]}
        />
        <Input.Search placeholder="Search name, email, country…" allowClear onChange={(e) => setSearch(e.target.value)} style={{ width: 280 }} />
      </Space>

      <Table
        rowKey="_id"
        columns={columns}
        dataSource={filtered}
        loading={loading}
        scroll={{ x: 1150 }}
        style={{ background: "#fff", borderRadius: 10 }}
        locale={{ emptyText: view === "upcoming" ? "No upcoming meetings" : "No meetings" }}
        footer={() => (
          <Text type="secondary">
            {filtered.length} meeting{filtered.length === 1 ? "" : "s"} · Times shown in {ADMIN_ZONES.find((z) => z.value === zone)?.label || zone}
          </Text>
        )}
      />

      <DecisionModal
        meeting={decision.meeting}
        action={decision.action}
        onClose={() => setDecision({ meeting: null, action: null })}
        onDone={fetchData}
      />
    </div>
  );
}

export default function MeetingsAdmin() {
  return (
    <AdminTheme>
      <Meetings />
    </AdminTheme>
  );
}
