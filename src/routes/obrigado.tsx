import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Rocket } from "lucide-react";
import { useEffect, useState } from "react";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { checkOrder } from "@/lib/leads.functions";
import { trackPixel } from "@/lib/pixel";

type ReturnSearch = {
  order_nsu?: string;
  transaction_nsu?: string;
  slug?: string;
  receipt_url?: string;
  capture_method?: string;
};

export const Route = createFileRoute("/obrigado")({
  // Parâmetros que a InfinitePay acrescenta ao devolver o cliente para o site.
  validateSearch: (search: Record<string, unknown>): ReturnSearch => {
    const out: ReturnSearch = {};
    for (const key of ["order_nsu", "transaction_nsu", "slug", "receipt_url", "capture_method"] as const) {
      const value = search[key];
      if (typeof value === "string" && value) out[key] = value;
    }
    return out;
  },
  head: () => ({
    meta: [
      { title: "Seu upgrade — Acessar" },
      { name: "description", content: "Acompanhe a confirmação do seu pagamento." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Seu upgrade — Acessar" },
      { property: "og:description", content: "Acompanhe a confirmação do seu pagamento." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Obrigado,
});

const UPGRADE_STEPS = ["Pagamento reconhecido", "Preparando seu perfil", "Iniciando seu upgrade"];

function Obrigado() {
  const search = Route.useSearch();
  const orderNsu = search.order_nsu && /^[a-f0-9]{32}$/.test(search.order_nsu) ? search.order_nsu : null;
  const check = useServerFn(checkOrder);

  const { data, isError } = useQuery({
    queryKey: ["order", orderNsu, search.transaction_nsu, search.slug],
    enabled: orderNsu !== null,
    queryFn: () =>
      check({
        data: {
          orderNsu: orderNsu ?? "",
          ...(search.transaction_nsu ? { transactionNsu: search.transaction_nsu } : {}),
          ...(search.slug ? { slug: search.slug } : {}),
          ...(search.receipt_url ? { receiptUrl: search.receipt_url } : {}),
        },
      }),
    // Continua conferindo sozinho até o pagamento ser reconhecido.
    refetchInterval: (query) => (query.state.data?.paid ? false : 4000),
    retry: true,
  });

  const paid = data?.paid === true;
  const notFound = orderNsu === null || (data !== undefined && "notFound" in data);

  useEffect(() => {
    if (!paid || !orderNsu) return;
    localStorage.removeItem("acessar-cadastro");
    // Compra aprovada no Pixel, uma única vez por pedido neste navegador.
    const key = `acessar-compra-${orderNsu}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
    trackPixel("Purchase", { currency: "BRL", value: (data?.amountCents ?? 0) / 100 }, orderNsu);
  }, [paid, orderNsu, data?.amountCents]);

  return (
    <div className="bg-aurora flex min-h-screen flex-col">
      <header className="mx-auto w-full max-w-3xl px-5 py-5">
        <Logo />
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-5 pb-20 text-center">
        {notFound ? (
          <>
            <h1 className="text-3xl font-extrabold sm:text-4xl">Não encontramos seu pedido</h1>
            <p className="mt-3 text-lg text-muted-foreground">
              Faça seu cadastro para escolher um plano.
            </p>
            <Button asChild variant="brand" size="xl" className="mt-8">
              <Link to="/cadastro">Cadastre-se</Link>
            </Button>
          </>
        ) : paid ? (
          <UpgradeStarting firstName={data.firstName} />
        ) : (
          <>
            <Loader2 className="size-14 animate-spin text-primary" />
            <h1 className="mt-6 text-3xl font-extrabold sm:text-4xl">Confirmando seu pagamento…</h1>
            <p className="mt-3 text-lg text-muted-foreground">
              Isso é automático e costuma levar poucos segundos. Mantenha esta página aberta.
            </p>
            {isError && (
              <p className="mt-4 text-sm text-warning">
                Sem conexão no momento. Continuamos tentando.
              </p>
            )}
            {data?.checkoutUrl && (
              <p className="mt-8 text-sm text-muted-foreground">
                Ainda não pagou?{" "}
                <a href={data.checkoutUrl} className="font-semibold text-primary underline underline-offset-4">
                  Voltar para o pagamento
                </a>
              </p>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function UpgradeStarting({ firstName }: { firstName: string | null }) {
  const [done, setDone] = useState(1);

  useEffect(() => {
    if (done >= UPGRADE_STEPS.length) return;
    const timer = setTimeout(() => setDone((n) => n + 1), 1800);
    return () => clearTimeout(timer);
  }, [done]);

  return (
    <>
      <div className="relative grid size-40 place-items-center">
        <span className="bg-brand animate-pulse-ring absolute size-24 rounded-full" />
        <span className="bg-brand animate-pulse-ring absolute size-24 rounded-full [animation-delay:1.1s]" />
        <span className="bg-brand animate-rise relative grid size-24 place-items-center rounded-full shadow-glow">
          <Rocket className="size-11" />
        </span>
      </div>
      <h1 className="mt-6 text-balance text-3xl font-extrabold sm:text-5xl">
        Estamos iniciando seu upgrade!
      </h1>
      <p className="mt-3 text-lg text-muted-foreground">
        {firstName ? `${firstName}, seu pagamento foi reconhecido.` : "Seu pagamento foi reconhecido."}
      </p>

      <div className="mt-8 h-2 w-full overflow-hidden rounded-full bg-secondary">
        <div className="bg-brand animate-fill-bar h-full w-full rounded-full" />
      </div>

      <ul className="mt-8 w-full space-y-3 text-left" aria-live="polite">
        {UPGRADE_STEPS.map((label, i) => {
          const finished = i < done;
          const current = i === done;
          return (
            <li
              key={label}
              className={`flex items-center gap-3 rounded-2xl border bg-card/70 px-4 py-3 ${
                finished || current ? "" : "opacity-40"
              }`}
            >
              <span
                className={`grid size-7 shrink-0 place-items-center rounded-full ${
                  finished ? "bg-success text-background" : "bg-secondary"
                }`}
              >
                {finished ? (
                  <Check className="size-4" />
                ) : current ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : null}
              </span>
              <span className="font-medium">{label}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
