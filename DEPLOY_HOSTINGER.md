# Publicacao na Hostinger

> Documentacao central de operacao, execucao local, API, backup e diagnostico: [deploy/README.md](deploy/README.md).

## Arquitetura recomendada

- Frontend React: hospedagem web da Hostinger, como arquivos estaticos.
- API FastAPI: VPS Hostinger, pois precisa de um processo Python permanente.
- Banco: PostgreSQL acessivel pela API.
- Uploads de notas fiscais: servico configurado em `OBJECT_STORAGE_URL`.

Hospedagem compartilhada sozinha nao e suficiente para executar este backend FastAPI.

## 1. Preparar o VPS

No VPS Ubuntu:

```bash
sudo apt update
sudo apt install -y python3-venv nginx postgresql-client git
sudo adduser --system --group assetguard
sudo mkdir -p /var/www
sudo chown assetguard:assetguard /var/www
```

Envie o projeto para `/var/www/assetguard` por Git, SFTP ou pelo painel. Nao envie `backend/.env` nem `frontend/node_modules`.

```bash
sudo -u assetguard git clone URL_DO_REPOSITORIO /var/www/assetguard
cd /var/www/assetguard/backend
sudo -u assetguard python3 -m venv .venv
sudo -u assetguard .venv/bin/pip install --upgrade pip
sudo -u assetguard .venv/bin/pip install -r requirements.txt
sudo -u assetguard cp .env.example .env
sudo nano .env
```

Preencha `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGINS`, `FRONTEND_URL` e `OBJECT_STORAGE_URL` quando houver armazenamento de arquivos.

Gere o segredo JWT com:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
```

## 2. Publicar a API

Edite `deploy/assetguard-api.nginx.conf`, trocando `api.example.com` pelo subdominio real, e instale:

```bash
sudo cp deploy/assetguard-api.service /etc/systemd/system/
sudo cp deploy/assetguard-api.nginx.conf /etc/nginx/sites-available/assetguard-api
sudo ln -s /etc/nginx/sites-available/assetguard-api /etc/nginx/sites-enabled/assetguard-api
sudo nginx -t
sudo systemctl daemon-reload
sudo systemctl enable --now assetguard-api
sudo systemctl reload nginx
```

Configure o DNS `api.seudominio.com` apontando para o IP do VPS e ative HTTPS:

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.seudominio.com
```

Teste:

```bash
curl -f https://api.seudominio.com/docs
sudo systemctl status assetguard-api
sudo journalctl -u assetguard-api -n 100 --no-pager
```

## 3. Publicar o frontend

Na maquina de desenvolvimento, dentro de `frontend`, crie `.env.production` com:

```env
REACT_APP_BACKEND_URL=https://api.seudominio.com
```

Gere o pacote:

```powershell
npm.cmd ci
npm.cmd run build
```

Envie **o conteudo** de `frontend/build` para `public_html` da Hostinger. Configure o dominio principal para essa pasta e ative SSL.

## 4. Checklist de seguranca

- Trocar a senha administrativa antes de abrir o sistema.
- Nunca publicar `.env`, senhas ou tokens.
- Usar `CORS_ORIGINS` com o dominio real, nunca `*`.
- Restringir a porta 5432 ao VPS ou usar o banco privado da Hostinger.
- Fazer backup diario do PostgreSQL e do armazenamento de notas fiscais.
- Confirmar que `https://api.seudominio.com/docs` e o login funcionam antes de divulgar o dominio.

## Atualizacoes futuras

```bash
cd /var/www/assetguard
sudo -u assetguard git pull
sudo -u assetguard backend/.venv/bin/pip install -r backend/requirements.txt
sudo systemctl restart assetguard-api
```

Para o frontend, gere um novo `build` e substitua o conteudo de `public_html`.