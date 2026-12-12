# Publicação numa VM com a Cloudflare na frente

Tudo roda numa VM Linux com Docker: SQL Server Express, API .NET, front (nginx) e Caddy (HTTPS). A Cloudflare fica na
frente como proxy gratuito (DNS com a "nuvem laranja"): HTTPS para o visitante, cache dos arquivos do front e o IP da VM
escondido.

```
Navegador ──HTTPS──► Cloudflare ──HTTPS (certificado de origem)──► VM :443 Caddy ──► nginx (front)
                                                                                     └─ /api ──► API ──► SQL Server
```

Custo de referência: VM Hostinger KVM 1/KVM 2 (4/8 GB; preço promocional com contrato longo, a renovação é mais cara)
ou Hetzner CX22 (4 GB, ~€ 4,5/mês)/CX32 (8 GB, ~€ 7–8/mês) + domínio (~R$ 40/ano no
registro.br). A Cloudflare é grátis.

Arquivos: `docker-compose.prod.yml` (raiz), `deploy/Caddyfile`, `deploy/.env.example`, `deploy/setup-vm.sh`,
`deploy/deploy.sh`, `deploy/backup.sh`, `deploy/cloudflare-firewall.sh`, `deploy/setup-ci-key.sh`,
`deploy/ci-deploy.sh` e
`.github/workflows/deploy.yml` (publicação pelo GitHub Actions).

## 1. Domínio e Cloudflare

1. Compre o domínio (ex.: registro.br).
2. Crie uma conta na Cloudflare, adicione o domínio no plano **Free** e troque os servidores DNS no registro.br pelos
   dois que a Cloudflare indicar. Espere o domínio ficar "Active".
3. **SSL/TLS → Overview**: modo **Full (strict)**.
4. **SSL/TLS → Edge Certificates**: ligue **Always Use HTTPS**.
5. **SSL/TLS → Origin Server → Create Certificate**: chave RSA, hostnames `seudominio.com.br` e `*.seudominio.com.br`,
   validade 15 anos. Guarde o **Origin Certificate** (vira `origin.pem`) e a **Private Key** (vira `origin.key`): a
   chave só aparece nessa tela.

## 2. VM (qualquer provedor: Hostinger, Hetzner...)

1. Crie uma VM **Ubuntu 24.04** puro (sem painel como CloudPanel/cPanel e sem template "Docker"), **x86** (a imagem do
   SQL Server não roda em ARM), com 4 GB de RAM ou mais e a sua chave SSH. Exemplos: Hostinger **KVM 1/KVM 2**
   (tem datacenter em São Paulo), Hetzner **CX22/CX32** (ou os sucessores CX23/CX33).
