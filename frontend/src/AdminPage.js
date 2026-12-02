import { useEffect, useState } from "react";
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserRound } from "lucide-react";

const roles = ["Administrador", "Gestor", "Técnico", "Consulta"];
const permissionLabels = {
  view_dashboard: "Acessar dashboard",
  manage_equipment: "Gerenciar equipamentos",
  manage_companies: "Gerenciar empresas",
  manage_maintenance: "Registrar manutenções",
  manage_warranties: "Gerenciar garantias",
  edit_records: "Editar registros (com justificativa)",
  import_csv: "Importar CSV",
  view_reports: "Acessar relatórios",
};

export default function AdminPage({ http }) {
  const [users, setUsers] = useState([]);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState("");
  const load = async () => {
    try { const { data } = await http.get("/users"); setUsers(data); }
    catch (e) { setError(e.response?.data?.detail || "Não foi possível carregar os usuários"); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async (u) => {
    if (!window.confirm(`Remover o usuário ${u.name}?`)) return;
    try { await http.delete(`/users/${u.id}`); load(); }
    catch (e) { setError(e.response?.data?.detail || "Não foi possível remover"); }
  };
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">ADMINISTRAÇÃO / ACESSOS</p><h1>Usuários e permissões</h1><p className="muted">Controle quem pode acessar e alterar cada área do AssetGuard.</p></div>
        <button className="primary" data-testid="new-user-button" onClick={() => setEditing({ new: true })}><Plus size={18} /> Novo usuário</button>
      </header>
      {error && <div className="error page-error" data-testid="users-error">{error}</div>}
      <section className="panel table-panel"><div className="table-wrap">
        <table>
          <thead><tr><th>Usuário</th><th>Perfil</th><th>Status</th><th>Permissões</th><th className="col-actions">Ações</th></tr></thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td><div className="asset-name"><div className="device-icon"><UserRound size={16} /></div><span><strong>{user.name}</strong><small>{user.email}</small></span></div></td>
                <td><span className="tag role-tag">{user.role}</span></td>
                <td><span className={`status ${user.active === false ? "descartado" : "disponível"}`}>{user.active === false ? "Inativo" : "Ativo"}</span></td>
                <td>{(user.permissions || []).length} acessos</td>
                <td className="row-actions">
                  <button className="icon-button edit" title="Editar usuário" data-testid={`edit-user-${user.id}-button`} onClick={() => setEditing(user)}><Pencil size={15} /></button>
                  <button className="icon-button" title="Redefinir senha" data-testid={`reset-password-${user.id}-button`} onClick={() => setEditing({ ...user, reset: true })}><KeyRound size={15} /></button>
                  <button className="icon-button danger" title="Remover usuário" data-testid={`delete-user-${user.id}-button`} onClick={() => remove(user)}><Trash2 size={15} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!users.length && <div className="empty">Nenhum usuário cadastrado.</div>}
      </div></section>
      {editing && <UserModal http={http} user={editing.new ? null : editing} reset={editing.reset} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
}

function UserModal({ http, user, reset, onClose, onSaved }) {
  const [form, setForm] = useState(user || { name: "", email: "", password: "", role: "Consulta", permissions: [], active: true });
  const [error, setError] = useState("");
  const set = (key, value) => setForm({ ...form, [key]: value });
  const toggle = (permission) => set("permissions", form.permissions.includes(permission) ? form.permissions.filter((p) => p !== permission) : [...form.permissions, permission]);
  const submit = async (e) => {
    e.preventDefault();
    try {
      if (reset) await http.post(`/users/${user.id}/reset-password`, { email: user.email, password: form.password });
      else if (user) await http.put(`/users/${user.id}`, { name: form.name, role: form.role, active: form.active, permissions: form.permissions });
      else await http.post("/users", form);
      onSaved();
    } catch (err) { setError(err.response?.data?.detail || "Não foi possível salvar"); }
  };
  return (
    <div className="modal-backdrop"><div className="modal user-modal">
      <div className="modal-head"><div><p className="eyebrow">CONTROLE DE ACESSO</p><h2>{reset ? "Redefinir senha" : user ? "Editar usuário" : "Novo usuário"}</h2></div>
        <button className="icon-button" data-testid="close-user-modal-button" onClick={onClose}>×</button></div>
      <form onSubmit={submit} className="form-grid user-form">
        {reset ? (
          <label className="full-field">Nova senha<input required minLength="6" type="password" placeholder="Mínimo de 6 caracteres" data-testid="admin-new-password-input" value={form.password || ""} onChange={(e) => set("password", e.target.value)} /></label>
        ) : (
          <>
            <div className="user-section-heading full-field"><UserRound size={16} /><span>Dados do usuário</span><small>Identificação e nível de acesso</small></div>
            <label>Nome *<input required placeholder="Ex.: Maria Silva" data-testid="user-name-input" value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label>E-mail *<input required type="email" placeholder="usuario@empresa.com" disabled={!!user} data-testid="user-email-input" value={form.email} onChange={(e) => set("email", e.target.value)} /></label>
            {!user && <label>Senha inicial *<input required minLength="6" type="password" placeholder="Mínimo de 6 caracteres" data-testid="user-password-input" value={form.password} onChange={(e) => set("password", e.target.value)} /></label>}
            <label>Perfil<select data-testid="user-role-select" value={form.role} onChange={(e) => set("role", e.target.value)}>{roles.map((r) => <option key={r}>{r}</option>)}</select></label>
            {user && <label className="user-status-toggle"><span>Status da conta</span><span className="check-row"><input type="checkbox" data-testid="user-active-checkbox" checked={form.active !== false} onChange={(e) => set("active", e.target.checked)} /><span>Usuário ativo</span></span></label>}
            <div className="permission-box full-field">
              <div className="permission-title"><ShieldCheck size={16} /><span>Permissões individuais</span><small>Defina quais áreas este usuário pode acessar</small></div>
              <div className="permission-grid">
                {Object.entries(permissionLabels).map(([key, label]) => (
                  <label className="check-row" key={key}>
                    <input type="checkbox" data-testid={`permission-${key}-checkbox`} checked={(form.permissions || []).includes(key)} onChange={() => toggle(key)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>
          </>
        )}
        {error && <div className="error form-error" data-testid="user-save-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary" data-testid="cancel-user-button" onClick={onClose}>Cancelar</button>
          <button className="primary" data-testid="save-user-button">{reset ? "Redefinir senha" : "Salvar usuário"}</button>
        </div>
      </form>
    </div></div>
  );
}
