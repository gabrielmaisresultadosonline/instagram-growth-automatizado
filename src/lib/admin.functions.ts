import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { deleteLead, leadStats, listLeads, setLeadStatus } from "./admin.server";
import { adminSession, currentAdmin, loginAdmin, requireAdmin } from "./session.server";
import { getVideoSetting } from "./video.server";

export const adminMe = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const admin = await currentAdmin();
    return admin ? { email: admin.email } : null;
  } catch (error) {
    console.error("[admin] sessão indisponível", error);
    return null;
  }
});

export const adminLogin = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ email: z.string().max(200), password: z.string().max(200) }).parse(d),
  )
  .handler(async ({ data }) => {
    try {
      return { ok: await loginAdmin(data.email, data.password) };
    } catch (error) {
      console.error("[admin] falha no login", error);
      return { ok: false, unavailable: true };
    }
  });

export const adminLogout = createServerFn({ method: "POST" }).handler(async () => {
  const session = await adminSession();
  await session.clear();
  return { ok: true };
});

export const adminListLeads = createServerFn({ method: "GET" })
  .inputValidator((d) =>
    z
      .object({
        status: z.enum(["todos", "cadastro", "aguardando", "pago", "ativado"]),
        q: z.string().max(100),
        page: z.number().int().min(1).max(100000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const [list, stats] = await Promise.all([listLeads(data), leadStats()]);
    return { ...list, stats };
  });

export const adminUpdateLead = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        id: z.string().uuid(),
        action: z.enum(["ativar", "desativar", "marcar-pago", "excluir"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    if (data.action === "excluir") await deleteLead(data.id);
    else await setLeadStatus(data.id, data.action);
    return { ok: true };
  });

export const adminVideoStatus = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return getVideoSetting();
});
