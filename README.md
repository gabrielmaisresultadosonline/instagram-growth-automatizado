# Acessar (acessar.click)

Página de vendas, cadastro em etapas, pagamento pela InfinitePay e painel `/admin`.
Roda em uma VPS Ubuntu 24.04 LTS com PostgreSQL local.

## Instalação na VPS (comando único)

1. Troque `SEU_USUARIO/SEU_REPOSITORIO` pelo seu repositório do GitHub em `deploy/install.sh`
   (variável `REPO_URL`) e no comando abaixo.
2. Aponte o registro A de `acessar.click` (e `www`) para o IP da VPS.
3. No terminal da Hostinger, como root:

```bash
curl -fsSL https://raw.githubusercontent.com/SEU_USUARIO/SEU_REPOSITORIO/main/deploy/install.sh | sudo bash
```

O instalador pede a senha do painel `/admin` (ela não fica no GitHub), e depois configura tudo:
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

`DATABASE_URL`, `SESSION_SECRET`, `SITE_URL`, `INFINITEPAY_HANDLE`, `MEDIA_DIR`, `PORT`, `HOST`.
