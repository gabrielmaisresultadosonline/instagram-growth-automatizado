#!/usr/bin/env bash
# Instalador do Acessar para VPS Ubuntu 24.04 LTS (Hostinger).
#
# Comando único (como root):
#   curl -fsSL https://raw.githubusercontent.com/gabrielmaisresultadosonline/instagram-growth-automatizado/main/deploy/install.sh | sudo bash
#
# Tudo fica isolado do que já existe no servidor:
#   - pasta própria:            /var/www/acessar.click
#   - banco e usuário próprios: acessar_click (os outros bancos PostgreSQL não são tocados)
#   - Node.js próprio:          dentro da pasta do projeto (não altera o Node do sistema)
#   - serviço próprio:          acessar-click (systemd), em uma porta local livre
#   - site próprio no nginx (ou Apache, se for ele que já atende a porta 80)
#
# Pode ser executado de novo a qualquer momento: atualiza o código e mantém dados e senhas.
set -euo pipefail

# Repositório do projeto no GitHub.
REPO_URL="${REPO_URL:-https://github.com/gabrielmaisresultadosonline/instagram-growth-automatizado.git}"
REPO_BRANCH="${REPO_BRANCH:-main}"

DOMAIN="${DOMAIN:-acessar.click}"
ADMIN_EMAIL="${ADMIN_EMAIL:-mro@gmail.com}"
INFINITEPAY_HANDLE="${INFINITEPAY_HANDLE:-paguemro}"

BASE_DIR="/var/www/${DOMAIN}"
APP_DIR="${BASE_DIR}/app"
MEDIA_DIR="${BASE_DIR}/media"
RUNTIME_DIR="${BASE_DIR}/runtime"
ENV_FILE="${BASE_DIR}/.env"
SERVICE="acessar-click"
APP_USER="acessarclick"
DB_NAME="acessar_click"
DB_USER="acessar_click"

say() { printf '\n\033[1;35m==>\033[0m %s\n' "$*"; }
fail() { printf '\n\033[1;31mERRO:\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "Execute como root (use sudo)."

export DEBIAN_FRONTEND=noninteractive

# ---------- Senha do administrador (não fica gravada no GitHub) ----------
FIRST_INSTALL=0
[ -f "$ENV_FILE" ] || FIRST_INSTALL=1
if [ "$FIRST_INSTALL" -eq 1 ] && [ -z "${ADMIN_PASSWORD:-}" ]; then
  [ -r /dev/tty ] || fail "Informe a senha do admin: ADMIN_PASSWORD='sua-senha' antes do comando."
  printf 'Senha para o painel /admin (%s): ' "$ADMIN_EMAIL" > /dev/tty
  IFS= read -rs ADMIN_PASSWORD < /dev/tty
  printf '\n' > /dev/tty
  [ "${#ADMIN_PASSWORD}" -ge 6 ] || fail "A senha precisa ter pelo menos 6 caracteres."
fi

# ---------- Token do Facebook (API de Conversões; também não fica no GitHub) ----------
ASK_META=0
if [ ! -f "$ENV_FILE" ] || ! grep -q '^META_ACCESS_TOKEN=' "$ENV_FILE"; then ASK_META=1; fi
if [ "$ASK_META" -eq 1 ] && [ -z "${META_ACCESS_TOKEN:-}" ] && [ -r /dev/tty ]; then
  printf 'Token de acesso do Pixel do Facebook (Enter para deixar sem): ' > /dev/tty
  IFS= read -rs META_ACCESS_TOKEN < /dev/tty
  printf '\n' > /dev/tty
fi

# ---------- Pacotes ----------
say "Instalando pacotes do sistema"
apt-get update -y
apt-get install -y git curl ca-certificates unzip xz-utils openssl ffmpeg postgresql postgresql-contrib

# Servidor web: usa o que já atende a porta 80; se não houver nenhum, instala o nginx.
WEB="nginx"
if systemctl is-active --quiet apache2 && ! systemctl is-active --quiet nginx; then
  WEB="apache"
fi
if [ "$WEB" = "nginx" ]; then
  apt-get install -y nginx certbot python3-certbot-nginx
  systemctl enable --now nginx
else
  apt-get install -y certbot python3-certbot-apache
  a2enmod proxy proxy_http headers rewrite ssl >/dev/null
fi
systemctl enable --now postgresql

# ---------- Usuário e pastas ----------
say "Preparando a pasta ${BASE_DIR}"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$BASE_DIR" --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$BASE_DIR" "$MEDIA_DIR" "$RUNTIME_DIR"

# ---------- Código ----------
say "Baixando o código do GitHub"
git config --global --add safe.directory "$APP_DIR" >/dev/null 2>&1 || true
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" remote set-url origin "$REPO_URL"
  git -C "$APP_DIR" fetch --depth 1 origin "$REPO_BRANCH"
  git -C "$APP_DIR" reset --hard FETCH_HEAD
else
  rm -rf "$APP_DIR"
  git clone --depth 1 --branch "$REPO_BRANCH" "$REPO_URL" "$APP_DIR"
fi

# ---------- Node.js e Bun exclusivos deste projeto ----------
NODE_DIR="${RUNTIME_DIR}/node"
if [ ! -x "${NODE_DIR}/bin/node" ]; then
  say "Instalando Node.js 22 só para este projeto"
  case "$(uname -m)" in
    x86_64) NODE_ARCH="x64" ;;
    aarch64) NODE_ARCH="arm64" ;;
    *) fail "Arquitetura não suportada: $(uname -m)" ;;
  esac
  NODE_FILE="$(curl -fsSL https://nodejs.org/dist/latest-v22.x/SHASUMS256.txt | awk '{print $2}' | grep "linux-${NODE_ARCH}.tar.xz$" | head -n1)"
  [ -n "$NODE_FILE" ] || fail "Não foi possível localizar o Node.js para download."
  curl -fsSL "https://nodejs.org/dist/latest-v22.x/${NODE_FILE}" -o /tmp/acessar-node.tar.xz
  rm -rf "$NODE_DIR" && mkdir -p "$NODE_DIR"
  tar -xJf /tmp/acessar-node.tar.xz -C "$NODE_DIR" --strip-components=1
  rm -f /tmp/acessar-node.tar.xz
