import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowRight, CreditCard, Rocket, UserPlus } from "lucide-react";

import { Logo } from "@/components/Logo";
import { PlanCard } from "@/components/PlanCard";
import { PresentationVideo } from "@/components/PresentationVideo";
import { Button } from "@/components/ui/button";
import { PLANS } from "@/lib/plans";
import { getSiteVideo } from "@/lib/site.functions";

const videoQuery = queryOptions({ queryKey: ["site-video"], queryFn: () => getSiteVideo() });

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(videoQuery),
  head: () => ({
    meta: [
      { title: "Acessar — mais seguidores e visualizações no automático" },
      {
        name: "description",
        content:
          "Mais seguidores, mais visualizações e mais resultados no automático com a nova I.A. do Instagram. Planos a partir de R$33.",
      },
      { property: "og:title", content: "Acessar — mais seguidores e visualizações no automático" },
      {
        property: "og:description",
        content: "Planos a partir de R$33, com mais de 20 mil pessoas alcançadas.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const STEPS = [
  { icon: UserPlus, title: "Faça seu cadastro", text: "Informe seu Instagram, nome e WhatsApp. Leva menos de um minuto." },
  { icon: CreditCard, title: "Escolha o plano", text: "Pague com Pix ou cartão em ambiente seguro." },
  { icon: Rocket, title: "Seu upgrade começa", text: "Assim que o pagamento é reconhecido, iniciamos tudo para você." },
];

function Index() {
  const { data: video } = useSuspenseQuery(videoQuery);

  return (
    <div className="bg-aurora min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <Button asChild variant="brand" className="rounded-full">
          <Link to="/cadastro">Cadastre-se</Link>
        </Button>
      </header>

      <main>
        <section className="mx-auto max-w-5xl px-5 pb-16 pt-8 text-center sm:pt-14">
          <p className="mx-auto inline-block rounded-full border bg-card/60 px-4 py-1.5 text-sm font-medium text-muted-foreground">
            Nova I.A. do Instagram
          </p>
          <h1 className="mx-auto mt-6 max-w-4xl text-balance text-4xl font-extrabold leading-[1.08] sm:text-6xl">
            Mais seguidores, mais visualizações, mais resultados{" "}
            <span className="text-brand">no automático</span> com a nova I.A. do Instagram!
          </h1>

          {video && (
            <div className="mt-10">
              <PresentationVideo video={video} />
            </div>
          )}

          <div className="mt-10 flex flex-col items-center gap-3">
            <Button asChild variant="brand" size="xl">
              <Link to="/cadastro">
                Quero começar agora <ArrowRight />
              </Link>
            </Button>
            <p className="text-sm text-muted-foreground">A partir de R$33</p>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-5 py-12">
          <h2 className="text-center text-3xl font-bold sm:text-4xl">Escolha seu alcance</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {PLANS.map((plan) => (
              <PlanCard key={plan.id} plan={plan}>
                <Button
                  asChild
                  variant={plan.highlight ? "brand" : "secondary"}
                  size="xl"
                  className="w-full"
                >
                  <Link to="/cadastro" search={{ plano: plan.id }}>
                    Quero este plano
                  </Link>
                </Button>
              </PlanCard>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-5 py-12">
          <h2 className="text-center text-3xl font-bold sm:text-4xl">Como funciona</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="rounded-3xl border bg-card/70 p-6">
                <div className="flex items-center gap-3">
                  <span className="bg-brand grid size-11 shrink-0 place-items-center rounded-2xl">
                    <step.icon className="size-5" />
                  </span>
                  <span className="font-display text-sm font-semibold text-muted-foreground">
                    Passo {i + 1}
                  </span>
                </div>
                <h3 className="mt-4 text-xl font-bold">{step.title}</h3>
                <p className="mt-2 text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-4xl px-5 pb-20 pt-8">
          <div className="bg-brand rounded-[2rem] p-8 text-center shadow-glow sm:p-12">
            <h2 className="text-balance text-3xl font-extrabold sm:text-4xl">
              Pronto para alcançar mais pessoas?
            </h2>
            <Button asChild size="xl" className="mt-6 bg-background text-foreground hover:bg-background/90">
              <Link to="/cadastro">
                Cadastre-se <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      <footer className="border-t px-5 py-8 text-center text-sm text-muted-foreground">
        © Acessar · acessar.click
      </footer>
    </div>
  );
}