2. Firewall do painel do provedor (opcional, camada extra): entrada TCP 22 do seu IP e TCP 443 só dos IPs da
   Cloudflare (https://www.cloudflare.com/ips/). Não é obrigatório: o `setup-vm.sh` já fecha o 443 para quem não é
   Cloudflare dentro da VM (ver "Segurança").
3. Na Cloudflare, **DNS → Records**: registro `A`, nome `crm` (ou `@`), valor = IP da VM, **Proxied** (nuvem laranja).

## 3. Código na VM

O repositório é privado: use uma *deploy key* só de leitura.

```bash
ssh root@IP_DA_VM
ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519 -N "" -C "mvp-crm-vm"
cat ~/.ssh/id_ed25519.pub
# GitHub → repositório → Settings → Deploy keys → Add deploy key (sem "Allow write access"), cole a chave
git clone git@github.com:filipe-resende/mvp-crm.git /opt/mvp-crm
cd /opt/mvp-crm
sudo bash deploy/setup-vm.sh
```

O `setup-vm.sh` instala o Docker, as atualizações automáticas de segurança, o firewall interno (22 e 443), a restrição
do 443 aos IPs da Cloudflare, 2 GB de swap e o backup diário às 03:00.

## 4. Configuração e primeira subida

```bash
cd /opt/mvp-crm
cp deploy/.env.example .env
echo "Crm@$(openssl rand -hex 16)"   # senha do sa  → MSSQL_SA_PASSWORD
openssl rand -base64 48              # chave JWT    → JWT_SIGNING_KEY
nano .env                            # DOMAIN, MSSQL_SA_PASSWORD, JWT_SIGNING_KEY (e MSSQL_MEMORY_LIMIT_MB=4096 na CX32)
nano deploy/certs/origin.pem         # cole o Origin Certificate da Cloudflare
nano deploy/certs/origin.key         # cole a Private Key
chmod 600 .env deploy/certs/*
bash deploy/deploy.sh
```

A primeira subida compila a API e o front na própria VM (alguns minutos). A API aplica as migrations e cria a carga base
e os logins de teste (`*@mvpcrm.dev`, senha `demo1234`). Cada um deles (e todo membro cadastrado pela gerência) é
obrigado a **trocar a senha no primeiro acesso** (`Seed__DevUsersMustChangePassword`): entre com cada login de teste
logo após a subida e defina a senha antes de divulgar o endereço.

Abra `https://crm.seudominio.com.br`.

## 5. Publicar uma release pelo GitHub Actions

O workflow `.github/workflows/deploy.yml` entra na VM por SSH e roda o deploy da versão pedida. A chave que ele usa só
consegue fazer isso (comando forçado `deploy/ci-deploy.sh`, sem terminal nem túneis): se vazar, ninguém entra no
servidor com ela.

Uma vez, depois da primeira subida:

```bash
cd /opt/mvp-crm
sudo bash deploy/setup-ci-key.sh
```

O script mostra 3 valores. Cadastre cada um em GitHub → repositório → **Settings → Secrets and variables → Actions →
New repository secret**: `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS` e `DEPLOY_SSH_KEY` (a chave inteira, com as linhas
`BEGIN` e `END`). A chave privada não fica salva na VM; para trocá-la, rode o script de novo e atualize o secret.

Para publicar:

```powershell
git push                          # o código precisa estar no GitHub
git tag v1.0.0                    # versão nova: v1.0.1, v1.1.0...
git push origin v1.0.0
```

Ou, sem tag: **Actions → Deploy → Run workflow** e informe a tag ou a branch (padrão `main`). Acompanhe em **Actions**;
o deploy leva alguns minutos (o build roda na VM). Um deploy espera o anterior terminar.

Para voltar a uma versão anterior: **Run workflow** com a tag antiga (ex.: `v1.0.0`). Atenção: migrations do banco não
são desfeitas; uma versão antiga roda sobre o banco já migrado.

A VM fica na versão publicada (checkout desanexado da tag). Mudanças feitas à mão em arquivos versionados na VM são
descartadas no deploy; o `.env`, os certificados e `deploy/secrets/` não são versionados e ficam.

## Dia a dia

| O quê | Comando (em `/opt/mvp-crm`) |
|---|---|
| Publicar pelo GitHub | `git tag v1.2.0 && git push origin v1.2.0` (ou Actions → Deploy → Run workflow) |
| Publicar direto na VM | `bash deploy/deploy.sh` (main) ou `bash deploy/deploy.sh v1.2.0` |
| Ver o estado | `docker compose -f docker-compose.prod.yml ps` |
| Logs da API | `docker compose -f docker-compose.prod.yml logs -f api` |
| Backup na hora | `bash deploy/backup.sh` |
| Reiniciar tudo | `docker compose -f docker-compose.prod.yml restart` |

Só o que está **commitado e enviado ao GitHub** chega à VM.

Os scripts são chamados sempre com `bash deploy/...` (o bit de execução se perde em commits feitos no Windows).

## Backup e restauração

Os backups ficam em `/opt/mvp-crm-backups` (últimos 7 dias). Copie de vez em quando para fora da VM
(`scp root@IP:/opt/mvp-crm-backups/*.bak .`) ou ligue os backups/snapshots do provedor (na Hetzner, +20% do preço da VM).

Restaurar um `.bak` (para a API antes):

```bash
docker compose -f docker-compose.prod.yml stop api
docker compose -f docker-compose.prod.yml exec -T sqlserver bash -c \
  '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -b -Q \
   "ALTER DATABASE [CrmApp] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
    RESTORE DATABASE [CrmApp] FROM DISK = N'"'"'/var/opt/mssql/backup/CrmApp-AAAAMMDD-HHMM.bak'"'"' WITH REPLACE;
    ALTER DATABASE [CrmApp] SET MULTI_USER;"'
docker compose -f docker-compose.prod.yml start api
```

## Observações

- **SQL Server Express**: gratuito também em produção, com limite de 10 GB por banco e ~1,4 GB de cache. O Developer
  (usado no `docker-compose.yml` de desenvolvimento) não pode ser usado em produção.
- **Tempo limite da Cloudflare**: 100 s por requisição no plano Free. Uma importação de planilha muito grande que passe
  disso aparece como erro 524 na tela, embora a API termine o trabalho.
- **Tamanho de envio**: até 100 MB pela Cloudflare e 50 MB pelo nginx (a planilha aceita até 10 MB).
- **Planilha do Meta Ads**: copie a chave JSON da service account para `deploy/secrets/google-service-account.json` e
  descomente `GOOGLE_CREDENTIALS_PATH` no `.env`. No projeto do Google Cloud da chave, ative a **Google Sheets API** e a
  **Google Drive API** (a segunda é a que acha as planilhas só compartilhadas, sem colar link).
- Swagger/Scalar não existem em produção (`ASPNETCORE_ENVIRONMENT=Production`).
- **SQL à mão no banco**: use `sqlcmd` com `-I` (liga `QUOTED_IDENTIFIER`; sem ele, `UPDATE`/`INSERT` em tabelas com
  índice filtrado, como `Accounts`, falham com o erro 1934) e `-f 65001` (UTF-8, para acentos):
  `docker compose -f docker-compose.prod.yml exec -T sqlserver bash -c '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -I -b -f 65001 -d CrmApp'`.
  Nome e e-mail de quem entra ficam em `Users` (login) **e** `Accounts` (conta da equipe): altere os dois juntos.

## Segurança

- **Aplicação**: limite de 10 logins por minuto por IP e bloqueio de 15 min do e-mail depois de 5 senhas erradas
  (429); troca de senha obrigatória para senha definida por outra pessoa; trocar a senha encerra as outras sessões.
- **443 só para a Cloudflare** (`deploy/cloudflare-firewall.sh`): as portas publicadas pelo Docker não passam pelo
  `ufw`, então o script cria a chain `MVP-CF` (um `RETURN` por faixa da Cloudflare e `DROP` no fim) e a liga no
  `DOCKER-USER` (tráfego publicado pelo Docker) e no `INPUT` (IPv6 pelo docker-proxy), em IPv4 e IPv6. O
  `setup-vm.sh` instala o script em `/usr/local/sbin/mvp-crm-cloudflare-firewall` e o serviço
  `mvp-crm-cloudflare-firewall` (na subida da VM e a cada reinício do Docker), mais o timer
  `mvp-crm-cloudflare-firewall-refresh` (lista de IPs atualizada uma vez por dia; sem rede, usa a última salva em
  `/etc/mvp-crm/`). Ver as regras: `sudo mvp-crm-cloudflare-firewall --status`. Teste: `curl -k https://IP_DA_VM`
  de fora deve ficar sem resposta, e o site pelo domínio deve abrir. Mudou o script? Rode `sudo bash
  deploy/setup-vm.sh` de novo (ele reinstala a cópia em `/usr/local/sbin`).
- **Caddy** (`deploy/Caddyfile`): HSTS, CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy` e `Permissions-Policy`.
  Se uma tela nova carregar algo de outro domínio (script, fonte, API), libere-o na CSP; o console do navegador mostra
  o que foi bloqueado.
- **Cloudflare (grátis, no painel)**:
  - *Security → WAF → Rate limiting rules*: uma regra para `URI Path equals /api/auth/login`, por exemplo 20
    requisições em 1 minuto por IP → Block por 10 minutos (o plano Free permite uma regra).
  - *Security → Bots*: ligue o **Bot Fight Mode**.
  - *Security → WAF → Managed rules*: deixe ligadas as regras gerenciadas gratuitas.
- **Atualizações**: o `deploy.sh` baixa as imagens base atualizadas (SQL Server, Caddy, .NET, Node, nginx) a cada
  publicação; publique pelo menos uma vez por mês, mesmo sem mudança no código, para pegar as correções de segurança.
