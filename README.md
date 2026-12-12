# Acessar (acessar.click)

Página de vendas, cadastro em etapas, pagamento pela InfinitePay e painel `/admin`.
Roda em uma VPS Ubuntu 24.04 LTS com PostgreSQL local.

## Instalação na VPS (comando único)

1. Envie este projeto para o repositório do GitHub (ele precisa estar público para o comando abaixo).
2. Aponte o registro A de `acessar.click` (e `www`) para o IP da VPS.
3. No terminal da Hostinger, como root:

```bash
curl -fsSL https://raw.githubusercontent.com/gabrielmaisresultadosonline/instagram-growth-automatizado/main/deploy/install.sh | sudo bash
```

O instalador pede a senha do painel `/admin` e o token do Pixel do Facebook (eles não ficam no GitHub),
e depois configura tudo:
pasta própria em `/var/www/acessar.click`, banco e usuário PostgreSQL exclusivos (`acessar_click`),
Node.js exclusivo do projeto, serviço `acessar-click`, site no nginx e SSL.
Nada do outro site ou dos outros bancos do servidor é alterado.

Para atualizar depois de mudar o código, rode o mesmo comando de novo. Dados e senhas são mantidos.

Para trocar a senha do admin:

```bash
cd /var/www/acessar.click/app && set -a && . ../.env && set +a && \
  ADMIN_EMAIL=mro@gmail.com ADMIN_PASSWORD='nova-senha' ../runtime/node/bin/node scripts/create-admin.mjs
```

## Variáveis (`/var/www/acessar.click/.env`)

`DATABASE_URL`, `SESSION_SECRET`, `SITE_URL`, `INFINITEPAY_HANDLE`, `META_ACCESS_TOKEN`, `MEDIA_DIR`, `PORT`, `HOST`.
