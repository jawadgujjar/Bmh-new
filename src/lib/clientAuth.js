import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import dbConnect from "@/lib/mongodb";
import Client from "@/models/client";
import { IDLE_MINUTES, MAX_SESSION_MS, sessionTooOld } from "@/lib/clientSessionPolicy";

/* ============================================================
   Client-portal sessions
   ------------------------------------------------------------
   Separate cookie AND a separate signing key from the staff
   `token`, so a customer JWT can never pass the admin checks.
   ============================================================ */
export const CLIENT_COOKIE = "client_token";

/** Signing key for client JWTs (also used by middleware via jose). */
export function clientJwtKey() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET not defined");
  return `${process.env.JWT_SECRET}.client-portal`;
}

/**
 * Signs the client in (or renews the session). The token lives for the idle
 * window only and is renewed while the client is active; `auth` is the login
 * time, kept on renewal so the 12-hour limit can't be extended.
 * The cookie has no maxAge, so the browser deletes it when it is closed.
 */
export function setClientSession(response, client, { loginAt } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const auth = loginAt || now;
  // Never let a renewed token outlive the absolute limit
  const secondsLeft = Math.floor((auth * 1000 + MAX_SESSION_MS - Date.now()) / 1000);
  const ttl = Math.max(60, Math.min(IDLE_MINUTES * 60, secondsLeft));
  const token = jwt.sign(
    { sub: String(client._id), tv: client.tokenVersion || 0, typ: "client", auth },
    clientJwtKey(),
    { algorithm: "HS256", expiresIn: ttl }
  );
  response.cookies.set(CLIENT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
  return response;
}

export function clearClientSession(response) {
  response.cookies.set(CLIENT_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}

/**
 * If a temporary block has run out, lift it. Returns true when the client
 * is (still) blocked.
 */
export async function isBlocked(client) {
  if (client.status !== "blocked") return false;
  if (client.blockedUntil && new Date(client.blockedUntil) <= new Date()) {
    await Client.updateOne(
      { _id: client._id },
      { $set: { status: "active", blockedUntil: null, blockReason: "" } }
    );
    client.status = "active";
    return false;
  }
  return true;
}

export function blockedMessage(client) {
  if (client.blockedUntil) {
    const until = new Date(client.blockedUntil).toLocaleString("en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
    return `Your account is temporarily suspended until ${until}. Please contact support if you think this is a mistake.`;
  }
  return "Your account has been suspended. Please contact support for help.";
}

/**
 * Guard for client API routes. Verifies the cookie, re-checks the account
 * in the database (blocked / session revoked) on every request.
 *
 *   const auth = await requireClient(req);
 *   if (!auth.ok) return auth.response;
 *   auth.client  // mongoose document (without password)
 */
export async function requireClient(req) {
  const unauthorized = () => ({
    ok: false,
    response: clearClientSession(
      NextResponse.json({ success: false, error: "Please log in to continue." }, { status: 401 })
    ),
  });

  let payload;
  try {
    const token = req?.cookies?.get?.(CLIENT_COOKIE)?.value;
    if (!token) return unauthorized();
    payload = jwt.verify(token, clientJwtKey(), { algorithms: ["HS256"] });
  } catch {
    return unauthorized();
  }
  if (payload?.typ !== "client" || !payload.sub) return unauthorized();
  // Past the 12-hour limit, or a long-lived token from before these rules
  if (sessionTooOld(payload)) return unauthorized();

  await dbConnect();
  const client = await Client.findById(payload.sub);
  if (!client || (client.tokenVersion || 0) !== payload.tv) return unauthorized();

  if (await isBlocked(client)) {
    return {
      ok: false,
      response: clearClientSession(
        NextResponse.json({ success: false, error: blockedMessage(client), blocked: true }, { status: 403 })
      ),
    };
  }

  return { ok: true, client, session: payload };
}

/** Shape sent to the browser — never includes password / reset fields. */
export function publicClient(client) {
  return {
    id: String(client._id),
    name: client.name,
    email: client.email,
    phone: client.phone || "",
    company: client.company || "",
    createdAt: client.createdAt,
  };
}

/** At least 8 chars with a letter and a number. Returns an error string or "". */
export function passwordProblem(password) {
  if (typeof password !== "string" || password.length < 8) return "Password must be at least 8 characters.";
  if (password.length > 128) return "Password is too long.";
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "Password must contain letters and numbers.";
  return "";
}

export const isObjectId = (id) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
