import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, Loader2, LogOut, MessageCircle, Search, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adminListLeads,
  adminLogin,
  adminLogout,
  adminMe,
  adminUpdateLead,
  adminVideoStatus,
} from "@/lib/admin.functions";
import type { AdminLead } from "@/lib/admin.server";
import { formatBRL, getPlan, type LeadStatus } from "@/lib/plans";
import { cn } from "@/lib/utils";

type Filter = LeadStatus | "todos";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "cadastro", label: "Cadastro iniciado" },
  { id: "aguardando", label: "Não pagaram" },
  { id: "pago", label: "Pagantes" },
  { id: "ativado", label: "Ativados" },
];
const STATUS_LABEL: Record<LeadStatus, string> = {
  cadastro: "Cadastro iniciado",
  aguardando: "Não pagou",
  pago: "Pagante",
  ativado: "Ativado",
};
const STATUS_CLASS: Record<LeadStatus, string> = {
  cadastro: "bg-secondary text-muted-foreground",
  aguardando: "bg-warning/15 text-warning",
  pago: "bg-primary/20 text-primary",
  ativado: "bg-success/15 text-success",
};

export const Route = createFileRoute("/admin")({
  validateSearch: (search: Record<string, unknown>): { status?: Filter; q?: string; page?: number } => {
    const out: { status?: Filter; q?: string; page?: number } = {};
    const status = search["status"];
    const q = search["q"];
    const page = Number(search["page"]);
    if (FILTERS.some((f) => f.id === status) && status !== "todos") out.status = status as Filter;
    if (typeof q === "string" && q) out.q = q.slice(0, 100);
    if (Number.isInteger(page) && page > 1) out.page = page;
    return out;
  },
  head: () => ({
    meta: [{ title: "Admin — Acessar" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: AdminPage,
});

function AdminPage() {
  const me = useServerFn(adminMe);
  const session = useQuery({ queryKey: ["admin-me"], queryFn: () => me() });

  if (session.isPending) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }
  return session.data ? <Dashboard email={session.data.email} /> : <Login />;
}

function Login() {
  const queryClient = useQueryClient();
  const login = useServerFn(adminLogin);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = useMutation({
    mutationFn: () => login({ data: { email, password } }),
    onSuccess: async (res) => {
      if (res.ok) await queryClient.invalidateQueries({ queryKey: ["admin-me"] });
      else if ("unavailable" in res) toast.error("Painel indisponível no momento.");
      else toast.error("E-mail ou senha incorretos.");
    },
    onError: () => toast.error("Não foi possível entrar. Tente novamente."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    submit.mutate();
  }

  return (
    <div className="bg-aurora grid min-h-screen place-items-center px-5">
      <form onSubmit={onSubmit} className="w-full max-w-sm rounded-3xl border bg-card p-8">
        <Logo />
        <h1 className="mt-6 text-2xl font-bold">Painel do administrador</h1>
        <label className="mt-6 block text-sm font-medium" htmlFor="admin-email">
          E-mail
        </label>
        <Input
          id="admin-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1.5 h-11"
        />
        <label className="mt-4 block text-sm font-medium" htmlFor="admin-password">
          Senha
        </label>
        <Input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1.5 h-11"
        />
        <Button type="submit" variant="brand" className="mt-6 h-12 w-full rounded-full" disabled={submit.isPending}>
          {submit.isPending && <Loader2 className="animate-spin" />} Entrar
        </Button>
      </form>
    </div>
  );
}

function Dashboard({ email }: { email: string }) {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const status: Filter = search.status ?? "todos";
  const q = search.q ?? "";
  const page = search.page ?? 1;
  const [term, setTerm] = useState(q);

  const list = useServerFn(adminListLeads);
  const update = useServerFn(adminUpdateLead);
  const logout = useServerFn(adminLogout);

  const leads = useQuery({
    queryKey: ["admin-leads", status, q, page],
    queryFn: () => list({ data: { status, q, page } }),
    refetchInterval: 20000,
    placeholderData: (prev) => prev,
  });

  const act = useMutation({
    mutationFn: (input: { id: string; action: "ativar" | "desativar" | "marcar-pago" | "excluir" }) =>
      update({ data: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-leads"] }),
    onError: () => toast.error("Não foi possível salvar a alteração."),
  });

  const signOut = useMutation({
    mutationFn: () => logout(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-me"] }),
  });

  function setFilter(next: Filter) {
    void navigate({
      to: ".",
      search: (prev) => {
        const { status: _s, page: _p, ...rest } = prev;
        return next === "todos" ? rest : { ...rest, status: next };
      },
    });
  }

  function onSearch(e: FormEvent) {
    e.preventDefault();
    void navigate({
      to: ".",
      search: (prev) => {
        const { q: _q, page: _p, ...rest } = prev;
        return term.trim() ? { ...rest, q: term.trim() } : rest;
      },
    });
  }

  function goToPage(next: number) {
    void navigate({
      to: ".",
      search: (prev) => {
        const { page: _p, ...rest } = prev;
        return next > 1 ? { ...rest, page: next } : rest;
      },
    });
  }

  const stats = leads.data?.stats;
  const total = leads.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / (leads.data?.pageSize ?? 50)));
  const counts: Record<Filter, number | undefined> = {
    todos: stats?.total,
    cadastro: stats?.cadastro,
    aguardando: stats?.aguardando,
    pago: stats?.pago,
    ativado: stats?.ativado,
  };

  return (
    <div className="min-h-screen">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4">
          <Logo />
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">{email}</span>
            <Button variant="secondary" size="sm" onClick={() => signOut.mutate()}>
              <LogOut /> Sair
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Stat label="Cadastros" value={stats?.total} />
          <Stat label="Não pagaram" value={stats ? stats.cadastro + stats.aguardando : undefined} />
          <Stat label="Pagantes" value={stats ? stats.pago + stats.ativado : undefined} />
          <Stat label="Ativados" value={stats?.ativado} />
          <Stat
            label="Total recebido"
            value={stats ? `R$ ${(stats.revenueCents / 100).toFixed(2).replace(".", ",")}` : undefined}
            className="col-span-2 lg:col-span-1"
          />
        </section>

        <section className="rounded-3xl border bg-card">
          <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filtrar cadastros">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={status === f.id}
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition",
                    status === f.id ? "bg-brand" : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {f.label}
                  {counts[f.id] !== undefined && <span className="ml-1.5 opacity-80">{counts[f.id]}</span>}
                </button>
              ))}
            </div>
            <form onSubmit={onSearch} className="flex gap-2">
              <Input
                aria-label="Buscar por Instagram, nome ou WhatsApp"
                placeholder="Buscar Instagram, nome ou WhatsApp"
                value={term}
                onChange={(e) => setTerm(e.target.value)}
                className="h-10 min-w-0 lg:w-72"
              />
              <Button type="submit" variant="secondary" className="h-10 shrink-0">
                <Search /> Buscar
              </Button>
            </form>
          </div>

          {leads.isPending ? (
            <div className="grid place-items-center p-16">
              <Loader2 className="size-7 animate-spin text-primary" />
            </div>
          ) : leads.isError ? (
            <p className="p-10 text-center text-muted-foreground">
              Não foi possível carregar os cadastros.{" "}
              <button type="button" className="cursor-pointer text-primary underline" onClick={() => leads.refetch()}>
                Tentar novamente
              </button>
            </p>
          ) : leads.data.leads.length === 0 ? (
            <p className="p-10 text-center text-muted-foreground">Nenhum cadastro neste filtro.</p>
          ) : (
            <ul className="divide-y">
              {leads.data.leads.map((lead) => (
                <LeadRow key={lead.id} lead={lead} busy={act.isPending} onAction={(action) => act.mutate({ id: lead.id, action })} />
              ))}
            </ul>
          )}

          {pages > 1 && (
            <div className="flex items-center justify-between border-t p-4 text-sm">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goToPage(page - 1)}>
                Anterior
              </Button>
              <span className="text-muted-foreground">
                Página {page} de {pages}
              </span>
              <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => goToPage(page + 1)}>
                Próxima
              </Button>
            </div>
          )}
        </section>

        <VideoManager />
      </main>
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: number | string | undefined; className?: string }) {
  return (
    <div className={cn("rounded-2xl border bg-card p-4", className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="font-display mt-1 text-2xl font-bold">{value ?? "—"}</p>
    </div>
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function LeadRow({
  lead,
  busy,
  onAction,
}: {
  lead: AdminLead;
  busy: boolean;
  onAction: (action: "ativar" | "desativar" | "marcar-pago" | "excluir") => void;
}) {
  const plan = getPlan(lead.planId);
  return (
    <li className="grid gap-3 p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`https://instagram.com/${lead.instagram}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-w-0 items-center gap-1 font-semibold hover:text-primary"
          >
            <span className="truncate">@{lead.instagram}</span>
            <ExternalLink className="size-3.5 shrink-0" />
          </a>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_CLASS[lead.status])}>
            {STATUS_LABEL[lead.status]}
          </span>
        </div>
        <p className="mt-1 truncate text-sm text-muted-foreground">{lead.fullName ?? "Nome não informado"}</p>
      </div>

      <div className="min-w-0 text-sm">
        {lead.whatsapp ? (
          <a
            href={`https://wa.me/${lead.whatsapp}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-success hover:underline"
          >
            <MessageCircle className="size-4" /> +{lead.whatsapp}
          </a>
        ) : (
          <span className="text-muted-foreground">WhatsApp não informado</span>
        )}
        <p className="mt-1 text-muted-foreground">Cadastro: {formatDate(lead.createdAt)}</p>
      </div>

      <div className="min-w-0 text-sm">
        <p className="font-medium">
          {plan ? `${plan.name} · ${formatBRL(lead.amountCents ?? plan.priceCents)}` : "Plano não escolhido"}
        </p>
        <p className="mt-1 text-muted-foreground">
          {lead.paidAt
            ? `Pago em ${formatDate(lead.paidAt)}${lead.captureMethod ? ` · ${lead.captureMethod === "pix" ? "Pix" : "Cartão"}` : ""}`
            : "Sem pagamento"}
          {lead.receiptUrl && (
            <>
              {" · "}
              <a href={lead.receiptUrl} target="_blank" rel="noreferrer" className="text-primary underline">
                Comprovante
              </a>
            </>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:justify-end">
        {lead.status === "pago" && (
          <Button size="sm" variant="brand" disabled={busy} onClick={() => onAction("ativar")}>
            Marcar como ativado
          </Button>
        )}
        {lead.status === "ativado" && (
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => onAction("desativar")}>
            Desfazer ativação
          </Button>
        )}
        {(lead.status === "cadastro" || lead.status === "aguardando") && (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Marcar @${lead.instagram} como pago manualmente?`)) onAction("marcar-pago");
            }}
          >
            Marcar como pago
          </Button>
        )}
        <Button
          size="icon"
          variant="ghost"
          aria-label={`Excluir @${lead.instagram}`}
          disabled={busy}
          onClick={() => {
            if (window.confirm(`Excluir o cadastro de @${lead.instagram}?`)) onAction("excluir");
          }}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

function VideoManager() {
  const queryClient = useQueryClient();
  const status = useServerFn(adminVideoStatus);
  const fileRef = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<number | null>(null);

  const video = useQuery({
    queryKey: ["admin-video"],
    queryFn: () => status(),
    refetchInterval: (query) => (query.state.data?.job.status === "processing" ? 3000 : false),
  });
  const job = video.data?.job;
  const current = video.data?.current;

  // Quando a conversão termina, a página de vendas passa a usar o novo vídeo.
  useEffect(() => {
    if (job?.status === "idle") void queryClient.invalidateQueries({ queryKey: ["site-video"] });
  }, [job?.status, queryClient]);

  function send(file: File) {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/video");
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) setUpload(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onloadend = () => {
      setUpload(null);
      if (fileRef.current) fileRef.current.value = "";
      if (xhr.status === 200) {
        toast.success("Vídeo enviado. Convertendo…");
      } else {
        let message = "Não foi possível enviar o vídeo.";
        try {
          const body = JSON.parse(xhr.responseText) as { error?: string };
          if (body.error) message = body.error;
        } catch {
          // resposta sem JSON
        }
        toast.error(message);
      }
      void queryClient.invalidateQueries({ queryKey: ["admin-video"] });
    };
    setUpload(0);
    xhr.send(file);
  }

  const processing = job?.status === "processing";
  const preview = current?.sources.find((s) => s.height === 480) ?? current?.sources[0];

  return (
    <section className="rounded-3xl border bg-card p-5 sm:p-6">
      <h2 className="text-xl font-bold">Vídeo de apresentação</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Envie um arquivo MP4. Ele é convertido aqui mesmo para carregar rápido em qualquer aparelho e
        internet, e substitui o vídeo da página de vendas quando terminar.
      </p>

      <div className="mt-5 grid gap-5 md:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] md:items-start">
        <div className="aspect-video overflow-hidden rounded-2xl border bg-background">
          {preview ? (
            <video
              key={current?.version}
              src={preview.url}
              {...(current?.poster ? { poster: current.poster } : {})}
              controls
              preload="none"
              className="size-full object-contain"
            />
          ) : (
            <div className="grid size-full place-items-center px-4 text-center text-sm text-muted-foreground">
              Nenhum vídeo enviado ainda
            </div>
          )}
        </div>

        <div>
          <input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/*"
            className="sr-only"
            id="video-file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) send(file);
            }}
          />
          <Button
            variant="brand"
            className="h-12 rounded-full px-6"
            disabled={upload !== null || processing}
            onClick={() => fileRef.current?.click()}
          >
            <Upload /> {current ? "Trocar vídeo" : "Enviar vídeo"}
          </Button>

          {upload !== null && (
            <div className="mt-4">
              <p className="text-sm font-medium">Enviando… {upload}%</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
                <div className="bg-brand h-full rounded-full transition-[width]" style={{ width: `${upload}%` }} />
              </div>
            </div>
          )}
          {processing && upload === null && (
            <p className="mt-4 flex items-center gap-2 text-sm font-medium">
              <Loader2 className="size-4 animate-spin text-primary" /> Convertendo o vídeo. Pode levar alguns
              minutos.
            </p>
          )}
          {job?.status === "failed" && (
            <p className="mt-4 text-sm font-medium text-destructive">{job.error}</p>
          )}
          {current && !processing && job?.status !== "failed" && upload === null && (
            <p className="mt-4 text-sm text-success">Vídeo no ar na página de vendas.</p>
          )}
        </div>
      </div>
    </section>
  );
}
