<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Deploy target is the owner's VPS (Node), not Lovable hosting: build with `NITRO_PRESET=node-server`; `deploy/install.sh` is the single install/update path. Why: the owner requires self-hosting next to another site.
- Data lives only in the VPS PostgreSQL via `pg` (`src/lib/db.server.ts`, schema in `db/schema.sql`, idempotent). Never add Supabase or Lovable Cloud. Why: explicit owner requirement.
- Node-only APIs (`child_process`, `fs`) are allowed in `*.server.ts` and server routes because of the Node target.
- No secrets or admin password in the repo; the installer generates them into `/var/www/<domain>/.env` and prompts for the admin password.
- A payment is marked paid only after `payment_check` at InfinitePay confirms it (`confirmPayment`); webhook and redirect params are never trusted alone. Why: the webhook is unsigned.
- Meta Purchase is sent server-side (`sendPurchaseEvent`) only when a lead row actually transitions to `pago`, with `event_id = order_nsu` so the browser Pixel event dedupes. `META_ACCESS_TOKEN` lives only in the VPS `.env`.
