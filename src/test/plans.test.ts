import { describe, expect, it } from "vitest";

import {
  PLANS,
  getPlan,
  isPaymentValid,
  normalizeInstagram,
  normalizeWhatsapp,
} from "@/lib/plans";

describe("planos", () => {
  it("cobra R$33 e R$97", () => {
    expect(PLANS.map((p) => p.priceCents)).toEqual([3300, 9700]);
  });
});

describe("reconhecimento do pagamento", () => {
  const plan97 = getPlan("plano-97")!;

  it("libera quando a InfinitePay confirma o valor do plano", () => {
    expect(isPaymentValid(plan97, { success: true, paid: true, amount: 9700 })).toBe(true);
  });

  it("não libera pagamento não concluído", () => {
    expect(isPaymentValid(plan97, { success: true, paid: false, amount: 9700 })).toBe(false);
  });

  it("não libera o plano de R$97 com pagamento de R$33", () => {
    expect(isPaymentValid(plan97, { success: true, paid: true, amount: 3300 })).toBe(false);
  });
});

describe("dados do cadastro", () => {
  it("aceita @nome e link do perfil", () => {
    expect(normalizeInstagram("@Maria.Silva")).toBe("maria.silva");
    expect(normalizeInstagram("https://instagram.com/maria_silva/")).toBe("maria_silva");
    expect(normalizeInstagram("nome com espaço")).toBeNull();
  });

  it("exige WhatsApp com DDD", () => {
    expect(normalizeWhatsapp("(11) 99988-7766")).toBe("5511999887766");
    expect(normalizeWhatsapp("99988-7766")).toBeNull();
  });
});
