# AssetGuard - Documentacao de Deploy e Operacao

Este diretorio concentra os arquivos para executar, publicar e manter o AssetGuard.

## Arquivos deste diretorio

- `local-deploy.ps1`: prepara o ambiente Windows e inicia backend e frontend localmente.
- `assetguard-api.service`: unidade systemd para manter a API FastAPI ativa no VPS.
- `assetguard-api.nginx.conf`: proxy reverso Nginx para a API.
- `../DEPLOY_HOSTINGER.md`: passo a passo completo de publicacao na Hostinger.

## Arquitetura

- Frontend: React com Create React App e CRACO.
- Backend: FastAPI com Uvicorn.
- Banco: PostgreSQL usando SQLAlchemy Async e asyncpg.
- Autenticacao: JWT e cookie de sessao.
- Auditoria: registro de alteracoes com autor, data/hora, justificativa e antes/depois.
- Arquivos: armazenamento configurado por `OBJECT_STORAGE_URL`.

O backend e o frontend sao processos separados. O frontend chama a API pelo prefixo `/api` em desenvolvimento e por `REACT_APP_BACKEND_URL` em producao.

## Execucao local no Windows

### Requisitos

- Python 3.12 ou superior.
- Node.js 18 ou superior.
- PostgreSQL em execucao.
- Banco PostgreSQL acessivel pela API.

### Configurar o banco

Crie um banco vazio, por exemplo `assetguard`, e um usuario com permissao nesse banco. A API cria as tabelas logicas automaticamente na inicializacao.

### Configurar o backend

Copie `backend/.env.example` para `backend/.env` e preencha:

```env
DATABASE_URL=postgresql+asyncpg://usuario:senha@localhost:5432/assetguard
JWT_SECRET=gere-uma-chave-longa-e-aleatoria
CORS_ORIGINS=http://localhost:3000
FRONTEND_URL=http://localhost:3000
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=troque-esta-senha
```

`OBJECT_STORAGE_URL` e opcional. Ele e necessario para upload de notas fiscais.

### Iniciar

Na raiz do projeto:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\deploy\local-deploy.ps1
```

Enderecos locais:

- Frontend: `http://localhost:3000`
- API: `http://localhost:8000`
- Swagger/OpenAPI: `http://localhost:8000/docs`

O script grava os logs na raiz:

- `backend-local.log`
- `backend-local-error.log`
- `frontend-local.log`
- `frontend-local-error.log`

