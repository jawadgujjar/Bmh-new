"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { App, Spin } from "antd";
import { FiLayers, FiClock, FiActivity, FiCheckCircle, FiPlus, FiFolder, FiUser, FiLogOut, FiCreditCard, FiPaperclip } from "react-icons/fi";
import PortalTheme from "@/components/account/theme";
import Projects from "@/components/account/projects";
import NewOrder from "@/components/account/neworder";
import Profile from "@/components/account/profile";
import Documents from "@/components/account/documents";
import { PaymentsTab, openBalance } from "@/components/account/billing";
import { money } from "@/components/account/status";
import { useClientSession, useSessionActions } from "@/components/account/session";
import useIdleLogout from "@/components/account/useIdleLogout";
import styles from "@/styles/account/account.module.css";

const TABS = [
  { key: "projects", label: "My Projects", short: "Projects", icon: <FiFolder /> },
  { key: "files", label: "Files & Documents", short: "Files", icon: <FiPaperclip /> },
  { key: "payments", label: "Payments & Invoices", short: "Payments", icon: <FiCreditCard /> },
  { key: "new", label: "New Project", short: "New", icon: <FiPlus /> },
  { key: "profile", label: "Profile & Security", short: "Profile", icon: <FiUser /> },
];

function Dashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: client, isLoading } = useClientSession();
  const { logout } = useSessionActions();
  const [tab, setTab] = useState("projects");
  const [openProject, setOpenProject] = useState(null);
  const { message } = App.useApp();

  const ordersQuery = useQuery({
    queryKey: ["clientOrders"],
    enabled: !!client,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const res = await fetch("/api/client/orders", { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        router.replace("/account/login");
        return [];
      }
      const json = await res.json();
      return json.data || [];
    },
  });

  const paymentsQuery = useQuery({
    queryKey: ["clientPayments"],
    enabled: !!client,
    refetchOnWindowFocus: true,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const res = await fetch("/api/client/payments", { cache: "no-store" });
      if (!res.ok) return [];
      const json = await res.json();
      return json.data || [];
    },
  });

  const filesQuery = useQuery({
    queryKey: ["clientFiles"],
    enabled: !!client,
    refetchOnWindowFocus: true,
    staleTime: 30 * 1000,
    queryFn: async () => {
      const res = await fetch("/api/client/files", { cache: "no-store" });
      if (!res.ok) return { data: [], limits: null };
      return res.json();
    },
  });
  const files = filesQuery.data?.data || [];
  const fileLimits = filesQuery.data?.limits;
  const refreshFiles = async () => {
    await Promise.all([filesQuery.refetch(), ordersQuery.refetch()]);
  };

  // Deep link from the navbar menu / emails: /account?tab=new
  useEffect(() => {
    const t = searchParams.get("tab");
    if (TABS.some((x) => x.key === t)) setTab(t);
  }, [searchParams]);

  // Back from Stripe Checkout: record the payment straight away, then clean the URL
  useEffect(() => {
    if (!client) return;
    const result = searchParams.get("checkout");
    if (!result) return;
    const sessionId = searchParams.get("session_id");
    window.history.replaceState(null, "", "/account?tab=payments");

    if (result === "cancelled") {
      message.info("Payment cancelled. You haven't been charged.");
      return;
    }
    if (result === "success" && sessionId) {
      fetch("/api/client/payments/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId }),
      })
        .then((r) => r.json())
        .then((json) => {
          if (json.success && ["review", "paid"].includes(json.data?.status)) {
            message.success(`Thank you! Your payment of ${money(json.data.amount)} was received. We'll verify it shortly.`, 6);
          } else {
            message.info("Your payment is processing. It will appear here in a moment.", 6);
          }
        })
        .catch(() => {})
        .finally(() => {
          ordersQuery.refetch();
          paymentsQuery.refetch();
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  useEffect(() => {
    if (!isLoading && !client) router.replace("/account/login");
  }, [isLoading, client, router]);

  // 30 minutes without activity: log out (closing the browser already does)
  useIdleLogout(!!client, async () => {
    await logout();
    router.replace("/account/login?expired=1");
  });

  if (isLoading || !client) {
    return (
      <div className={styles.loadingScreen}>
        <Spin size="large" />
      </div>
    );
  }

  const orders = ordersQuery.data || [];
  // Monthly plans / repeat rounds count once (their latest round)
  const latestRounds = orders.filter((o) => !o.nextOrder);
  const count = (fn) => latestRounds.filter(fn).length;
  const stats = [
    { label: "Total projects", value: latestRounds.length, icon: <FiLayers size={18} />, accent: "#ffa500" },
    { label: "Pending review", value: count((o) => o.status === "pending"), icon: <FiClock size={18} />, accent: "#f5b74f" },
    { label: "In progress", value: count((o) => ["in-progress", "in-review", "on-hold"].includes(o.status)), icon: <FiActivity size={18} />, accent: "#4ea8ff" },
    { label: "Delivered", value: count((o) => o.status === "delivered"), icon: <FiCheckCircle size={18} />, accent: "#3ddc97" },
    {
      label: "Balance due",
      value: money(orders.reduce((s, o) => s + (o.status === "cancelled" ? 0 : openBalance(o) || 0), 0)),
      icon: <FiCreditCard size={18} />,
      accent: "#ff8c00",
    },
  ];

  const handleLogout = async () => {
    await logout();
    router.replace("/account/login");
  };

  return (
    <div className={styles.dash}>
      <header className={styles.dashHeader}>
        <div>
          <span className={styles.eyebrow}>Client Portal</span>
          <h1>
            Welcome back, <span className={styles.gradientText}>{client.name.split(" ")[0]}</span>
          </h1>
          <p>Track your projects, start something new and manage your account.</p>
        </div>
        <div className={styles.headerActions}>
          <button className={styles.ghostBtn} onClick={handleLogout}>
            <FiLogOut /> Log out
          </button>
          <button className={styles.primaryBtn} onClick={() => setTab("new")}>
            <FiPlus /> New project
          </button>
        </div>
      </header>

      <div className={styles.stats}>
        {stats.map((s) => (
          <div key={s.label} className={styles.statCard} style={{ "--accent": `${s.accent}40`, "--accent-solid": s.accent }}>
            <div className={styles.statIcon}>{s.icon}</div>
            <div className={styles.statValue}>{ordersQuery.isLoading ? "–" : s.value}</div>
            <div className={styles.statLabel}>{s.label}</div>
          </div>
        ))}
      </div>

      <nav className={styles.tabs}>
        {TABS.map((t) => (
          <button
            key={t.key}
            className={`${styles.tab} ${tab === t.key ? styles.tabActive : ""}`}
            onClick={() => setTab(t.key)}
          >
            {t.icon} <span className={styles.tabLabel}>{t.label}</span>
            <span className={styles.tabShort}>{t.short}</span>
          </button>
        ))}
      </nav>

      {tab === "projects" &&
        (ordersQuery.isLoading ? (
          <div className={styles.loadingScreen}>
            <Spin />
          </div>
        ) : (
          <Projects
            orders={orders}
            onNew={() => setTab("new")}
            openId={openProject}
            onOpenChange={setOpenProject}
            onChanged={() => ordersQuery.refetch()}
            files={files}
            fileLimits={fileLimits}
            filesLoading={filesQuery.isLoading}
            onFilesChanged={refreshFiles}
          />
        ))}
      {tab === "files" && (
        <Documents
          orders={orders}
          files={files}
          limits={fileLimits}
          loading={filesQuery.isLoading || ordersQuery.isLoading}
          onChanged={refreshFiles}
        />
      )}
      {tab === "payments" && (
        <PaymentsTab
          payments={paymentsQuery.data || []}
          loading={paymentsQuery.isLoading || ordersQuery.isLoading}
          orders={orders}
          onOpenProject={(id) => {
            setTab("projects");
            setOpenProject(id);
          }}
        />
      )}
      {tab === "new" && (
        <NewOrder
          onCreated={() => {
            ordersQuery.refetch();
            setTab("projects");
          }}
        />
      )}
      {tab === "profile" && <Profile client={client} />}
    </div>
  );
}

export default function AccountPage() {
  return (
    <PortalTheme>
      <section className={styles.page}>
        <Suspense fallback={null}>
          <Dashboard />
        </Suspense>
      </section>
    </PortalTheme>
  );
}
