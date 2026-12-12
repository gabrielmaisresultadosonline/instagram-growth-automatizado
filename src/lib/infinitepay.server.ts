import type { PaymentCheck } from "./plans";

const API = "https://api.checkout.infinitepay.io";

function handle(): string {
  return process.env["INFINITEPAY_HANDLE"] ?? "paguemro";
}

export function siteUrl(): string {
  return (process.env["SITE_URL"] ?? "https://acessar.click").replace(/\/+$/, "");
}

export async function createCheckoutLink(input: {
  orderNsu: string;
  description: string;
  priceCents: number;
  customerName: string;
  customerPhone: string;
}): Promise<string> {
  const res = await fetch(`${API}/links`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      handle: handle(),
      items: [{ quantity: 1, price: input.priceCents, description: input.description }],
      order_nsu: input.orderNsu,
      redirect_url: `${siteUrl()}/obrigado`,
      webhook_url: `${siteUrl()}/api/public/infinitepay-webhook`,
      customer: { name: input.customerName, phone_number: `+${input.customerPhone}` },
    }),
  });
  const body = (await res.json().catch(() => null)) as { url?: unknown } | null;
  if (!res.ok || typeof body?.url !== "string") {
    console.error("[infinitepay] falha ao criar link", res.status, body);
    throw new Error("Não foi possível gerar o pagamento");
  }
  return body.url;
}

export async function checkPayment(input: {
  orderNsu: string;
  transactionNsu: string;
  slug: string;
}): Promise<PaymentCheck> {
  const res = await fetch(`${API}/payment_check`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      handle: handle(),
      order_nsu: input.orderNsu,
      transaction_nsu: input.transactionNsu,
      slug: input.slug,
    }),
  });
  if (!res.ok) throw new Error(`payment_check respondeu ${res.status}`);
  return (await res.json()) as PaymentCheck & { capture_method?: string };
}
