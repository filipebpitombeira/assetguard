import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Filter, ScrollText, X } from "lucide-react";

const entityLabels = { equipment: "Equipamento", warranty: "Garantia", maintenance: "Manutenção", company: "Empresa" };
const actionLabels = { create: "Criação", edit: "Edição", status_change: "Alteração de status", delete: "Exclusão" };

const fmtDateTime = (iso) => {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString("pt-BR"); } catch { return iso; }
};

function DiffModal({ log, onClose }) {
  const keys = useMemo(() => {
    const s = new Set([...Object.keys(log.before || {}), ...Object.keys(log.after || {})]);
    ["_id", "created_at", "created_by", "id"].forEach((k) => s.delete(k));
    return Array.from(s).sort();
  }, [log]);
  return (
    <div className="modal-backdrop">
      <div className="modal audit-diff-modal">
        <div className="modal-head">
          <div><p className="eyebrow">TRILHA DE AUDITORIA</p><h2>Comparativo de alterações</h2></div>
          <button className="icon-button" data-testid="close-audit-diff-button" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="audit-diff-meta">
          <div><span>Autor</span><b>{log.actor_name || log.actor_email}</b></div>
          <div><span>Data/hora</span><b>{fmtDateTime(log.created_at)}</b></div>
          <div><span>Entidade</span><b>{entityLabels[log.entity_type] || log.entity_type}</b></div>
          <div><span>Registro</span><b className="mono">{log.entity_id}</b></div>
        </div>
        <div className="audit-justification"><span className="eyebrow">JUSTIFICATIVA</span><p>{log.justification}</p></div>
        <div className="diff-table" data-testid="audit-diff-table">
          <div className="diff-head"><span>Campo</span><span>Antes</span><span>Depois</span></div>
          {keys.map((k) => {
            const b = log.before?.[k];
            const a = log.after?.[k];
            const changed = JSON.stringify(b) !== JSON.stringify(a);
            return (
              <div className={`diff-row ${changed ? "changed" : ""}`} key={k}>
                <span className="diff-key">{k}</span>
                <span className={`diff-before ${changed ? "removed" : "unchanged"}`}>{b === undefined || b === "" ? "—" : String(b)}</span>
                <span className={`diff-after ${changed ? "added" : "unchanged"}`}>{a === undefined || a === "" ? "—" : String(a)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function AuditPage({ http }) {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [entity, setEntity] = useState("");
  const [actorId, setActorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");

  const load = async (p = page) => {
    try {
      const params = { page: p, page_size: 20 };
      if (entity) params.entity_type = entity;
      if (actorId) params.actor_id = actorId;
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
      const { data } = await http.get("/audit-logs", { params });
      setLogs(data.items || []);
      setTotal(data.total || 0);
      setPages(data.pages || 1);
      setPage(data.page || 1);
    } catch (err) {
      setError(err.response?.data?.detail || "Não foi possível carregar a auditoria");
    }
  };

  useEffect(() => { http.get("/users").then((r) => setUsers(r.data)).catch(() => {}); }, []); // eslint-disable-line
  useEffect(() => { load(1); }, [entity, actorId, startDate, endDate]); // eslint-disable-line

  const clear = () => { setEntity(""); setActorId(""); setStartDate(""); setEndDate(""); };

  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">HISTÓRICO & CONFORMIDADE</p><h1>Trilha de auditoria</h1><p className="muted">Registro imutável de todas as edições realizadas nos ativos, garantias e manutenções.</p></div>
        <div className="audit-total" data-testid="audit-total"><ScrollText size={16} /> {total} eventos</div>
      </header>
      {error && <div className="error page-error" data-testid="audit-error">{error}</div>}

      <section className="audit-filters" data-testid="audit-filters">
        <div className="filter-head"><Filter size={15} /> <span>Filtros</span></div>
        <label>Entidade
          <select data-testid="audit-filter-entity" value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="">Todas</option>
            <option value="equipment">Equipamentos</option>
            <option value="company">Empresas</option>
            <option value="warranty">Garantias</option>
            <option value="maintenance">Manutenções</option>
          </select>
        </label>
        <label>Usuário
          <select data-testid="audit-filter-user" value={actorId} onChange={(e) => setActorId(e.target.value)}>
            <option value="">Todos</option>
            {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label>Início
          <input type="date" data-testid="audit-filter-start" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label>Fim
          <input type="date" data-testid="audit-filter-end" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
        <button className="secondary" data-testid="audit-filter-clear-btn" onClick={clear}>Limpar</button>
      </section>

      <section className="panel table-panel">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Data / Hora</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>Registro</th><th>Justificativa</th><th className="col-actions">Detalhes</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} data-testid={`audit-row-${l.id}`}>
                  <td className="mono audit-when">{fmtDateTime(l.created_at)}</td>
                  <td><div className="asset-name"><div className="device-icon audit-actor">{(l.actor_name || l.actor_email || "?")[0].toUpperCase()}</div><span><strong>{l.actor_name || "—"}</strong><small>{l.actor_email}</small></span></div></td>
                  <td><span className="tag audit-action">{actionLabels[l.action] || l.action}</span></td>
                  <td><span className="tag">{entityLabels[l.entity_type] || l.entity_type}</span></td>
                  <td className="mono audit-eid">{l.entity_id.slice(0, 8)}…</td>
                  <td className="audit-justif" title={l.justification}>{l.justification}</td>
                  <td className="row-actions">
                    <button className="icon-button edit" data-testid={`audit-view-${l.id}-button`} onClick={() => setSelected(l)}><Eye size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!logs.length && <div className="empty">Nenhum evento de auditoria encontrado com os filtros atuais.</div>}
        </div>
        <div className="audit-pagination">
          <button className="secondary" data-testid="audit-pagination-prev" disabled={page <= 1} onClick={() => load(page - 1)}><ChevronLeft size={14} /> Anterior</button>
          <span data-testid="audit-pagination-info">Página {page} de {pages}</span>
          <button className="secondary" data-testid="audit-pagination-next" disabled={page >= pages} onClick={() => load(page + 1)}>Próximo <ChevronRight size={14} /></button>
        </div>
      </section>

      {selected && <DiffModal log={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
