import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { confirmPayment } from "@/lib/leads.server";

const bodySchema = z.object({
  order_nsu: z.string().regex(/^[a-f0-9]{32}$/),
  transaction_nsu: z.string().min(1).max(100),
  invoice_slug: z.string().min(1).max(100),
  receipt_url: z.string().max(500).optional(),
});

// A InfinitePay não assina o webhook, então o corpo recebido nunca é aceito como
// prova: confirmPayment confere o pagamento direto na API deles antes de liberar.
export const Route = createFileRoute("/api/public/infinitepay-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const parsed = bodySchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return new Response("ignored", { status: 200 });
        try {
          const result = await confirmPayment({
            orderNsu: parsed.data.order_nsu,
            transactionNsu: parsed.data.transaction_nsu,
            slug: parsed.data.invoice_slug,
            receiptUrl: parsed.data.receipt_url,
          });
          // 400 faz a InfinitePay reenviar mais tarde.
          return new Response(result, { status: result === "pending" ? 400 : 200 });
        } catch (error) {
          console.error("[webhook]", error);
          return new Response("retry", { status: 400 });
        }
      },
    },
  },
});