fi
BUN_DIR="${RUNTIME_DIR}/bun"
if [ ! -x "${BUN_DIR}/bin/bun" ]; then
  say "Instalando o Bun só para este projeto"
  curl -fsSL https://bun.sh/install | BUN_INSTALL="$BUN_DIR" bash >/dev/null
fi
export PATH="${NODE_DIR}/bin:${BUN_DIR}/bin:${PATH}"

# ---------- Banco de dados PostgreSQL exclusivo ----------
say "Configurando o banco PostgreSQL ${DB_NAME}"
if [ "$FIRST_INSTALL" -eq 1 ]; then
  DB_PASSWORD="$(openssl rand -hex 24)"
  SESSION_SECRET="$(openssl rand -hex 48)"
  PORT=3210
  while ss -ltn 2>/dev/null | awk '{print $4}' | grep -q ":${PORT}$"; do PORT=$((PORT + 1)); done
  PG_PORT="$(sudo -u postgres psql -tAc 'SHOW port')"

  if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'" | grep -q 1; then
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "ALTER ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASSWORD}'" >/dev/null
  else
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASSWORD}'" >/dev/null
  fi
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'" | grep -q 1; then
    sudo -u postgres createdb -O "$DB_USER" "$DB_NAME"
  fi
  # Ninguém além do usuário deste projeto entra neste banco.
  sudo -u postgres psql -v ON_ERROR_STOP=1 -c "REVOKE ALL ON DATABASE ${DB_NAME} FROM PUBLIC" >/dev/null

  umask 077
  cat > "$ENV_FILE" <<ENV
NODE_ENV=production
HOST=127.0.0.1
PORT=${PORT}
SITE_URL=https://${DOMAIN}
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@127.0.0.1:${PG_PORT}/${DB_NAME}
SESSION_SECRET=${SESSION_SECRET}
INFINITEPAY_HANDLE=${INFINITEPAY_HANDLE}
MEDIA_DIR=${MEDIA_DIR}
ENV
  umask 022
fi
if [ "$ASK_META" -eq 1 ]; then
  printf 'META_ACCESS_TOKEN=%s\n' "${META_ACCESS_TOKEN:-}" >> "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"
set -a; . "$ENV_FILE"; set +a

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "${APP_DIR}/db/schema.sql"

# ---------- Instalação e build ----------
say "Instalando dependências e gerando o site (pode levar alguns minutos)"
cd "$APP_DIR"
bun install --frozen-lockfile
NITRO_PRESET=node-server bun run build
[ -f "${APP_DIR}/.output/server/index.mjs" ] || fail "O build não gerou .output/server/index.mjs."

