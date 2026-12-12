// Cria ou atualiza o acesso do administrador.
// Uso: DATABASE_URL=... ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/create-admin.mjs
import { randomBytes, scryptSync } from "node:crypto";

import pg from "pg";

const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? "";
if (!process.env.DATABASE_URL || !email || password.length < 6) {
  console.error("Informe DATABASE_URL, ADMIN_EMAIL e ADMIN_PASSWORD (mínimo 6 caracteres).");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = scryptSync(password, salt, 64);
const stored = `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(
  `INSERT INTO admins (email, password_hash) VALUES ($1, $2)
   ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
  [email, stored],
);
await client.end();
console.log(`Administrador ${email} configurado.`);
