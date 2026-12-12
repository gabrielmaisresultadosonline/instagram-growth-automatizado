import { Link } from "@tanstack/react-router";

export function Logo() {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5" aria-label="Acessar — início">
      <span className="bg-brand grid size-9 place-items-center rounded-xl shadow-glow">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 15l7-8 7 8" />
        </svg>
      </span>
      <span className="font-display text-xl font-bold tracking-tight">Acessar</span>
    </Link>
  );
}
