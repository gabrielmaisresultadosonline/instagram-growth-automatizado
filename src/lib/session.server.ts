import { scryptSync, timingSafeEqual } from "node:crypto";

import { useSession } from "@tanstack/react-start/server";

import { query } from "./db.server";

type AdminSession = { adminId?: string; email?: string };

function sessionConfig() {
  const password = process.env["SESSION_SECRET"];
  if (!password || password.length < 32) throw new Error("SESSION_SECRET não configurada");
  return {
    password,
    name: "acessar-admin",
    maxAge: 60 * 60 * 24 * 7,
    cookie: { sameSite: "none" as const, secure: true, httpOnly: true, path: "/" },
  };
}

export async function adminSession() {
  return useSession<AdminSession>(sessionConfig());
}

export async function currentAdmin(): Promise<{ id: string; email: string } | null> {
  const session = await adminSession();
  const { adminId, email } = session.data;
  return adminId && email ? { id: adminId, email } : null;
}

export async function requireAdmin(): Promise<{ id: string; email: string }> {
  const admin = await currentAdmin();
  if (!admin) throw new Error("Unauthorized");
  return admin;
}

/** Formato gravado por scripts/create-admin.mjs: scrypt$<salt hex>$<hash hex> */
export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, Buffer.from(salt, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function loginAdmin(email: string, password: string): Promise<boolean> {
  const rows = await query<{ id: string; email: string; password_hash: string }>(
    "SELECT id, email, password_hash FROM admins WHERE email = $1",
    [email.trim().toLowerCase()],
  );
  const admin = rows[0];
  if (!admin || !verifyPassword(password, admin.password_hash)) return false;
  const session = await adminSession();
  await session.update({ adminId: admin.id, email: admin.email });
  return true;
}
