// Regras de planos e validação de dados, usadas no navegador e no servidor.

export type Plan = {
  id: string;
  name: string;
  priceCents: number;
  reach: string;
  highlight: boolean;
};

export const PLANS: readonly Plan[] = [
  {
    id: "plano-33",
    name: "Plano Impulso",
    priceCents: 3300,
    reach: "Mais de 20 mil pessoas alcançadas",
    highlight: false,
  },
  {
    id: "plano-97",
    name: "Plano Turbo",
    priceCents: 9700,
    reach: "Mais de 100 mil pessoas alcançadas",
    highlight: true,
  },
];

export function getPlan(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}

export function formatBRL(cents: number): string {
  const reais = cents / 100;
  return Number.isInteger(reais)
    ? `R$${reais}`
    : `R$${reais.toFixed(2).replace(".", ",")}`;
}

/** Aceita "@nome", "nome" ou o link do perfil; devolve só o nome de usuário. */
export function normalizeInstagram(raw: string): string | null {
  let value = raw.trim();
  const fromUrl = /instagram\.com\/([^/?#\s]+)/i.exec(value);
  if (fromUrl?.[1]) value = fromUrl[1];
  value = value.replace(/^@+/, "").toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(value) ? value : null;
}

/** Devolve o número com DDI 55 (ex.: 5511999887766) ou null se inválido. */
export function normalizeWhatsapp(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length >= 12 && digits.startsWith("55")) digits = digits.slice(2);
  if (digits.length !== 10 && digits.length !== 11) return null;
  return `55${digits}`;
}

export function normalizeFullName(raw: string): string | null {
  const value = raw.trim().replace(/\s+/g, " ");
  if (value.length < 5 || value.length > 120) return null;
  return value.includes(" ") ? value : null;
}

export type PaymentCheck = {
  success?: boolean | undefined;
  paid?: boolean | undefined;
  amount?: number | undefined;
  paid_amount?: number | undefined;
};

/** Só libera quando a InfinitePay confirma o pagamento e o valor cobre o plano. */
export function isPaymentValid(plan: Plan, check: PaymentCheck): boolean {
  if (check.success !== true || check.paid !== true) return false;
  return typeof check.amount === "number" && check.amount >= plan.priceCents;
}

export type LeadStatus = "cadastro" | "aguardando" | "pago" | "ativado";
