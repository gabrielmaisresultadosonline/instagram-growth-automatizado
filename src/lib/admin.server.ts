import { query } from "./db.server";
import { sendPurchaseEvent, type PurchaseLead } from "./meta.server";
import type { LeadStatus } from "./plans";

export type AdminLead = {
  id: string;
  instagram: string;
  fullName: string | null;
  whatsapp: string | null;
  planId: string | null;
  amountCents: number | null;
  status: LeadStatus;
  captureMethod: string | null;
  receiptUrl: string | null;
  createdAt: string;
  paidAt: string | null;
  activatedAt: string | null;
};

export const PAGE_SIZE = 50;

export async function listLeads(input: { status: LeadStatus | "todos"; q: string; page: number }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (input.status !== "todos") {
    params.push(input.status);
    where.push(`status = $${params.length}`);
  }
  if (input.q) {
    params.push(`%${input.q.replace(/[%_\\]/g, "\\$&")}%`);
    const p = `$${params.length}`;
    where.push(`(instagram ILIKE ${p} OR full_name ILIKE ${p} OR whatsapp ILIKE ${p})`);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const totalRows = await query<{ n: string }>(`SELECT count(*) AS n FROM leads ${clause}`, params);
  const rows = await query<{
    id: string; instagram: string; full_name: string | null; whatsapp: string | null;
    plan_id: string | null; amount_cents: number | null; status: LeadStatus;
    capture_method: string | null; receipt_url: string | null;
    created_at: Date; paid_at: Date | null; activated_at: Date | null;
  }>(
    `SELECT id, instagram, full_name, whatsapp, plan_id, amount_cents, status, capture_method,
            receipt_url, created_at, paid_at, activated_at
     FROM leads ${clause}
     ORDER BY created_at DESC
     LIMIT ${PAGE_SIZE} OFFSET ${(input.page - 1) * PAGE_SIZE}`,
    params,
  );
  const leads: AdminLead[] = rows.map((r) => ({
    id: r.id,
    instagram: r.instagram,
    fullName: r.full_name,
    whatsapp: r.whatsapp,
    planId: r.plan_id,
    amountCents: r.amount_cents,
    status: r.status,
    captureMethod: r.capture_method,
    receiptUrl: r.receipt_url,
    createdAt: r.created_at.toISOString(),
    paidAt: r.paid_at?.toISOString() ?? null,
    activatedAt: r.activated_at?.toISOString() ?? null,
  }));
  return { leads, total: Number(totalRows[0]?.n ?? 0), pageSize: PAGE_SIZE };
}

export async function leadStats() {
  const rows = await query<{ status: LeadStatus; n: string; revenue: string | null }>(
    `SELECT status, count(*) AS n,
            sum(amount_cents) FILTER (WHERE status IN ('pago', 'ativado')) AS revenue
     FROM leads GROUP BY status`,
  );
  const stats = { cadastro: 0, aguardando: 0, pago: 0, ativado: 0, total: 0, revenueCents: 0 };
  for (const r of rows) {
    stats[r.status] = Number(r.n);
    stats.total += Number(r.n);
    stats.revenueCents += Number(r.revenue ?? 0);
  }
  return stats;
}

export async function setLeadStatus(id: string, action: "ativar" | "desativar" | "marcar-pago") {
  if (action === "ativar") {
    await query(
      `UPDATE leads SET status = 'ativado', activated_at = now(), updated_at = now()
       WHERE id = $1 AND status = 'pago'`,
      [id],
    );
  } else if (action === "desativar") {
    await query(
      `UPDATE leads SET status = 'pago', activated_at = NULL, updated_at = now()
       WHERE id = $1 AND status = 'ativado'`,
      [id],
    );
  } else {
    const updated = await query<PurchaseLead>(
      `UPDATE leads SET status = 'pago', paid_at = now(), updated_at = now()
       WHERE id = $1 AND status IN ('cadastro', 'aguardando') RETURNING *`,
      [id],
    );
    // Pagamento confirmado à mão também conta como compra, quando há plano escolhido.
    if (updated[0]?.amount_cents) void sendPurchaseEvent(updated[0]);
  }
}

export async function deleteLead(id: string) {
  await query("DELETE FROM leads WHERE id = $1", [id]);
}
