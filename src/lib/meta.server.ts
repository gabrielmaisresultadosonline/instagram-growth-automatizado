import { createHash } from "node:crypto";

import { siteUrl } from "./infinitepay.server";
import { META_PIXEL_ID } from "./pixel";

export type PurchaseLead = {
  order_nsu: string | null;
  full_name: string | null;
  whatsapp: string | null;
  amount_cents: number | null;
  fbp: string | null;
  fbc: string | null;
  client_ip: string | null;
  user_agent: string | null;
};

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Monta o evento de compra aprovada no formato da API de Conversões do Facebook. */
export function buildPurchaseEvent(lead: PurchaseLead, nowSeconds: number) {
  const names = (lead.full_name ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const first = names[0];
  const last = names.length > 1 ? names[names.length - 1] : undefined;
  return {
    event_name: "Purchase",
    event_time: nowSeconds,
    // Mesmo ID usado no navegador, para o Facebook não contar a compra duas vezes.
    event_id: lead.order_nsu ?? `compra-${nowSeconds}`,
    action_source: "website",
    event_source_url: `${siteUrl()}/obrigado`,
    user_data: {
      ...(lead.whatsapp ? { ph: [sha256(lead.whatsapp)] } : {}),
      ...(first ? { fn: [sha256(first)] } : {}),
      ...(last ? { ln: [sha256(last)] } : {}),
      country: [sha256("br")],
      ...(lead.fbp ? { fbp: lead.fbp } : {}),
      ...(lead.fbc ? { fbc: lead.fbc } : {}),
      ...(lead.client_ip ? { client_ip_address: lead.client_ip } : {}),
      ...(lead.user_agent ? { client_user_agent: lead.user_agent } : {}),
    },
    custom_data: { currency: "BRL", value: (lead.amount_cents ?? 0) / 100 },
  };
}

/** Envia a compra aprovada ao Facebook. Falhas são registradas e não afetam o pagamento. */
export async function sendPurchaseEvent(lead: PurchaseLead): Promise<void> {
  const token = process.env["META_ACCESS_TOKEN"];
  if (!token) return;
  const pixelId = process.env["META_PIXEL_ID"] ?? META_PIXEL_ID;
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${pixelId}/events`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ data: [buildPurchaseEvent(lead, Math.floor(Date.now() / 1000))] }),
    });
    if (!res.ok) console.error("[meta] evento de compra recusado", res.status, await res.text());
  } catch (error) {
    console.error("[meta] falha ao enviar evento de compra", error);
  }
}
