-- Banco exclusivo deste projeto. Pode ser reaplicado sem perder dados.
CREATE TABLE IF NOT EXISTS leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instagram text NOT NULL,
  full_name text,
  whatsapp text,
  plan_id text,
  amount_cents integer,
  status text NOT NULL DEFAULT 'cadastro'
    CHECK (status IN ('cadastro', 'aguardando', 'pago', 'ativado')),
  order_nsu text UNIQUE,
  checkout_url text,
  invoice_slug text,
  transaction_nsu text,
  capture_method text,
  paid_amount_cents integer,
  receipt_url text,
  paid_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leads_status_created_idx ON leads (status, created_at DESC);
CREATE INDEX IF NOT EXISTS leads_created_idx ON leads (created_at DESC);

CREATE TABLE IF NOT EXISTS admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Dados usados para o Facebook reconhecer a compra (API de Conversões).
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fbp text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fbc text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS client_ip text;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS user_agent text;
