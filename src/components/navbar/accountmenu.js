"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiUser, FiGrid, FiPlus, FiLogOut, FiLogIn, FiUserPlus } from "react-icons/fi";
import { useClientSession, useSessionActions, initials } from "@/components/account/session";
import styles from "../../styles/accountmenu.module.css";

/** Avatar button + dropdown in the desktop navbar. */
export default function AccountMenu() {
  const router = useRouter();
  const { data: client } = useClientSession();
  const { logout } = useSessionActions();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  const handleLogout = async () => {
    close();
    await logout();
    router.push("/");
  };

  return (
    <div className={styles.wrap} ref={ref}>
      <button
        className={`${styles.avatarBtn} ${client ? styles.avatarIn : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={client ? "Account menu" : "Log in or sign up"}
        aria-expanded={open}
      >
        {client ? initials(client.name) : <FiUser size={17} />}
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          {client ? (
            <>
              <div className={styles.head}>
                <span className={styles.headAvatar}>{initials(client.name)}</span>
                <div className={styles.headText}>
                  <strong>{client.name}</strong>
                  <span>{client.email}</span>
                </div>
              </div>
              <Link href="/account" prefetch={false} className={styles.item} onClick={close}>
                <FiGrid /> My Dashboard
              </Link>
              <Link href="/account?tab=new" className={styles.item} onClick={close}>
                <FiPlus /> Start a New Project
              </Link>
              <button className={`${styles.item} ${styles.logout}`} onClick={handleLogout}>
                <FiLogOut /> Log out
              </button>
            </>
          ) : (
            <>
              <div className={styles.guest}>
                <strong>Client Portal</strong>
                <span>Log in to order services and track your projects.</span>
              </div>
              <Link href="/account/login" className={styles.primary} onClick={close}>
                <FiLogIn /> Log in
              </Link>
              <Link href="/account/signup" className={styles.secondary} onClick={close}>
                <FiUserPlus /> Create an account
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Account links for the mobile drawer. */
export function DrawerAccountLinks({ onNavigate }) {
  const router = useRouter();
  const { data: client } = useClientSession();
  const { logout } = useSessionActions();

  if (client) {
    return (
      <div className={styles.drawerBox}>
        <div className={styles.head}>
          <span className={styles.headAvatar}>{initials(client.name)}</span>
          <div className={styles.headText}>
            <strong>{client.name}</strong>
            <span>{client.email}</span>
          </div>
        </div>
        <div className={styles.drawerRow}>
          <Link href="/account" prefetch={false} onClick={onNavigate} className={styles.primary}>
            <FiGrid /> Dashboard
          </Link>
          <button
            className={styles.secondary}
            onClick={async () => {
              onNavigate?.();
              await logout();
              router.push("/");
            }}
          >
            <FiLogOut /> Log out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.drawerRow}>
      <Link href="/account/login" onClick={onNavigate} className={styles.secondary}>
        <FiLogIn /> Log in
      </Link>
      <Link href="/account/signup" onClick={onNavigate} className={styles.primary}>
        <FiUserPlus /> Sign up
      </Link>
    </div>
  );
}