Para iniciar manualmente:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
py -3 -m uvicorn server:app --host 127.0.0.1 --port 8000
```

Em outro terminal:

```powershell
cd frontend
npm.cmd ci
npm.cmd start
```

## Publicacao na Hostinger/VPS

Consulte o guia completo em [DEPLOY_HOSTINGER.md](../DEPLOY_HOSTINGER.md).

Resumo:

1. Instalar Python, venv, Nginx, cliente PostgreSQL e Git no VPS.
2. Publicar o projeto em `/var/www/assetguard`.
3. Criar `backend/.venv` e instalar `backend/requirements.txt`.
4. Configurar `backend/.env` no servidor.
5. Instalar `assetguard-api.service` no systemd.
6. Configurar `assetguard-api.nginx.conf` com o dominio real.
7. Ativar HTTPS com Certbot.
8. Criar o build do frontend e enviar `frontend/build` para a hospedagem web.

Comandos de atualizacao no VPS:

```bash
cd /var/www/assetguard
sudo -u assetguard git pull
sudo -u assetguard backend/.venv/bin/pip install -r backend/requirements.txt
sudo systemctl restart assetguard-api
```

## Variaveis de ambiente

| Variavel | Obrigatoria | Uso |
|---|---:|---|
| `DATABASE_URL` | Sim | Conexao PostgreSQL async. |
| `JWT_SECRET` | Sim | Assinatura dos tokens JWT. |
| `ADMIN_EMAIL` | Sim | E-mail inicial do administrador. |
| `ADMIN_PASSWORD` | Sim | Senha inicial do administrador. |
| `CORS_ORIGINS` | Recomendado | Origens autorizadas, separadas por virgula. |
| `FRONTEND_URL` | Recomendado | URL publica do frontend. |
| `OBJECT_STORAGE_URL` | Opcional | Servico de armazenamento de arquivos. |
| `MONGO_URL` | Apenas migracao | Origem do MongoDB antigo. |
| `DB_NAME` | Apenas migracao | Banco MongoDB antigo. |

Nunca publique `.env`, senhas, tokens ou credenciais no repositorio.

## Funcionalidades principais

### Equipamentos

Permite cadastrar, consultar, editar, remover e importar equipamentos por CSV. A visualizacao usa o icone de olho e nao entra em modo de edicao. Alteracoes exigem permissao e justificativa.

### Manutencoes

Cada manutencao possui equipamento, tipo, descricao, datas, custo, tecnico, local e status.

Status disponiveis:

- `Aguardando Inicio`
- `Em Manutencao`
- `Aguardando Pecas`
- `Em Analise`
- `Manutencao Finalizada`

A alteracao do status ocorre no formulario de edicao e fica registrada na auditoria com:

- usuario responsavel;
- data e hora;
- status anterior;
- novo status;
- justificativa.

### Relatorios

A tela de relatorios permite filtrar por periodo, local, tipo, status, equipamento, tecnico e custo. O botao `Gerar relatorio` abre um formulario detalhado com resumo e tabela. `Imprimir relatorio` imprime somente o documento, sem a tela de filtros.

### Perfil do usuario

O bloco de usuario no rodape da barra lateral abre o painel lateral de perfil. Nele e possivel alterar:

- nome completo;
- data de nascimento pelo calendario nativo;
- foto com pre-visualizacao;
- senha.

As alteracoes sao salvas pelo endpoint `/api/auth/profile`.

### Administracao e backup

A engrenagem aparece somente para administradores. A opcao de backup gera `assetguard-backup.zip` pelo endpoint `/api/admin/backup`, contendo arquivos JSON das colecoes do sistema.

O backup deve ser armazenado em local seguro e testado periodicamente.

## API principal

A documentacao interativa completa fica em `/docs` quando a API esta em execucao.

| Metodo | Endpoint | Funcao |
|---|---|---|
| `POST` | `/api/auth/login` | Login. |
| `GET` | `/api/auth/me` | Usuario autenticado. |
| `PUT` | `/api/auth/profile` | Atualiza perfil e avatar. |
| `POST` | `/api/auth/change-password` | Altera senha. |
| `GET` | `/api/dashboard` | Indicadores e registros recentes. |
| `GET` | `/api/equipment` | Lista equipamentos. |
| `POST` | `/api/equipment` | Cria equipamento. |
| `GET` | `/api/maintenance` | Lista manutencoes. |
| `POST` | `/api/maintenance` | Cria manutencao. |
| `PUT` | `/api/maintenance/{id}` | Edita manutencao com justificativa. |
| `GET` | `/api/maintenance/report` | Gera dados filtrados do relatorio. |
| `GET` | `/api/admin/backup` | Baixa backup ZIP para administrador. |
| `GET` | `/api/audit-logs` | Consulta a trilha de auditoria. |

## Banco de dados

O armazenamento PostgreSQL usa uma tabela de documentos com colecoes logicas:

- `users`
- `equipment`
- `warranties`
- `maintenance`
- `audit_logs`
- `files`

O backend inicializa a estrutura na subida. Dados legados do MongoDB podem ser copiados com:

```powershell
cd backend
py -3 migrate_mongodb.py
```

Esse comando exige `MONGO_URL` e `DB_NAME` e nao apaga a origem.

## Seguranca e operacao

- Troque `ADMIN_PASSWORD` antes de disponibilizar o sistema.
- Gere `JWT_SECRET` aleatorio e longo.
- Use HTTPS em producao.
- Restrinja `CORS_ORIGINS` aos dominios reais.
- Nao use `CORS_ORIGINS=*` em producao.
- Restrinja o acesso externo ao PostgreSQL.
- Faca backup diario do banco e do armazenamento de arquivos.
- Revise periodicamente a tela de auditoria.
- Nao compartilhe arquivos `.env` ou backups publicamente.

## Diagnostico rapido

API indisponivel:

```bash
sudo systemctl status assetguard-api
sudo journalctl -u assetguard-api -n 100 --no-pager
curl -f https://api.seudominio.com/docs
```

Frontend sem dados:

1. Confirme se `REACT_APP_BACKEND_URL` aponta para a API.
2. Confirme `CORS_ORIGINS` e `FRONTEND_URL`.
3. Verifique o console do navegador.
4. Verifique os logs da API.

Erro de banco:

1. Confirme se o PostgreSQL esta ativo.
2. Teste a `DATABASE_URL`.
3. Confira usuario, senha, host, porta e nome do banco.

## Testes

Backend:

```powershell
cd backend
pytest
```

Frontend:

```powershell
cd frontend
npm.cmd test
```

Build de producao:

```powershell
cd frontend
npm.cmd run build
```

## Manutencao da documentacao

Atualize este arquivo sempre que houver mudanca em:

- portas ou dominios;
- variaveis de ambiente;
- endpoints;
- permissoes;
- formato de backup;
- comandos de deploy;
- fluxos de usuario.
