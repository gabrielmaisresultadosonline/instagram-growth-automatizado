import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Loader2, Lock } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/Logo";
import { PlanCard } from "@/components/PlanCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { payNow, saveFullName, saveInstagram, saveWhatsapp } from "@/lib/leads.functions";
import { trackPixel } from "@/lib/pixel";
import { PLANS, getPlan } from "@/lib/plans";

const STORAGE_KEY = "acessar-cadastro";
type Saved = { leadId: string; instagram: string; fullName: string; whatsapp: string; step: number };

export const Route = createFileRoute("/cadastro")({
  validateSearch: (search: Record<string, unknown>): { plano?: string } => {
    const plano = search["plano"];
    return typeof plano === "string" && getPlan(plano) ? { plano } : {};
  },
  head: () => ({
    meta: [
      { title: "Cadastre-se — Acessar" },
      { name: "description", content: "Faça seu cadastro em menos de um minuto e escolha seu plano." },
      { property: "og:title", content: "Cadastre-se — Acessar" },
      { property: "og:description", content: "Faça seu cadastro em menos de um minuto e escolha seu plano." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Cadastro,
});

function maskPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
}

function Cadastro() {
  const { plano } = Route.useSearch();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [instagram, setInstagram] = useState("");
  const [fullName, setFullName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [planId, setPlanId] = useState(plano ?? "plano-97");
  const [redirecting, setRedirecting] = useState(false);

  // Retoma um cadastro que ficou pela metade neste aparelho.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Saved | null;
      if (!saved?.leadId) return;
      setLeadId(saved.leadId);
      setInstagram(saved.instagram);
      setFullName(saved.fullName);
      setWhatsapp(saved.whatsapp);
      setStep(Math.min(3, Math.max(0, saved.step)));
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  function persist(next: Partial<Saved> & { leadId: string; step: number }) {
    const data: Saved = { instagram, fullName, whatsapp, ...next };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    setStep(next.step);
  }

  function restart() {
    localStorage.removeItem(STORAGE_KEY);
    setLeadId(null);
    setStep(0);
  }

  const saveInstagramFn = useServerFn(saveInstagram);
  const saveFullNameFn = useServerFn(saveFullName);
  const saveWhatsappFn = useServerFn(saveWhatsapp);
  const payNowFn = useServerFn(payNow);

  const next = useMutation({
    mutationFn: async () => {
      if (step === 0) {
        const res = await saveInstagramFn({
          data: leadId ? { leadId, instagram } : { instagram },
        });
        if (!res.ok) throw new Error(res.error);
        setLeadId(res.leadId);
        setInstagram(res.instagram);
        persist({ leadId: res.leadId, instagram: res.instagram, step: 1 });
        return;
      }
      if (!leadId) throw new Error("Cadastro não encontrado. Comece novamente.");
      if (step === 1) {
        const res = await saveFullNameFn({ data: { leadId, fullName } });
        if (!res.ok) throw new Error(res.error);
        persist({ leadId, step: 2 });
      } else if (step === 2) {
        const res = await saveWhatsappFn({ data: { leadId, whatsapp } });
        if (!res.ok) throw new Error(res.error);
        persist({ leadId, step: 3 });
        trackPixel("Lead");
      } else {
        const res = await payNowFn({ data: { leadId, planId } });
        if ("error" in res) throw new Error(res.error);
        if ("alreadyPaid" in res) {
          localStorage.removeItem(STORAGE_KEY);
          await navigate({ to: "/obrigado", search: { order_nsu: res.orderNsu } });
          return;
        }
        trackPixel("InitiateCheckout", {
          currency: "BRL",
          value: (getPlan(planId)?.priceCents ?? 0) / 100,
        });
        setRedirecting(true);
        window.location.href = res.url;
      }
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("Comece novamente")) restart();
      toast.error(
        message && !message.includes("fetch") ? message : "Não foi possível salvar. Tente novamente.",
      );
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!next.isPending && !redirecting) next.mutate();
  }

  const busy = next.isPending || redirecting;
  const firstName = fullName.trim().split(" ")[0];

  return (
    <div className="bg-aurora flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-5">
        <Logo />
        <span className="text-sm font-medium text-muted-foreground">Passo {step + 1} de 4</span>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 pb-12">
        <div
          className="flex gap-2"
          role="progressbar"
          aria-label="Andamento do cadastro"
          aria-valuemin={1}
          aria-valuemax={4}
          aria-valuenow={step + 1}
        >
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-brand" : "bg-secondary"}`} />
          ))}
        </div>

        <form onSubmit={onSubmit} key={step} className="animate-step-in mt-10 flex flex-1 flex-col sm:mt-16">
          {step === 0 && (
            <Question title="Qual é o seu Instagram?" hint="É o perfil que vai receber o upgrade.">
              <div className="relative">
                <span className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-xl text-muted-foreground">
                  @
                </span>
                <Input
                  autoFocus
                  aria-label="Nome do Instagram"
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  placeholder="seuperfil"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={100}
                  className="h-16 rounded-2xl bg-card pl-11 text-xl md:text-xl"
                />
              </div>
            </Question>
          )}

          {step === 1 && (
            <Question title="Qual é o seu nome completo?" hint={`Perfil: @${instagram}`}>
              <Input
                autoFocus
                aria-label="Nome completo"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nome e sobrenome"
                autoComplete="name"
                maxLength={120}
                className="h-16 rounded-2xl bg-card px-5 text-xl md:text-xl"
              />
            </Question>
          )}

          {step === 2 && (
            <Question
              title={firstName ? `${firstName}, qual é o seu WhatsApp?` : "Qual é o seu WhatsApp?"}
              hint="Com DDD. Usamos apenas para falar sobre o seu pedido."
            >
              <Input
                autoFocus
                aria-label="Número de WhatsApp"
                value={whatsapp}
                onChange={(e) => setWhatsapp(maskPhone(e.target.value))}
                placeholder="(11) 99999-9999"
                inputMode="tel"
                autoComplete="tel-national"
                className="h-16 rounded-2xl bg-card px-5 text-xl md:text-xl"
              />
            </Question>
          )}

          {step === 3 && (
            <Question title="Escolha seu plano" hint={`Upgrade para @${instagram}`}>
              <div role="radiogroup" aria-label="Plano" className="grid gap-5 sm:grid-cols-2">
                {PLANS.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    role="radio"
                    aria-checked={planId === plan.id}
                    onClick={() => setPlanId(plan.id)}
                    className="cursor-pointer rounded-3xl text-left focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring"
                  >
                    <PlanCard plan={plan} selected={planId === plan.id} />
                  </button>
                ))}
              </div>
            </Question>
          )}

          <div className="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            {step > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="lg"
                className="h-14 rounded-full"
                disabled={busy}
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft /> Voltar
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" variant="brand" size="xl" disabled={busy} className="w-full sm:w-auto sm:min-w-56">
              {busy && <Loader2 className="animate-spin" />}
              {step === 3 ? (redirecting ? "Abrindo pagamento…" : "Pagar agora") : "Continuar"}
              {!busy && step < 3 && <ArrowRight />}
            </Button>
          </div>

          {step === 3 && (
            <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground sm:justify-end">
              <Lock className="size-4" /> Pagamento seguro por Pix ou cartão via InfinitePay
            </p>
          )}
        </form>
      </main>
    </div>
  );
}

function Question({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div>
      <h1 className="text-balance text-3xl font-extrabold sm:text-5xl">{title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{hint}</p>
      <div className="mt-8">{children}</div>
    </div>
  );
}