if [ -n "${ADMIN_PASSWORD:-}" ]; then
  ADMIN_EMAIL="$ADMIN_EMAIL" ADMIN_PASSWORD="$ADMIN_PASSWORD" node scripts/create-admin.mjs
fi

chown -R "$APP_USER":"$APP_USER" "$BASE_DIR"
chmod 755 "$BASE_DIR" "$MEDIA_DIR"

# ---------- Serviço ----------
say "Criando o serviço ${SERVICE}"
cat > "/etc/systemd/system/${SERVICE}.service" <<UNIT
[Unit]
Description=Acessar (${DOMAIN})
After=network.target postgresql.service

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=${NODE_DIR}/bin/node ${APP_DIR}/.output/server/index.mjs
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
systemctl restart "$SERVICE"

# ---------- Site no servidor web ----------
say "Configurando ${DOMAIN} no ${WEB}"
if [ "$WEB" = "nginx" ]; then
  CONF="/etc/nginx/sites-available/${DOMAIN}.conf"
  # Não sobrescreve a configuração depois que o certbot já ativou o SSL nela.
  if [ ! -f "$CONF" ] || ! grep -q "ssl_certificate" "$CONF"; then
    cat > "$CONF" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN} www.${DOMAIN};

    client_max_body_size 2g;

    # Vídeos convertidos, entregues direto do disco.
    location /media/ {
        alias ${MEDIA_DIR}/;
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files \$uri =404;
    }

    location / {
        proxy_pass http://127.0.0.1:${PORT};
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_request_buffering off;
        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
    }
}
NGINX
  fi
  ln -sf "$CONF" "/etc/nginx/sites-enabled/${DOMAIN}.conf"
  nginx -t
  systemctl reload nginx
else
  CONF="/etc/apache2/sites-available/${DOMAIN}.conf"
  cat > "$CONF" <<APACHE
<VirtualHost *:80>
    ServerName ${DOMAIN}
    ServerAlias www.${DOMAIN}

    LimitRequestBody 2147483647
    ProxyPreserveHost On
    ProxyTimeout 3600
    RequestHeader set X-Forwarded-Proto expr=%{REQUEST_SCHEME}

    Alias /media ${MEDIA_DIR}
    <Directory ${MEDIA_DIR}>
        Require all granted
        Options -Indexes
        Header set Cache-Control "public, max-age=31536000, immutable"
    </Directory>

    ProxyPass /media !
    ProxyPass / http://127.0.0.1:${PORT}/
    ProxyPassReverse / http://127.0.0.1:${PORT}/
</VirtualHost>
APACHE
  a2ensite "${DOMAIN}.conf" >/dev/null
  apache2ctl configtest
  systemctl reload apache2
fi

# ---------- SSL (Let's Encrypt) ----------
say "Ativando o SSL (https)"
SERVER_IP="$(curl -fsS4 https://api.ipify.org || true)"
CERT_DOMAINS=()
for d in "$DOMAIN" "www.${DOMAIN}"; do
  if getent ahostsv4 "$d" | awk '{print $1}' | grep -qx "$SERVER_IP"; then
    CERT_DOMAINS+=("-d" "$d")
  fi
done
SSL_OK=0
if [ "${#CERT_DOMAINS[@]}" -gt 0 ] && [ -n "$SERVER_IP" ]; then
  if certbot "--${WEB}" "${CERT_DOMAINS[@]}" --non-interactive --agree-tos \
      --register-unsafely-without-email --redirect --expand; then
    SSL_OK=1
  fi
fi

# ---------- Conferência final ----------
sleep 2
if ! curl -fsS -o /dev/null "http://127.0.0.1:${PORT}/"; then
  journalctl -u "$SERVICE" -n 30 --no-pager || true
  fail "O site não respondeu na porta ${PORT}. Veja o registro acima."
fi

say "Instalação concluída"
if [ "$SSL_OK" -eq 1 ]; then
  echo "Site:   https://${DOMAIN}"
  echo "Admin:  https://${DOMAIN}/admin  (${ADMIN_EMAIL})"
else
  echo "O site está rodando, mas o SSL não foi ativado: o domínio ${DOMAIN} ainda não aponta para este servidor (${SERVER_IP:-IP desconhecido})."
  echo "Aponte o registro A do domínio para esse IP e rode este instalador de novo."
fi
echo "Registros do sistema:  journalctl -u ${SERVICE} -f"
echo "Atualizar o site:      rode este mesmo comando de instalação novamente"
