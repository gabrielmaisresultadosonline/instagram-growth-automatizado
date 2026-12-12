import { randomBytes } from "node:crypto";

import { query } from "./db.server";
import { checkPayment, createCheckoutLink } from "./infinitepay.server";
import { sendPurchaseEvent } from "./meta.server";
import { getPlan, isPaymentValid, type LeadStatus } from "./plans";

type LeadRow = {
  id: string;
  instagram: string;
  full_name: string | null;
  whatsapp: string | null;
  plan_id: string | null;
  status: LeadStatus;
  order_nsu: string | null;
  checkout_url: string | null;
  invoice_slug: string | null;
  transaction_nsu: string | null;
  amount_cents: number | null;
  fbp: string | null;
  fbc: string | null;
  client_ip: string | null;
  user_agent: string | null;
};

export type Tracking = {
  fbp: string | null;
  fbc: string | null;
  clientIp: string | null;
  userAgent: string | null;
};

export async function createLead(instagram: string): Promise<string> {
  const rows = await query<{ id: string }>(
    "INSERT INTO leads (instagram) VALUES ($1) RETURNING id",
    [instagram],
  );
  const row = rows[0];
  if (!row) throw new Error("Falha ao salvar cadastro");
  return row.id;
}

/** Só altera cadastros que ainda não foram pagos. */
export async function updateLeadField(
  id: string,
  field: "instagram" | "full_name" | "whatsapp",
  value: string,
): Promise<boolean> {
  const rows = await query(
    `UPDATE leads SET ${field} = $2, updated_at = now()
     WHERE id = $1 AND status IN ('cadastro', 'aguardando') RETURNING id`,
    [id, value],
  );
  return rows.length > 0;
}

export async function startCheckout(
  id: string,
  planId: string,
  tracking: Tracking,
): Promise<{ url: string } | { alreadyPaid: true; orderNsu: string } | { error: string }> {
  const plan = getPlan(planId);
  if (!plan) return { error: "Plano inválido" };
  const rows = await query<LeadRow>("SELECT * FROM leads WHERE id = $1", [id]);
  const lead = rows[0];
  if (!lead) return { error: "Cadastro não encontrado. Comece novamente." };
  if ((lead.status === "pago" || lead.status === "ativado") && lead.order_nsu) {
    return { alreadyPaid: true, orderNsu: lead.order_nsu };
  }
  if (!lead.full_name || !lead.whatsapp) return { error: "Complete seu cadastro antes de pagar." };

  const orderNsu = randomBytes(16).toString("hex");
  const url = await createCheckoutLink({
    orderNsu,
    description: `${plan.name} - @${lead.instagram}`,
    priceCents: plan.priceCents,
    customerName: lead.full_name,
    customerPhone: lead.whatsapp,
  });
  await query(
    `UPDATE leads SET plan_id = $2, amount_cents = $3, order_nsu = $4, checkout_url = $5,
       status = 'aguardando', fbp = $6, fbc = $7, client_ip = $8, user_agent = $9,
       updated_at = now()
     WHERE id = $1`,
    [
      id, plan.id, plan.priceCents, orderNsu, url,
      tracking.fbp, tracking.fbc, tracking.clientIp, tracking.userAgent,
    ],
  );
  return { url };
}

export type ConfirmResult = "paid" | "pending" | "unknown";

/**
 * Confere o pagamento direto na InfinitePay antes de liberar. Nada que chega do
 * navegador ou do webhook é aceito sem essa conferência.
 */
export async function confirmPayment(input: {
  orderNsu: string;
  transactionNsu?: string | undefined;
  slug?: string | undefined;
  receiptUrl?: string | undefined;
}): Promise<ConfirmResult> {
  const rows = await query<LeadRow>("SELECT * FROM leads WHERE order_nsu = $1", [input.orderNsu]);
  const lead = rows[0];
  if (!lead) return "unknown";
  if (lead.status === "pago" || lead.status === "ativado") return "paid";

  const transactionNsu = input.transactionNsu ?? lead.transaction_nsu ?? undefined;
  const slug = input.slug ?? lead.invoice_slug ?? undefined;
  const plan = getPlan(lead.plan_id);
  if (!transactionNsu || !slug || !plan) return "pending";

  const check = (await checkPayment({ orderNsu: input.orderNsu, transactionNsu, slug })) as {
    success?: boolean;
    paid?: boolean;
    amount?: number;
    paid_amount?: number;
    capture_method?: string;
  };
  if (!isPaymentValid(plan, check)) {
    // Guarda os identificadores para novas conferências automáticas.
    await query(
      "UPDATE leads SET transaction_nsu = $2, invoice_slug = $3, updated_at = now() WHERE id = $1",
      [lead.id, transactionNsu, slug],
    );
    return "pending";
  }

  const receipt =
    input.receiptUrl && /^https:\/\//.test(input.receiptUrl) ? input.receiptUrl.slice(0, 500) : null;
  const updated = await query<LeadRow>(
    `UPDATE leads SET status = 'pago', paid_at = now(), transaction_nsu = $2, invoice_slug = $3,
       capture_method = $4, paid_amount_cents = $5, receipt_url = COALESCE($6, receipt_url),
       updated_at = now()
     WHERE id = $1 AND status = 'aguardando' RETURNING *`,
    [lead.id, transactionNsu, slug, check.capture_method ?? null, check.paid_amount ?? null, receipt],
  );
  // Só quem de fato mudou para "pago" dispara a compra, então ela é enviada uma única vez.
  if (updated[0]) void sendPurchaseEvent(updated[0]);
  return "paid";
}

export async function getOrderStatus(orderNsu: string): Promise<{
  paid: boolean;
  firstName: string | null;
  checkoutUrl: string | null;
  amountCents: number | null;
} | null> {
  const rows = await query<LeadRow>("SELECT * FROM leads WHERE order_nsu = $1", [orderNsu]);
  const lead = rows[0];
  if (!lead) return null;
  const paid = lead.status === "pago" || lead.status === "ativado";
  return {
    paid,
    firstName: lead.full_name?.split(" ")[0] ?? null,
    checkoutUrl: paid ? null : lead.checkout_url,
    amountCents: lead.amount_cents,
  };
}
