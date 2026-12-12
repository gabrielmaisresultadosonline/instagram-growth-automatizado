import { createServerFn } from "@tanstack/react-start";
import { getCookie, getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import { z } from "zod";

import {
  confirmPayment,
  createLead,
  getOrderStatus,
  startCheckout,
  updateLeadField,
} from "./leads.server";
import { normalizeFullName, normalizeInstagram, normalizeWhatsapp } from "./plans";

const idSchema = z.string().uuid();
const nsuSchema = z.string().regex(/^[a-f0-9]{32}$/);

/** Passo 1 do cadastro: salva o Instagram e já cria o registro. */
export const saveInstagram = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ leadId: idSchema.optional(), instagram: z.string().max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    const instagram = normalizeInstagram(data.instagram);
    if (!instagram) return { ok: false as const, error: "Digite um nome de Instagram válido." };
    if (data.leadId && (await updateLeadField(data.leadId, "instagram", instagram))) {
      return { ok: true as const, leadId: data.leadId, instagram };
    }
    return { ok: true as const, leadId: await createLead(instagram), instagram };
  });

export const saveFullName = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ leadId: idSchema, fullName: z.string().max(200) }).parse(d))
  .handler(async ({ data }) => {
    const name = normalizeFullName(data.fullName);
    if (!name) return { ok: false as const, error: "Digite seu nome e sobrenome." };
    const saved = await updateLeadField(data.leadId, "full_name", name);
    return saved
      ? { ok: true as const }
      : { ok: false as const, error: "Cadastro não encontrado. Comece novamente." };
  });

export const saveWhatsapp = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ leadId: idSchema, whatsapp: z.string().max(40) }).parse(d))
  .handler(async ({ data }) => {
    const phone = normalizeWhatsapp(data.whatsapp);
    if (!phone) return { ok: false as const, error: "Digite o WhatsApp com DDD." };
    const saved = await updateLeadField(data.leadId, "whatsapp", phone);
    return saved
      ? { ok: true as const }
      : { ok: false as const, error: "Cadastro não encontrado. Comece novamente." };
  });

export const payNow = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ leadId: idSchema, planId: z.string().max(40) }).parse(d))
  .handler(async ({ data }) => {
    try {
      return await startCheckout(data.leadId, data.planId, {
        fbp: getCookie("_fbp")?.slice(0, 200) ?? null,
        fbc: getCookie("_fbc")?.slice(0, 500) ?? null,
        clientIp: getRequestIP({ xForwardedFor: true }) ?? null,
        userAgent: getRequestHeader("user-agent")?.slice(0, 500) ?? null,
      });
    } catch (error) {
      console.error("[checkout]", error);
      return { error: "Não foi possível gerar o pagamento. Tente novamente em instantes." };
    }
  });

/** Chamado pela página de retorno; confere na InfinitePay e devolve a situação. */
export const checkOrder = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        orderNsu: nsuSchema,
        transactionNsu: z.string().max(100).optional(),
        slug: z.string().max(100).optional(),
        receiptUrl: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    try {
      await confirmPayment(data);
    } catch (error) {
      console.error("[checkOrder]", error);
    }
    const status = await getOrderStatus(data.orderNsu);
    return (
      status ?? {
        paid: false,
        firstName: null,
        checkoutUrl: null,
        amountCents: null,
        notFound: true as const,
      }
    );
  });
