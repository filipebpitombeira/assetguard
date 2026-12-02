# AssetGuard — PRD vivo
_Desenvolvido por Filipe Pitombeira · FLTEC_

## Contexto original
Sistema web interno para gestão de ativos de TI, com equipamentos, garantias, manutenções, alertas de vencimento, dashboard e importação CSV. O sistema deve poder ser levado futuramente para a Hostinger.

## Personas
- **Administrador de TI:** cadastra equipamentos, controla acessos e audita alterações.
- **Gestor:** acompanha indicadores e faz edições auditadas quando necessário.
- **Técnico:** registra manutenções e consulta o histórico.
- **Consulta:** somente visualiza o dashboard.

## Decisões de arquitetura
- Frontend React (CRA/CRACO) com layout responsivo em português.
- Backend FastAPI em `0.0.0.0:8001`.
- MongoDB usando exclusivamente `MONGO_URL` e `DB_NAME` existentes.
- Autenticação local por e-mail e senha com JWT + cookies (bearer tem prioridade).
- API sob `/api`, com token no header para suportar rede interna e hospedagem futura.
- IDs de negócio em UUID e respostas sem `_id` do MongoDB.
- Trilha de auditoria imutável para toda edição de ativos, garantias e manutenções.

## Requisitos centrais
- Inventário com patrimônio, tipo, marca/modelo, série, compra e status.
- Garantias com cálculo de vencido/próximos 30 dias.
- Histórico de manutenção e custos.
- Dashboard de totais, status, alertas, custos mensais e registros recentes.
- CRUD de equipamentos, garantias e manutenções, com importação CSV de equipamentos.
- Login local e proteção das rotas com RBAC no backend (403 direto na API se sem permissão).
- Perfis fixos com permissões: Administrador, Gestor, Técnico e Consulta.
- Administração de usuários, redefinição de senha e troca de senha pelo próprio usuário.
- **Edição justificada:** botão de editar em cada linha de equipamento, garantia e manutenção, gated pela permissão `edit_records`, com campo obrigatório de justificativa (não pode ser vazio) que acompanha o payload.
- **Auditoria admin-only:** tela `/auditoria` visível somente ao Administrador com filtros de entidade, usuário e período + paginação; diff antes/depois em modal.

## Implementado
### 2026-09-18
- Backend com autenticação, seed de administrador, dashboard, equipamentos, garantias, manutenções e importação CSV.
- Frontend AssetGuard com login, dashboard, inventário, alertas, KPIs e tabela de manutenções.
- Compatibilidade CORS para o preview e documentação de credenciais de teste.
- Área de usuários com edição de perfil, permissões individuais, ativação, remoção e redefinição de senha.
- API passou a exigir permissões por operação, além de autenticação.
- **Nova permissão `edit_records`** liberando edição de equipamentos, garantias e manutenções.
- **Endpoints PUT auditados** em `/api/equipment/{id}`, `/api/warranties/{id}` e `/api/maintenance/{id}` exigindo `justification` não vazia.
- **Coleção `audit_logs`** com snapshots antes/depois sanitizados (sem `_id`/`password_hash`), autor, data UTC e justificativa.
- **`GET /api/audit-logs`** admin-only, com filtros `entity_type`, `actor_id`, `start_date`, `end_date` e paginação (20/página).
- **Página `/auditoria`** com filtros, tabela paginada e modal de diff visual (antes/depois em vermelho/verde).
- **CRUD completo** de garantias e manutenções na UI, com edição usando o mesmo fluxo justificado.
- Créditos "Desenvolvido por Filipe Pitombeira · FLTEC" no sidebar, na tela de login e no cabeçalho do backend.

### 2026-09-18 (parte 2)
- **Upload de nota fiscal** nas garantias via Emergent Object Storage: endpoint `POST /api/warranties/upload-invoice` (permissão `manage_warranties`, valida MIME PDF/JPG/PNG/WEBP, limite 10 MB) e `GET /api/warranties/invoice/{file_id}` com autenticação via header ou `?auth=` para abrir em nova aba.
- Coleção `files` com soft-delete guarda referência do arquivo (path do storage, filename original, content-type, tamanho, autor).
- Frontend WarrantyModal com abas "Enviar arquivo" e "Colar link externo"; tabela de garantias exibe botão "Abrir NF" quando existe.
- Modelo Warranty enriquecido com `invoice_filename` e `invoice_source` ("upload" | "link").

## Backlog priorizado
- **P1:** filtro por texto/busca no patrimônio no relatório de auditoria.
- **P1:** exportação da auditoria em CSV/PDF.
- **P1:** filtros por status/tipo e período de custos no dashboard.
- **P1:** perfil detalhado do equipamento com abas Garantia e Manutenção.
- **P2:** login com Google OAuth (aguardando credenciais do usuário).
- **P2:** notificações por e-mail para garantias próximas do vencimento.
- **P2:** revisão de deploy para Hostinger quando solicitado.

## Próximas tarefas sugeridas
1. Validar em produção interna com um usuário Gestor real editando registros.
2. Adicionar exportação CSV da auditoria.
3. Adicionar filtro por texto na auditoria.
4. Considerar índice único em `equipment.patrimony_id` no MongoDB.
