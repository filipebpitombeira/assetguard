# AssetGuard

Sistema web de gestão de ativos de TI: inventário de equipamentos, garantias, manutenções, alertas de vencimento e uma trilha de auditoria para cada alteração.

Feito para equipes de TI que hoje controlam esses dados em planilhas e precisam saber, a qualquer momento, quais equipamentos têm garantia vencendo, quanto se gastou em manutenção e quem alterou cada registro.

![Visão geral do AssetGuard](docs/screenshots/02-dashboard.png)

> As telas usam dados fictícios de demonstração.

## Funcionalidades

- **Inventário de equipamentos** com patrimônio, tipo, marca e modelo, número de série, data de compra e status. Importação em lote por CSV.
- **Garantias** com cálculo automático de vencidas e a vencer nos próximos 30 dias, e anexo da nota fiscal (upload de PDF/imagem ou link externo).
- **Manutenções** com histórico, custos, status e relatório.
- **Dashboard** com totais, distribuição por status, alertas, custos mensais e registros recentes.
- **Empresas** com consulta de CNPJ e preenchimento de endereço pelo CEP.
- **Controle de acesso por perfil** (Administrador, Gestor, Técnico e Consulta), com permissões aplicadas na API: sem permissão, a resposta é 403.
- **Edição justificada e auditoria:** toda edição de equipamento, garantia ou manutenção exige uma justificativa e grava um registro com autor, data e o antes/depois. O Administrador consulta esses registros numa tela própria, com filtros e comparação visual.
- **Gestão de usuários** com permissões individuais, ativação, redefinição de senha e troca de senha pelo próprio usuário.

## Telas

| Login | Equipamentos |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Equipamentos](docs/screenshots/03-equipamentos.png) |

| Garantias | Manutenções |
|---|---|
| ![Garantias](docs/screenshots/04-garantias.png) | ![Manutenções](docs/screenshots/05-manutencoes.png) |

| Relatório de manutenções | Trilha de auditoria |
|---|---|
| ![Relatório de manutenções](docs/screenshots/06-relatorio-manutencoes.png) | ![Auditoria](docs/screenshots/09-auditoria.png) |

| Empresas | Usuários e permissões |
|---|---|
| ![Empresas](docs/screenshots/07-empresas.png) | ![Usuários](docs/screenshots/08-usuarios.png) |

<p align="center"><img src="docs/screenshots/10-mobile.png" alt="Visão geral no celular" width="300"></p>

## Tecnologias

| Camada | Tecnologia |
|---|---|
| Frontend | React (Create React App + CRACO), Tailwind CSS, componentes shadcn/ui |
| Backend | Python, FastAPI, Uvicorn, Pydantic |
| Banco de dados | PostgreSQL com SQLAlchemy Async e asyncpg |
| Autenticação | JWT em header e cookie de sessão, senhas com bcrypt |
| Testes | pytest |
| Deploy | Nginx + systemd em VPS (arquivos em [`deploy/`](deploy/)) |

## Arquitetura

```
Navegador (React)  ──HTTP /api──>  FastAPI  ──asyncpg──>  PostgreSQL
                                      │
                                      └──> armazenamento de arquivos (notas fiscais)
```

O frontend e o backend são processos separados. Todas as rotas da API ficam sob `/api` e a documentação interativa é gerada automaticamente pelo FastAPI em `/docs`.

## Como executar localmente

Requisitos: Python 3.12+, Node.js 18+ e PostgreSQL.

1. Crie um banco vazio no PostgreSQL, por exemplo `assetguard`.
2. Copie `backend/.env.example` para `backend/.env` e preencha a conexão com o banco, o `JWT_SECRET` e o e-mail e a senha do administrador inicial.
3. No Windows, rode a partir da raiz do projeto:

   ```powershell
   Set-ExecutionPolicy -Scope Process Bypass
   .\deploy\local-deploy.ps1
   ```

   O script prepara o ambiente Python, instala as dependências e inicia os dois processos.

4. Acesse:
   - Aplicação: http://localhost:3000
   - API (Swagger): http://localhost:8000/docs

As tabelas são criadas automaticamente na primeira inicialização da API, junto com o usuário administrador definido no `.env`.

Para executar manualmente, ou para publicar em um servidor, veja [`deploy/README.md`](deploy/README.md) e [`DEPLOY_HOSTINGER.md`](DEPLOY_HOSTINGER.md).

## Testes

Os testes de API ficam em [`backend/tests`](backend/tests) e rodam contra uma API em execução:

```powershell
cd backend
$env:REACT_APP_BACKEND_URL = "http://localhost:8000"
$env:ADMIN_EMAIL = "admin@example.com"
$env:ADMIN_PASSWORD = "sua-senha"
pytest
```

## Autor

Desenvolvido por **Filipe Pitombeira** · FLTEC.
