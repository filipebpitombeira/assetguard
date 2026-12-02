const getMaintenanceStatus = (record) => record.status || (record.exit_date ? "Manutenção Finalizada" : "Aguardando Início");
import { useEffect, useMemo, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import axios from "axios";
import { Activity, AlertTriangle, ArrowRight, BarChart3, Building2, Camera, ClipboardList, Eye, EyeOff, FileText, FileUp, History, LayoutDashboard, LogOut, MapPin, Monitor, Paperclip, Pencil, Plus, Printer, ScrollText, Search, Settings, ShieldCheck, ShieldAlert, Trash2, UserRound, UserX, Wrench, X } from "lucide-react";
import "@/App.css";
import AdminPage from "@/AdminPage";
import AuditPage from "@/AuditPage";
import CompaniesPage from "@/CompaniesPage";
import { LOGIN, REGISTER } from "@/constants/testIds/auth";

const API = process.env.NODE_ENV === "development" ? "/api" : `${process.env.REACT_APP_BACKEND_URL}/api`;
const http = axios.create({ baseURL: API });
http.interceptors.request.use((cfg) => {
  const t = localStorage.getItem("asset_token");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});
const money = (v) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v || 0);
const date = (v) => (v ? new Date(v).toLocaleDateString("pt-BR") : "—");
const formatCurrencyInput = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  return (Number(digits || 0) / 100).toFixed(2).replace(".", ",");
};
const parseCurrencyInput = (value) => Number(String(value || "0").replace(/\./g, "").replace(",", ".")) || 0;
const formatBirthDate = (value) => {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};
const birthDateToApi = (value) => {
  const match = String(value || "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : "";
};
const birthDateFromApi = (value) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}` : formatBirthDate(value);
const isAdmin = (u) => u?.role === "Administrador";
const can = (u, p) => isAdmin(u) || (u?.permissions || []).includes(p);
const maintenanceStatuses = ["Aguardando Início", "Em Manutenção", "Aguardando Peças", "Em Análise", "Manutenção Finalizada"];
const maintenanceStatusClass = (status) => ({ "Aguardando Início": "maintenance-waiting", "Em Manutenção": "maintenance-active", "Aguardando Peças": "maintenance-parts", "Em Análise": "maintenance-analysis", "Manutenção Finalizada": "maintenance-finished" }[status] || "maintenance-waiting");
const formatDateTime = (value) => value ? new Date(value).toLocaleString("pt-BR") : "—";

function Login({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [registerForm, setRegisterForm] = useState({ name: "", email: "", password: "", passwordConfirm: "" });
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);

  const submitLogin = async (e) => {
    e.preventDefault();
    try {
      const { data } = await http.post("/auth/login", loginForm);
      localStorage.setItem("asset_token", data.token || "");
      onLogin(data);
    } catch (err) {
      const status = err.response?.status;
      setError(status === 404 || status >= 500 ? "Serviço de autenticação indisponível. Reinicie o backend e tente novamente." : err.response?.data?.detail || "Não foi possível entrar");
    }
  };

  const submitRegister = async (e) => {
    e.preventDefault();
    setError("");

    if (!registerForm.name.trim() || !registerForm.email.trim() || !registerForm.password || !registerForm.passwordConfirm) {
      setError("Preencha nome, e-mail e senha para criar a conta.");
      return;
    }

    if (registerForm.password !== registerForm.passwordConfirm) {
      setError("As senhas não conferem.");
      return;
    }

    try {
      const payload = {
        name: registerForm.name.trim(),
        email: registerForm.email.trim(),
        password: registerForm.password,
      };
      const { data } = await http.post("/auth/register", payload);
      localStorage.setItem("asset_token", data.token || "");
      onLogin(data);
    } catch (err) {
      setError(err.response?.data?.detail || "Não foi possível criar a conta");
    }
  };

  return (
    <main className="login-screen">
      <div className="login-brand"><div className="brand-mark"><ShieldCheck size={24} /></div><span>Asset<span>Guard</span></span></div>
      <section className="login-panel">
        <p className="eyebrow">CONTROLE OPERACIONAL</p>
        <h1>{mode === "login" ? "Seus ativos, sob controle." : "Crie sua conta."}</h1>
        <p className="muted">{mode === "login" ? "Acompanhe equipamentos, garantias e manutenções em um só lugar." : "Cadastre-se para acessar o sistema e acompanhar sua operação."}</p>

        {mode === "login" ? (
          <form onSubmit={submitLogin} data-testid="login-form">
            <label>E-mail<input data-testid={LOGIN.emailInput} type="email" placeholder="seu@email.com" value={loginForm.email} onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })} /></label>
            <label className="password-label">
              <span>Senha</span>
              <div className="password-input-wrap">
                <input data-testid={LOGIN.passwordInput} type={showPassword ? "text" : "password"} placeholder="Digite sua senha" value={loginForm.password} onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })} />
                <button type="button" className="password-toggle" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            {error && <div className="error" data-testid="login-error">{error}</div>}
            <button className="primary full" data-testid={LOGIN.submitButton}>Entrar <ArrowRight size={17} /></button>
            <button type="button" className="secondary full" data-testid={LOGIN.registerLink} onClick={() => { setMode("register"); setError(""); }}>Criar conta</button>
          </form>
        ) : (
          <form onSubmit={submitRegister} data-testid="register-form">
            <label>Nome<input data-testid={REGISTER.nameInput} type="text" placeholder="Ex.: Maria Silva" value={registerForm.name} onChange={(e) => setRegisterForm({ ...registerForm, name: e.target.value })} /></label>
            <label>E-mail<input data-testid={REGISTER.emailInput} type="email" placeholder="seu@email.com" value={registerForm.email} onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })} /></label>
            <label className="password-label">
              <span>Senha</span>
              <div className="password-input-wrap">
                <input data-testid={REGISTER.passwordInput} type={showRegisterPassword ? "text" : "password"} placeholder="Mínimo de 6 caracteres" value={registerForm.password} onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })} />
                <button type="button" className="password-toggle" aria-label={showRegisterPassword ? "Ocultar senha" : "Mostrar senha"} onClick={() => setShowRegisterPassword((value) => !value)}>
                  {showRegisterPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <label>Confirmar senha<input data-testid={REGISTER.passwordConfirmInput} type={showRegisterPassword ? "text" : "password"} placeholder="Repita sua senha" value={registerForm.passwordConfirm} onChange={(e) => setRegisterForm({ ...registerForm, passwordConfirm: e.target.value })} /></label>
            {error && <div className="error" data-testid="register-error">{error}</div>}
            <button className="primary full" data-testid={REGISTER.submitButton}>Criar conta <ArrowRight size={17} /></button>
            <button type="button" className="secondary full" data-testid={REGISTER.loginLink} onClick={() => { setMode("login"); setError(""); }}>Já tenho conta</button>
          </form>
        )}

        <small>Ambiente interno · acesso protegido</small>
        <small className="credit" data-testid="login-credit">Desenvolvido por <b>Filipe Pitombeira</b> · <a href="https://www.fltec.com.br" target="_blank" rel="noreferrer">FLTEC</a></small>
      </section>
    </main>
  );
}

function ProfileDrawer({ user, http, onClose, onUpdated, onLogout }) {
  const [form, setForm] = useState({ name: user.name || "", birth_date: birthDateFromApi(user.birth_date), avatar: user.avatar || "" });
  const [password, setPassword] = useState({ current_password: "", new_password: "" });
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const saveProfile = async (event) => { event.preventDefault(); setError(""); if (form.birth_date && !/^\d{2}\/\d{2}\/\d{4}$/.test(form.birth_date)) { setError("Digite a data no formato DD/MM/AAAA"); return; } try { const { data } = await http.put("/auth/profile", { ...form, birth_date: birthDateToApi(form.birth_date) }); onUpdated(data); setMessage("Perfil atualizado"); } catch (err) { setError(err.response?.data?.detail || "Não foi possível salvar o perfil"); } };
  const savePassword = async (event) => { event.preventDefault(); setError(""); try { await http.post("/auth/change-password", password); setPassword({ current_password: "", new_password: "" }); setMessage("Senha alterada"); } catch (err) { setError(err.response?.data?.detail || "Não foi possível alterar a senha"); } };
  const chooseAvatar = (event) => { const file = event.target.files?.[0]; if (!file) return; if (!file.type.startsWith("image/") || file.size > 1500000) { setError("Escolha uma imagem de até 1,5 MB"); return; } const reader = new FileReader(); reader.onload = () => setForm({ ...form, avatar: reader.result }); reader.readAsDataURL(file); };
  return <div className="drawer-backdrop" onMouseDown={onClose}><aside className="profile-drawer" onMouseDown={(event) => event.stopPropagation()}>
    <header className="drawer-head"><div><p className="eyebrow">PERFIL DO USUÁRIO</p><h2>{user.name}</h2><span>{user.email}</span></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={18} /></button></header>
    <form className="drawer-section" onSubmit={saveProfile}><h3>Editar perfil</h3><label className="avatar-upload"><span className="avatar large">{form.avatar ? <img src={form.avatar} alt="Pré-visualização do perfil" /> : form.name?.[0] || "A"}</span><span><b><Camera size={14} /> Alterar foto</b><small>PNG ou JPG até 1,5 MB</small></span><input type="file" accept="image/png,image/jpeg" onChange={chooseAvatar} hidden /></label><label>Nome completo<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label><label>Data de nascimento<input type="date" value={birthDateToApi(form.birth_date)} onChange={(e) => setForm({ ...form, birth_date: birthDateFromApi(e.target.value) })} /></label><button type="submit" className="primary full" data-testid="save-profile-button">Salvar alterações</button></form>
    <form className="drawer-section" onSubmit={savePassword}><h3>Segurança</h3>{!passwordOpen ? <button type="button" className="secondary full" onClick={() => setPasswordOpen(true)}>Alterar senha</button> : <><label>Senha atual<input type="password" value={password.current_password} onChange={(e) => setPassword({ ...password, current_password: e.target.value })} required /></label><label>Nova senha<input type="password" minLength="6" value={password.new_password} onChange={(e) => setPassword({ ...password, new_password: e.target.value })} required /></label><div className="password-actions"><button type="button" className="secondary" onClick={() => { setPasswordOpen(false); setPassword({ current_password: "", new_password: "" }); }}>Cancelar</button><button className="primary">Salvar nova senha</button></div></>}</form>
    {message && <div className="success">{message}</div>}{error && <div className="error">{error}</div>}<footer className="drawer-foot"><button className="logout-drawer" type="button" onClick={onLogout}><LogOut size={16} /> Sair</button></footer>
  </aside></div>;
}

function Shell({ children, user, onLogout, onUserUpdated }) {
  const nav = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const downloadBackup = async () => { const response = await http.get("/admin/backup", { responseType: "blob" }); const url = URL.createObjectURL(response.data); const link = document.createElement("a"); link.href = url; link.download = "assetguard-backup.zip"; link.click(); URL.revokeObjectURL(url); setSettingsOpen(false); };
  return (
    <div className="app-shell" onMouseDown={() => setSettingsOpen(false)}>
      <aside>
        <div className="brand"><div className="brand-mark"><ShieldCheck size={19} /></div><span>Asset<span>Guard</span></span></div>
        <div className="side-label">MENU PRINCIPAL</div>
        <button className="nav-item" data-testid="nav-dashboard-button" onClick={() => nav("/")}><LayoutDashboard size={18} /> Visão geral</button>
        <button className="nav-item" data-testid="nav-equipment-button" onClick={() => nav("/equipamentos")}><Monitor size={18} /> Equipamentos</button>
        {can(user, "manage_companies") && <button className="nav-item" data-testid="nav-companies-button" onClick={() => nav("/empresas")}><Building2 size={18} /> Empresas</button>}
        <button className="nav-item" data-testid="nav-warranties-button" onClick={() => nav("/garantias")}><ShieldAlert size={18} /> Garantias</button>
        <button className="nav-item" data-testid="nav-maintenance-button" onClick={() => nav("/manutencoes")}><Wrench size={18} /> Manutenções</button>
        {can(user, "view_reports") && <button className="nav-item" data-testid="nav-maintenance-reports-button" onClick={() => nav("/relatorios/manutencoes")}><BarChart3 size={18} /> Relatórios</button>}
        {isAdmin(user) && <button className="nav-item" data-testid="nav-audit-button" onClick={() => nav("/auditoria")}><ScrollText size={18} /> Auditoria</button>}
        {isAdmin(user) && <button className="nav-item" data-testid="nav-users-button" onClick={() => nav("/usuarios")}><UserX size={18} /> Usuários</button>}
        <div className="side-foot">
          <button className="user-chip" data-testid="profile-button" onClick={() => setProfileOpen(true)}><span className="avatar">{user?.avatar ? <img src={user.avatar} alt="Foto de perfil" /> : user?.name?.[0] || "A"}</span><span><b>{user?.name || "Administrador"}</b><small>{user?.role || "Administrador"}</small></span></button>
          <div className="side-actions">{isAdmin(user) && <div className="settings-wrap" onMouseDown={(event) => event.stopPropagation()}><button className="logout" title="Configurações" onClick={() => setSettingsOpen(!settingsOpen)}><Settings size={16} /></button>{settingsOpen && <div className="settings-menu settings-menu-side"><button onClick={downloadBackup}><FileText size={15} /> Backup do banco (.ZIP)</button></div>}</div>}<button className="logout" data-testid="logout-button" onClick={onLogout}><LogOut size={16} /></button></div>
        </div>
        <div className="side-credit" data-testid="sidebar-credit">Desenvolvido por <b>Filipe Pitombeira</b><a href="https://www.fltec.com.br" target="_blank" rel="noreferrer">FLTEC</a></div>
      </aside>
      <main className="content">{children}</main>{profileOpen && <ProfileDrawer user={user} http={http} onClose={() => setProfileOpen(false)} onUpdated={onUserUpdated} onLogout={onLogout} />}
    </div>
  );
}

function Metric({ icon, label, value, tone }) {
  return (<div className="metric"><div className={`metric-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong></div></div>);
}

function Dashboard({ data, refresh, user }) {
  const [selected, setSelected] = useState(null);
  const metrics = data?.metrics || {};
  const statuses = data?.status_counts || {};
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">PAINEL DE CONTROLE / HOJE</p><h1>Visão geral</h1><p className="muted">Uma leitura rápida da saúde do seu parque de equipamentos.</p></div>
        {can(user, "manage_equipment") && <button className="primary" data-testid="new-equipment-button" onClick={() => setSelected({ new: true })}><Plus size={18} /> Novo equipamento</button>}
      </header>
      <section className="metric-grid">
        <Metric icon={<Monitor />} label="Equipamentos ativos" value={metrics.total || 0} tone="blue" />
        <Metric icon={<Wrench />} label="Em manutenção" value={metrics.under_maintenance || 0} tone="orange" />
        <Metric icon={<AlertTriangle />} label="Garantias em atenção" value={metrics.warranties_attention || 0} tone="red" />
        <Metric icon={<ClipboardList />} label="Reparos este mês" value={money(metrics.monthly_cost)} tone="green" />
      </section>
      <section className="dashboard-grid">
        <div className="panel status-panel">
          <div className="panel-head"><div><h2>Status dos equipamentos</h2><p className="muted">Distribuição atual do inventário</p></div><Activity size={19} /></div>
          <div className="status-bars">
            {Object.entries(statuses).map(([key, value]) => (
              <div className="bar-row" key={key}><span>{key}</span><div className="bar-track"><i className={`bar ${key.toLowerCase().replace("ã", "a")}`} style={{ width: `${Math.max((value / (metrics.total || 1)) * 100, 4)}%` }} /></div><b>{value}</b></div>
            ))}
          </div>
        </div>
        <div className="panel alert-panel">
          <div className="panel-head"><div><h2>Alertas de garantia</h2><p className="muted">Vencimentos que pedem atenção</p></div><AlertTriangle size={19} /></div>
          {(data?.warranties || []).filter((w) => w.state !== "ok").slice(0, 4).map((w) => (
            <div className="alert-row" key={w.id}><div className={`alert-dot ${w.state}`} /><div><b>{w.equipment_id}</b><small>{w.state === "expired" ? "Garantia vencida" : "Vence nos próximos 30 dias"}</small></div><span>{date(w.end_date)}</span></div>
          ))}
          {!(data?.warranties || []).some((w) => w.state !== "ok") && <div className="empty">Nenhuma garantia exige atenção.</div>}
        </div>
      </section>
      <section className="panel table-panel">
        <div className="panel-head"><div><h2>Manutenções recentes</h2><p className="muted">Últimas movimentações registradas</p></div></div>
        <div className="table-wrap">
          <table className="dashboard-maintenance-table">
            <thead><tr><th>Equipamento</th><th>Tipo</th><th>Descrição</th><th>Entrada</th><th>Status</th><th>Custo</th></tr></thead>
            <tbody>
              {(data?.recent_maintenance || []).map((m) => (
                <tr key={m.id}><td data-label="Equipamento"><strong>{m.equipment_id}</strong></td><td data-label="Tipo"><span className="tag">{m.maintenance_type}</span></td><td data-label="Descrição">{m.description}</td><td data-label="Entrada">{date(m.entry_date)}</td><td data-label="Status"><span className={`status ${maintenanceStatusClass(getMaintenanceStatus(m))}`} data-testid={`maintenance-status-${m.id}-badge`}>{getMaintenanceStatus(m)}</span></td><td data-label="Custo" className="mono">{money(m.cost)}</td></tr>
              ))}
            </tbody>
          </table>
          {!data?.recent_maintenance?.length && <div className="empty">Nenhuma manutenção registrada ainda.</div>}
        </div>
      </section>
      {selected && <EquipmentModal item={null} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); refresh(); }} />}
    </>
  );
}

function JustificationBanner() {
  return (
    <div className="justification-banner" data-testid="justification-banner">
      <ShieldAlert size={16} />
      <span>Toda edição fica registrada na trilha de auditoria com autor, data/hora e antes/depois.</span>
    </div>
  );
}

function EquipmentModal({ item, onClose, onSaved }) {
  const readOnly = !!item?.view;
  const editing = !!item && !readOnly;
  const [form, setForm] = useState(item || { patrimony_id: "", company_id: "", type: "Notebook", brand_model: "", serial_number: "", purchase_date: new Date().toISOString().slice(0, 10), status: "Disponível", anydesk_enabled: false, anydesk_number: "", ultravnc_enabled: false });
  const [companies, setCompanies] = useState([]);
  const [justification, setJustification] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { http.get("/companies").then((response) => setCompanies(response.data)).catch(() => {}); }, []);
  const save = async (e) => {
    e.preventDefault();
    setError("");
    try {
      if (editing) {
        if (!justification.trim()) { setError("Informe a justificativa da alteração"); return; }
        await http.put(`/equipment/${item.id}`, { ...form, justification: justification.trim() });
      } else {
        await http.post("/equipment", form);
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.detail || "Não foi possível salvar o equipamento");
    }
  };
  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-head">
          <div><p className="eyebrow">{readOnly ? "VISUALIZAÇÃO" : editing ? "EDIÇÃO AUDITADA" : "INVENTÁRIO"}</p><h2>{readOnly ? "Detalhes do equipamento" : editing ? "Editar equipamento" : "Novo equipamento"}</h2></div>
          <button className="icon-button" data-testid="close-equipment-modal-button" onClick={onClose}>×</button>
        </div>
        <form onSubmit={save} className="form-grid">
          {editing && <>
            <JustificationBanner />
            <label className="full-field justify-field">Motivo da edição *
              <textarea required data-testid="equipment-justification-input" placeholder="Descreva por que este equipamento está sendo alterado" value={justification} onChange={(e) => setJustification(e.target.value)} />
            </label>
          </>}
          <label>Patrimônio *<input required placeholder="Ex.: PAT-001" data-testid="equipment-patrimony-input" value={form.patrimony_id} onChange={(e) => setForm({ ...form, patrimony_id: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
          <label>Empresa<select data-testid="equipment-company-select" value={form.company_id || ""} onChange={(e) => setForm({ ...form, company_id: e.target.value })} disabled={readOnly}><option value="">Sem empresa</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
          <label>Tipo<select data-testid="equipment-type-select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} disabled={readOnly}><option>Notebook</option><option>Desktop</option><option>Servidor</option></select></label>
          <label>Marca e modelo *<input required placeholder="Ex.: Dell Latitude 5420" data-testid="equipment-model-input" value={form.brand_model} onChange={(e) => setForm({ ...form, brand_model: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
          <label>Hostname<input required data-testid="equipment-serial-input" placeholder="Ex.: PC-FINANCEIRO-01" value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
          <label>Data de compra<input type="date" data-testid="equipment-purchase-date-input" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
          <label>Status<select data-testid="equipment-status-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={readOnly}><option>Disponível</option><option>Em uso</option><option>Manutenção</option><option>Descartado</option></select></label>
          <div className="remote-access-box full-field">
            <div className="remote-access-title">Acesso remoto</div>
            <div className="remote-access-options">
              <label className="check-row remote-option"><input type="checkbox" data-testid="equipment-anydesk-checkbox" checked={form.anydesk_enabled === true} onChange={(e) => setForm({ ...form, anydesk_enabled: e.target.checked, anydesk_number: e.target.checked ? form.anydesk_number : "" })} disabled={readOnly} /><span>AnyDesk</span></label>
              <label className="check-row remote-option"><input type="checkbox" data-testid="equipment-ultravnc-checkbox" checked={form.ultravnc_enabled === true} onChange={(e) => setForm({ ...form, ultravnc_enabled: e.target.checked })} disabled={readOnly} /><span>UltraVNC</span></label>
            </div>
            {form.anydesk_enabled === true && <label className="anydesk-number">Número do AnyDesk *<input required placeholder="Ex.: 123 456 789" data-testid="equipment-anydesk-number-input" value={form.anydesk_number || ""} onChange={(e) => setForm({ ...form, anydesk_number: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>}
          </div>
          {error && <div className="error form-error" data-testid="equipment-save-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="secondary" data-testid="cancel-equipment-button" onClick={onClose}>{readOnly ? "Fechar" : "Cancelar"}</button>
            {!readOnly && <button className="primary" data-testid="save-equipment-button">{editing ? "Confirmar edição" : "Salvar equipamento"}</button>}
          </div>
        </form>
      </div>
    </div>
  );
}

function EquipmentPage({ data, refresh, user }) {
  const [query, setQuery] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [companies, setCompanies] = useState([]);
  const [modal, setModal] = useState(null);
  const [historyEquipment, setHistoryEquipment] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { http.get("/companies").then((response) => setCompanies(response.data)).catch(() => {}); }, []);
  const list = (data?.equipment || []).filter((e) => (!companyFilter || e.company_id === companyFilter) && `${e.patrimony_id} ${e.brand_model} ${e.serial_number} ${e.company_name || ""}`.toLowerCase().includes(query.toLowerCase()));
  const importCsv = async (e) => {
    if (!e.target.files[0]) return;
    try { const fd = new FormData(); fd.append("file", e.target.files[0]); await http.post("/equipment/import", fd); refresh(); }
    catch (err) { setError(err.response?.data?.detail || "Não foi possível importar o CSV"); }
  };
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">INVENTÁRIO / {list.length} ITENS</p><h1>Equipamentos</h1><p className="muted">O inventário completo da sua operação.</p></div>
        <div className="head-actions">
          <label className="search"><Search size={17} /><input data-testid="equipment-search-input" placeholder="Buscar patrimônio, modelo..." value={query} onChange={(e) => setQuery(e.target.value)} /></label>
          <select className="equipment-company-filter" data-testid="equipment-company-filter" aria-label="Filtrar por empresa" value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}><option value="">Todas as empresas</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select>
          {can(user, "import_csv") && <label className="upload secondary" data-testid="csv-import-label"><FileUp size={16} /> Importar CSV<input type="file" accept=".csv" hidden onChange={importCsv} /></label>}
          {can(user, "manage_equipment") && <button className="primary" data-testid="add-equipment-button" onClick={() => setModal({ new: true })}><Plus size={18} /> Adicionar</button>}
        </div>
      </header>
      {error && <div className="error page-error" data-testid="csv-import-error">{error}</div>}
      <section className="panel table-panel">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Patrimônio</th><th>Empresa</th><th>Equipamento</th><th>Hostname</th><th>Compra</th><th>Status</th><th className="col-actions">Ações</th></tr></thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.id}>
                  <td><strong className="mono">{e.patrimony_id}</strong></td>
                  <td>{e.company_name || "—"}</td>
                  <td><div className="asset-name"><div className="device-icon"><Monitor size={16} /></div><span>{e.brand_model}<small>{e.type}</small></span></div></td>
                  <td className="mono">{e.serial_number}</td>
                  <td>{date(e.purchase_date)}</td>
                  <td><span className={`status ${e.status.toLowerCase().replace(" ", "-")}`}>{e.status}</span></td>
                  <td className="row-actions">
                    <button className="icon-button" title="Visualizar equipamento" data-testid={`view-equipment-${e.id}-button`} onClick={() => setModal({ ...e, view: true })}><Eye size={15} /></button>
                    <button className="icon-button history" title="Histórico de manutenção" data-testid={`maintenance-history-${e.id}-button`} onClick={() => setHistoryEquipment(e)}><History size={15} /></button>
                    {can(user, "edit_records") && <button className="icon-button edit" title="Editar" data-testid={`edit-equipment-${e.id}-button`} onClick={() => setModal(e)}><Pencil size={15} /></button>}
                    {can(user, "manage_equipment") && <button className="icon-button danger" title="Remover" data-testid={`delete-equipment-${e.id}-button`} onClick={async () => { if (window.confirm("Remover equipamento?")) { await http.delete(`/equipment/${e.id}`); refresh(); } }}><Trash2 size={15} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <div className="empty">Nenhum equipamento encontrado.</div>}
        </div>
      </section>
      {modal && <EquipmentModal item={modal.new ? null : modal} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
      {historyEquipment && <MaintenanceHistoryModal equipment={historyEquipment} onClose={() => setHistoryEquipment(null)} />}
    </>
  );
}

function MaintenanceHistoryModal({ equipment, onClose }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    http.get("/maintenance").then(({ data: items }) => {
      if (!active) return;
      const hostCandidates = [equipment.serial_number, equipment.patrimony_id].filter(Boolean).map((value) => String(value).trim().toLowerCase());
      const filtered = items
        .filter((item) => {
          const maintenanceValue = String(item.equipment_id || "").trim().toLowerCase();
          return hostCandidates.includes(maintenanceValue);
        })
        .sort((a, b) => new Date(b.entry_date || 0) - new Date(a.entry_date || 0))
        .slice(0, 3);
      setRecords(filtered);
    }).catch((err) => {
      if (active) setError(err.response?.data?.detail || "Não foi possível carregar o histórico");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [equipment.serial_number, equipment.patrimony_id]);
  return (
    <div className="modal-backdrop"><div className="modal maintenance-history-modal">
      <div className="modal-head"><div><p className="eyebrow">ÚLTIMAS 3 MANUTENÇÕES</p><h2>{equipment.patrimony_id}</h2><p className="muted">{equipment.brand_model} · Hostname: {equipment.serial_number}</p></div>
        <button className="icon-button" data-testid="close-maintenance-history-modal-button" onClick={onClose}>×</button></div>
      {loading && <div className="loading history-loading">Carregando histórico...</div>}
      {error && <div className="error" data-testid="maintenance-history-error">{error}</div>}
      {!loading && !error && !records.length && <div className="empty">Nenhuma manutenção registrada para este equipamento.</div>}
      {!loading && !error && records.length > 0 && <div className="history-list">
        {records.map((record) => <article className="history-item" key={record.id}>
          <div className="history-item-head"><span className="tag">{record.maintenance_type}</span><strong>{date(record.entry_date)}</strong></div>
          <p>{record.description}</p>
          <div className="history-meta"><span><b>Técnico:</b> {record.technician || "Não informado"}</span><span><b>Local:</b> {record.location || "Não informado"}</span><span><b>Custo:</b> {money(record.cost)}</span><span><b>Status:</b> {record.exit_date ? "Concluída" : "Em andamento"}</span></div>
                  <div className="history-meta"><span><b>Técnico:</b> {record.technician || "Não informado"}</span><span><b>Local:</b> {record.location || "Não informado"}</span><span><b>Custo:</b> {money(record.cost)}</span><span><b>Status:</b> {getMaintenanceStatus(record)}</span></div>
        </article>)}
      </div>}
    </div></div>
  );
}

function WarrantyModal({ item, equipment, onClose, onSaved }) {
  const editing = !!item;
  const [form, setForm] = useState(item || { equipment_id: equipment[0]?.patrimony_id || "", company_id: "", warranty_type: "Fabricante", start_date: new Date().toISOString().slice(0, 10), end_date: "", supplier_contact: "", invoice_url: "", invoice_filename: "", invoice_source: "" });
  const [companies, setCompanies] = useState([]);
  const [justification, setJustification] = useState("");
  const [error, setError] = useState("");
  const [invoiceMode, setInvoiceMode] = useState(form.invoice_source === "link" ? "link" : "upload");
  const [uploading, setUploading] = useState(false);
  const token = localStorage.getItem("asset_token");
  useEffect(() => { http.get("/companies").then((response) => setCompanies(response.data)).catch(() => {}); }, []);

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setError(""); setUploading(true);
    try {
      const fd = new FormData(); fd.append("file", f);
      const { data } = await http.post("/warranties/upload-invoice", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setForm((s) => ({ ...s, invoice_url: data.url, invoice_filename: data.filename, invoice_source: "upload" }));
    } catch (err) {
      setError(err.response?.data?.detail || "Falha ao enviar a nota fiscal");
    } finally { setUploading(false); }
  };
  const clearInvoice = () => setForm((s) => ({ ...s, invoice_url: "", invoice_filename: "", invoice_source: "" }));
  const openInvoice = () => {
    if (!form.invoice_url) return;
    if (form.invoice_source === "upload") {
      const abs = form.invoice_url.startsWith("http") ? form.invoice_url : `${process.env.REACT_APP_BACKEND_URL}${form.invoice_url}`;
      window.open(`${abs}?auth=${encodeURIComponent(token)}`, "_blank");
    } else {
      window.open(form.invoice_url, "_blank");
    }
  };

  const save = async (e) => {
    e.preventDefault(); setError("");
    try {
      if (editing) {
        if (!justification.trim()) { setError("Informe a justificativa"); return; }
        await http.put(`/warranties/${item.id}`, { ...form, justification: justification.trim() });
      } else {
        await http.post("/warranties", form);
      }
      onSaved();
    } catch (err) { setError(err.response?.data?.detail || "Não foi possível salvar a garantia"); }
  };
  return (
    <div className="modal-backdrop"><div className="modal">
      <div className="modal-head"><div><p className="eyebrow">{editing ? "EDIÇÃO AUDITADA" : "GARANTIA"}</p><h2>{editing ? "Editar garantia" : "Nova garantia"}</h2></div>
        <button className="icon-button" data-testid="close-warranty-modal-button" onClick={onClose}>×</button></div>
      <form onSubmit={save} className="form-grid">
        {editing && <>
          <JustificationBanner />
          <label className="full-field justify-field">Motivo da edição *
            <textarea required data-testid="warranty-justification-input" placeholder="Descreva o motivo da alteração" value={justification} onChange={(e) => setJustification(e.target.value)} />
          </label>
        </>}
        <label>Equipamento (patrimônio) *<input required placeholder="Ex.: PAT-001" data-testid="warranty-equipment-input" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })} /></label>
        <label>Empresa<select data-testid="warranty-company-select" value={form.company_id || ""} onChange={(e) => setForm({ ...form, company_id: e.target.value })}><option value="">Sem empresa</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>
        <label>Tipo<select data-testid="warranty-type-select" value={form.warranty_type} onChange={(e) => setForm({ ...form, warranty_type: e.target.value })}><option>Fabricante</option><option>Loja</option><option>Estendida</option></select></label>
        <label>Início<input required type="date" data-testid="warranty-start-input" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></label>
        <label>Término<input required type="date" data-testid="warranty-end-input" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></label>
        <label className="full-field">Contato do fornecedor<input placeholder="Ex.: suporte@fornecedor.com ou (11) 0000-0000" data-testid="warranty-supplier-input" value={form.supplier_contact} onChange={(e) => setForm({ ...form, supplier_contact: e.target.value })} /></label>
        <div className="full-field invoice-box" data-testid="warranty-invoice-box">
          <div className="invoice-head"><Paperclip size={14} /> Nota fiscal do equipamento</div>
          <div className="invoice-tabs" role="tablist">
            <button type="button" className={`invoice-tab ${invoiceMode === "upload" ? "active" : ""}`} data-testid="invoice-tab-upload" onClick={() => setInvoiceMode("upload")}>Enviar arquivo</button>
            <button type="button" className={`invoice-tab ${invoiceMode === "link" ? "active" : ""}`} data-testid="invoice-tab-link" onClick={() => setInvoiceMode("link")}>Colar link externo</button>
          </div>
          {invoiceMode === "upload" ? (
            <div className="invoice-panel">
              {form.invoice_source === "upload" && form.invoice_url ? (
                <div className="invoice-preview" data-testid="invoice-preview">
                  <FileText size={16} /><span className="invoice-name">{form.invoice_filename || "nota-fiscal"}</span>
                  <button type="button" className="text-button" data-testid="open-invoice-button" onClick={openInvoice}>Abrir NF</button>
                  <button type="button" className="icon-button danger" data-testid="remove-invoice-button" onClick={clearInvoice}><Trash2 size={14} /></button>
                </div>
              ) : (
                <label className="invoice-drop" data-testid="invoice-drop">
                  <FileUp size={18} />
                  <span>{uploading ? "Enviando..." : "Clique para selecionar (PDF, JPG, PNG — até 10MB)"}</span>
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" hidden disabled={uploading} onChange={handleFile} data-testid="invoice-file-input" />
                </label>
              )}
            </div>
          ) : (
            <div className="invoice-panel">
              <input type="url" placeholder="https://exemplo.com/nota-fiscal.pdf" data-testid="warranty-invoice-input" value={form.invoice_source === "link" ? form.invoice_url : ""} onChange={(e) => setForm({ ...form, invoice_url: e.target.value, invoice_source: e.target.value ? "link" : "", invoice_filename: "" })} />
              {form.invoice_source === "link" && form.invoice_url && (
                <button type="button" className="text-button invoice-open-link" data-testid="open-invoice-link-button" onClick={openInvoice}>Abrir link em nova aba →</button>
              )}
            </div>
          )}
        </div>
        {error && <div className="error form-error" data-testid="warranty-save-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary" data-testid="cancel-warranty-button" onClick={onClose}>Cancelar</button>
          <button className="primary" data-testid="save-warranty-button">{editing ? "Confirmar edição" : "Salvar garantia"}</button>
        </div>
      </form>
    </div></div>
  );
}

function WarrantiesPage({ data, refresh, user }) {
  const [modal, setModal] = useState(null);
  const [companyFilter, setCompanyFilter] = useState("");
  const [companies, setCompanies] = useState([]);
  useEffect(() => { http.get("/companies").then((response) => setCompanies(response.data)).catch(() => {}); }, []);
  const list = (data?.warranties || []).filter((w) => !companyFilter || w.company_id === companyFilter);
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">GARANTIAS / {list.length} REGISTROS</p><h1>Garantias</h1><p className="muted">Controle de garantias com alerta de vencimento.</p></div>
        <div className="head-actions">
          <select className="equipment-company-filter" data-testid="warranty-company-filter" aria-label="Filtrar garantias por empresa" value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}><option value="">Todas as empresas</option>{companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select>
          {can(user, "manage_warranties") && <button className="primary" data-testid="add-warranty-button" onClick={() => setModal({ new: true })}><Plus size={18} /> Nova garantia</button>}
        </div>
      </header>
      <section className="panel table-panel"><div className="table-wrap">
        <table>
          <thead><tr><th>Equipamento</th><th>Empresa</th><th>Tipo</th><th>Início</th><th>Término</th><th>Status</th><th>Fornecedor</th><th>NF</th><th className="col-actions">Ações</th></tr></thead>
          <tbody>
            {list.map((w) => {
              const token = localStorage.getItem("asset_token");
              const openNf = () => {
                if (!w.invoice_url) return;
                if (w.invoice_source === "upload") {
                  const abs = w.invoice_url.startsWith("http") ? w.invoice_url : `${process.env.REACT_APP_BACKEND_URL}${w.invoice_url}`;
                  window.open(`${abs}?auth=${encodeURIComponent(token)}`, "_blank");
                } else {
                  window.open(w.invoice_url, "_blank");
                }
              };
              return (
              <tr key={w.id}>
                <td><strong className="mono">{w.equipment_id}</strong></td>
                <td>{w.company_name || "—"}</td>
                <td><span className="tag">{w.warranty_type}</span></td>
                <td>{date(w.start_date)}</td>
                <td>{date(w.end_date)}</td>
                <td><span className={`status warranty-${w.state}`}>{w.state === "expired" ? "Vencida" : w.state === "soon" ? "Próxima" : "OK"}</span></td>
                <td>{w.supplier_contact || "—"}</td>
                <td>{w.invoice_url ? <button type="button" className="text-button nf-open" data-testid={`open-warranty-nf-${w.id}-button`} onClick={openNf}><FileText size={13} /> Abrir NF</button> : <span className="muted-inline">—</span>}</td>
                <td className="row-actions">
                  {can(user, "edit_records") && <button className="icon-button edit" data-testid={`edit-warranty-${w.id}-button`} onClick={() => setModal(w)}><Pencil size={15} /></button>}
                  {can(user, "manage_warranties") && <button className="icon-button danger" data-testid={`delete-warranty-${w.id}-button`} onClick={async () => { if (window.confirm("Remover garantia?")) { await http.delete(`/warranties/${w.id}`); refresh(); } }}><Trash2 size={15} /></button>}
                </td>
              </tr>
            );})}
          </tbody>
        </table>
        {!list.length && <div className="empty">Nenhuma garantia registrada.</div>}
      </div></section>
      {modal && <WarrantyModal item={modal.new ? null : modal} equipment={data?.equipment || []} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
    </>
  );
}

function MaintenanceModal({ item, equipment, onClose, onSaved }) {
  const readOnly = !!item?.view;
  const editing = !!item && !readOnly;
  const [form, setForm] = useState(item ? { ...item, cost: formatCurrencyInput(item.cost), status: item.status || "Aguardando Início" } : { equipment_id: "", maintenance_type: "Corretiva", description: "", entry_date: new Date().toISOString().slice(0, 10), exit_date: "", cost: "0,00", technician: "", location: "", status: "Aguardando Início" });
  const [justification, setJustification] = useState("");
  const [error, setError] = useState("");
  const save = async (e) => {
    e.preventDefault(); setError("");
    if (readOnly) { onClose(); return; }
    try {
      const payload = { ...form, cost: parseCurrencyInput(form.cost) };
      if (editing) {
        if (!justification.trim()) { setError("Informe a justificativa"); return; }
        await http.put(`/maintenance/${item.id}`, { ...payload, justification: justification.trim() });
      } else {
        await http.post("/maintenance", payload);
      }
      onSaved();
    } catch (err) { setError(err.response?.data?.detail || "Não foi possível salvar a manutenção"); }
  };
  return (
    <div className="modal-backdrop"><div className="modal">
      <div className="modal-head"><div><p className="eyebrow">{readOnly ? "VISUALIZAÇÃO" : editing ? "EDIÇÃO AUDITADA" : "MANUTENÇÃO"}</p><h2>{readOnly ? "Detalhes da manutenção" : editing ? "Editar manutenção" : "Nova manutenção"}</h2></div>
        <button className="icon-button" data-testid="close-maintenance-modal-button" onClick={onClose}>×</button></div>
      <form onSubmit={save} className="form-grid">
        {editing && <>
          <JustificationBanner />
          <label className="full-field justify-field">Motivo da edição *
            <textarea required data-testid="maintenance-justification-input" placeholder="Descreva o motivo da alteração" value={justification} onChange={(e) => setJustification(e.target.value)} />
          </label>
        </>}
        <label>Hostname (patrimônio) *<input required list="maintenance-hostnames" placeholder="Digite ou selecione um hostname" data-testid="maintenance-equipment-input" value={form.equipment_id} onChange={(e) => setForm({ ...form, equipment_id: e.target.value })} readOnly={readOnly} disabled={readOnly} /><datalist id="maintenance-hostnames">{equipment.map((item) => <option key={item.id} value={item.serial_number}>{item.patrimony_id}</option>)}</datalist></label>
        <label>Tipo<select data-testid="maintenance-type-select" value={form.maintenance_type} onChange={(e) => setForm({ ...form, maintenance_type: e.target.value })} disabled={readOnly}><option>Preventiva</option><option>Programada</option><option>Corretiva</option></select></label>
        <label className="full-field">Descrição / Serviço realizado *<textarea required placeholder="Ex.: Limpeza preventiva e atualização do sistema" data-testid="maintenance-description-input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
        <label>Entrada *<input required type="date" data-testid="maintenance-entry-input" value={form.entry_date} onChange={(e) => setForm({ ...form, entry_date: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
        <label>Saída<input type="date" data-testid="maintenance-exit-input" value={form.exit_date} onChange={(e) => setForm({ ...form, exit_date: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
        <label>Custo (R$)<input inputMode="decimal" placeholder="0,00" data-testid="maintenance-cost-input" value={form.cost} onChange={(e) => setForm({ ...form, cost: formatCurrencyInput(e.target.value) })} readOnly={readOnly} disabled={readOnly} /></label>
        <label>Status<select data-testid="maintenance-status-select" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={readOnly}>{maintenanceStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>Técnico responsável *<input required placeholder="Ex.: João da Silva" data-testid="maintenance-technician-input" value={form.technician} onChange={(e) => setForm({ ...form, technician: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
        <label className="full-field">Local da manutenção *<input required data-testid="maintenance-location-input" placeholder="Ex.: Unidade São Paulo" value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} readOnly={readOnly} disabled={readOnly} /></label>
        {readOnly && <div className="full-field maintenance-last-change"><span>Última alteração de status</span><strong>{formatDateTime(item.last_status_changed_at)}</strong><small>Responsável: {item.last_status_changed_by_name || item.last_status_changed_by_email || "Não informado"}</small></div>}
        {error && <div className="error form-error" data-testid="maintenance-save-error">{error}</div>}
        <div className="modal-actions">
          <button type="button" className="secondary" data-testid="cancel-maintenance-button" onClick={onClose}>{readOnly ? "Fechar" : "Cancelar"}</button>
          {!readOnly && <button className="primary" data-testid="save-maintenance-button">{editing ? "Confirmar edição" : "Salvar manutenção"}</button>}
        </div>
      </form>
    </div></div>
  );
}

function MaintenancePage({ data, refresh, user }) {
  const [modal, setModal] = useState(null);
  const list = data?.recent_maintenance || [];
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">HISTÓRICO / OPERAÇÃO</p><h1>Manutenções</h1><p className="muted">Histórico completo dos serviços realizados nos ativos.</p></div>
        {can(user, "manage_maintenance") && <button className="primary" data-testid="add-maintenance-button" onClick={() => setModal({ new: true })}><Plus size={18} /> Nova manutenção</button>}
      </header>
      <section className="panel table-panel"><div className="table-wrap">
        <table className="maintenance-table">
          <thead><tr><th>Hostname (patrimônio)</th><th>Tipo</th><th>Serviço realizado</th><th>Local</th><th>Técnico</th><th>Entrada</th><th>Custo</th><th>Status</th><th>Última alteração</th><th className="col-actions">Ações</th></tr></thead>
          <tbody>
            {list.map((m) => (
              <tr key={m.id}>
                <td><strong>{m.equipment_id}</strong></td>
                <td><span className="tag">{m.maintenance_type}</span></td>
                <td>{m.description}</td>
                <td><span className="location-cell"><MapPin size={13} />{m.location || "Não informado"}</span></td>
                <td>{m.technician}</td>
                <td>{date(m.entry_date)}</td>
                <td className="mono">{money(m.cost)}</td>
                <td><span className={`status ${maintenanceStatusClass(getMaintenanceStatus(m))}`} data-testid={`maintenance-status-${m.id}-badge`}>{getMaintenanceStatus(m)}</span></td>
                <td><span className="maintenance-change"><b>{formatDateTime(m.last_status_changed_at)}</b><small>{m.last_status_changed_by_name || m.last_status_changed_by_email || "Não informado"}</small></span></td>
                <td className="row-actions">
                  <button className="icon-button" data-testid={`view-maintenance-${m.id}-button`} onClick={() => setModal({ ...m, view: true })} title="Visualizar manutenção"><Eye size={15} /></button>
                  {can(user, "edit_records") && <button className="icon-button edit" data-testid={`edit-maintenance-${m.id}-button`} onClick={() => setModal(m)}><Pencil size={15} /></button>}
                  {can(user, "manage_maintenance") && <button className="icon-button danger" data-testid={`delete-maintenance-${m.id}-button`} onClick={async () => { if (window.confirm("Remover manutenção?")) { await http.delete(`/maintenance/${m.id}`); refresh(); } }}><Trash2 size={15} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!list.length && <div className="empty">Nenhuma manutenção registrada ainda.</div>}
      </div></section>
      {modal && <MaintenanceModal item={modal.new ? null : modal} equipment={data?.equipment || []} onClose={() => setModal(null)} onSaved={() => { setModal(null); refresh(); }} />}
    </>
  );
}

function buildMaintenanceReport(records, filters) {
  const availableLocations = [...new Set(records.map((record) => (record.location || "Não informado").trim() || "Não informado"))].sort();
  const availableTypes = [...new Set(records.map((record) => record.maintenance_type || "Não informado"))].sort();
  const availableEquipment = [...new Set(records.map((record) => record.equipment_id || "Não informado"))].sort();
  const availableTechnicians = [...new Set(records.map((record) => record.technician || "Não informado"))].sort();
  const items = records.filter((record) => {
    const location = (record.location || "Não informado").trim() || "Não informado";
    const status = getMaintenanceStatus(record);
    const cost = Number(record.cost) || 0;
    return (!filters.start_date || record.entry_date >= filters.start_date) && (!filters.end_date || record.entry_date <= filters.end_date) && (!filters.location || location === filters.location) && (!filters.maintenance_type || record.maintenance_type === filters.maintenance_type) && (!filters.status || status === filters.status) && (!filters.equipment_id || record.equipment_id === filters.equipment_id) && (!filters.technician || record.technician === filters.technician) && (filters.min_cost === "" || cost >= Number(filters.min_cost)) && (filters.max_cost === "" || cost <= Number(filters.max_cost));
  }).map((record) => ({ ...record, location: (record.location || "Não informado").trim() || "Não informado", status: getMaintenanceStatus(record), cost: Number(record.cost) || 0 }));
  const aggregate = (key) => {
    const groups = {};
    items.forEach((record) => {
      const label = record[key] || "Não informado";
      const group = groups[label] || { label, total: 0, completed: 0, in_progress: 0, cost: 0 };
      group.total += 1; group[record.status === "Concluída" ? "completed" : "in_progress"] += 1; group.cost += Number(record.cost) || 0; groups[label] = group;
      group.total += 1; group[record.status === "Manutenção Finalizada" ? "completed" : "in_progress"] += 1; group.cost += Number(record.cost) || 0; groups[label] = group;
    });
    return Object.values(groups).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  };
  const months = {};
  items.forEach((record) => { const month = record.entry_date?.slice(0, 7) || "Sem data"; const group = months[month] || { month, total: 0, completed: 0, in_progress: 0 }; group.total += 1; group[record.status === "Manutenção Finalizada" ? "completed" : "in_progress"] += 1; months[month] = group; });
  const totalCost = items.reduce((total, record) => total + (Number(record.cost) || 0), 0);
  return { available_locations: availableLocations, available_types: availableTypes, available_equipment: availableEquipment, available_technicians: availableTechnicians, metrics: { total: items.length, completed: items.filter((item) => item.status === "Manutenção Finalizada").length, in_progress: items.filter((item) => item.status !== "Manutenção Finalizada").length, total_cost: totalCost, average_cost: items.length ? totalCost / items.length : 0, locations: new Set(items.map((item) => item.location)).size }, by_location: aggregate("location"), by_type: aggregate("maintenance_type"), by_month: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)), items };
}

function MaintenanceReportsPage() {
  const [report, setReport] = useState(null);
  const [showReport, setShowReport] = useState(false);
  const [filters, setFilters] = useState({ start_date: "", end_date: "", location: "", maintenance_type: "", status: "", equipment_id: "", technician: "", min_cost: "", max_cost: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const load = async () => {
      setLoading(true); setError("");
      try {
        const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== ""));
        const { data } = await http.get(`/maintenance/report${params.toString() ? `?${params}` : ""}`);
        setReport(data);
      } catch (err) {
        if ([404, 405].includes(err.response?.status)) {
          try { const { data } = await http.get("/maintenance"); setReport(buildMaintenanceReport(data, filters)); }
          catch (fallbackError) { setError(fallbackError.response?.data?.detail || "Não foi possível carregar o relatório"); }
        } else setError(err.response?.data?.detail || "Não foi possível carregar o relatório");
      }
      finally { setLoading(false); }
    };
    load();
  }, [filters]);
  const metrics = report?.metrics || {};
  const statusTotal = metrics.total || 1;
  const completedPercent = ((metrics.completed || 0) / statusTotal) * 100;
  const maxLocation = Math.max(...(report?.by_location || []).map((item) => item.total), 1);
  const maxMonth = Math.max(...(report?.by_month || []).map((item) => item.total), 1);
  return (
    <>
      <header className="page-head">
        <div><p className="eyebrow">ANÁLISE / MANUTENÇÕES</p><h1>Relatórios de manutenção</h1><p className="muted">Acompanhe volume, situação, custos e onde os serviços foram realizados.</p></div>
        <div className="head-actions report-actions"><button className="secondary" onClick={() => setFilters({ start_date: "", end_date: "", location: "", maintenance_type: "", status: "", equipment_id: "", technician: "", min_cost: "", max_cost: "" })}><Activity size={16} /> Limpar filtros</button><button className="primary" data-testid="generate-maintenance-report-button" onClick={() => setShowReport(true)} disabled={loading}><FileText size={16} /> Gerar relatório</button></div>
      </header>
      <section className="report-filters panel">
        <label>Período inicial<input type="date" value={filters.start_date} onChange={(e) => setFilters({ ...filters, start_date: e.target.value })} /></label>
        <label>Período final<input type="date" value={filters.end_date} onChange={(e) => setFilters({ ...filters, end_date: e.target.value })} /></label>
        <label>Local<select value={filters.location} onChange={(e) => setFilters({ ...filters, location: e.target.value })}><option value="">Todos os locais</option>{(report?.available_locations || []).map((place) => <option key={place}>{place}</option>)}</select></label>
        <label>Tipo<select value={filters.maintenance_type} onChange={(e) => setFilters({ ...filters, maintenance_type: e.target.value })}><option value="">Todos os tipos</option>{(report?.available_types || []).map((type) => <option key={type}>{type}</option>)}</select></label>
        <label>Status<select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">Todos os status</option>{maintenanceStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        <label>Equipamento<select value={filters.equipment_id} onChange={(e) => setFilters({ ...filters, equipment_id: e.target.value })}><option value="">Todos os equipamentos</option>{(report?.available_equipment || []).map((equipment) => <option key={equipment}>{equipment}</option>)}</select></label>
        <label>Técnico<select value={filters.technician} onChange={(e) => setFilters({ ...filters, technician: e.target.value })}><option value="">Todos os técnicos</option>{(report?.available_technicians || []).map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>Custo mínimo<input type="number" min="0" step="0.01" placeholder="R$ 0,00" value={filters.min_cost} onChange={(e) => setFilters({ ...filters, min_cost: e.target.value })} /></label>
        <label>Custo máximo<input type="number" min="0" step="0.01" placeholder="Sem limite" value={filters.max_cost} onChange={(e) => setFilters({ ...filters, max_cost: e.target.value })} /></label>
      </section>
      {error && <div className="error page-error">{error}</div>}
      {loading ? <div className="loading">Atualizando relatório...</div> : <>
        <section className="metric-grid report-metrics">
          <Metric icon={<ClipboardList />} label="Manutenções no período" value={metrics.total || 0} tone="blue" />
          <Metric icon={<ShieldCheck />} label="Concluídas" value={metrics.completed || 0} tone="green" />
          <Metric icon={<Wrench />} label="Em andamento" value={metrics.in_progress || 0} tone="orange" />
          <Metric icon={<MapPin />} label="Locais atendidos" value={metrics.locations || 0} tone="red" />
        </section>
        <section className="dashboard-grid report-grid">
          <div className="panel report-panel"><div className="panel-head"><div><h2>Situação das manutenções</h2><p className="muted">Concluídas versus serviços em andamento</p></div><BarChart3 size={19} /></div>
            <div className="report-donut" style={{ background: `conic-gradient(#20ad75 0 ${completedPercent}%, #f3aa25 ${completedPercent}% 100%)` }}><div className="donut-center"><strong>{metrics.total || 0}</strong><span>serviços</span></div></div>
            <div className="legend-row"><span><i className="legend-dot completed" />Concluídas <b>{metrics.completed || 0}</b></span><span><i className="legend-dot progress" />Em andamento <b>{metrics.in_progress || 0}</b></span></div>
          </div>
          <div className="panel report-panel"><div className="panel-head"><div><h2>Atendimentos por local</h2><p className="muted">Distribuição dos serviços realizados</p></div><MapPin size={19} /></div>
            <div className="horizontal-bars">{(report?.by_location || []).map((item) => <div className="horizontal-bar-row" key={item.label}><div><span>{item.label}</span><b>{item.total}</b></div><div className="bar-track"><i className="bar location-bar" style={{ width: `${(item.total / maxLocation) * 100}%` }} /></div></div>)}{!report?.by_location?.length && <div className="empty">Nenhuma manutenção no filtro selecionado.</div>}</div>
          </div>
        </section>
        <section className="dashboard-grid report-grid">
          <div className="panel report-panel"><div className="panel-head"><div><h2>Volume por mês</h2><p className="muted">Entrada das manutenções no período</p></div><Activity size={19} /></div>
            <div className="month-bars">{(report?.by_month || []).map((item) => <div className="month-bar-item" key={item.month}><div className="month-bar-track"><i style={{ height: `${(item.total / maxMonth) * 100}%` }} /></div><b>{item.total}</b><span>{item.month}</span></div>)}{!report?.by_month?.length && <div className="empty">Nenhuma manutenção no filtro selecionado.</div>}</div>
          </div>
          <div className="panel report-panel"><div className="panel-head"><div><h2>Resumo financeiro</h2><p className="muted">Custos registrados no período</p></div><ClipboardList size={19} /></div><div className="finance-summary"><span>Custo total<strong>{money(metrics.total_cost)}</strong></span><span>Custo médio<strong>{money(metrics.average_cost)}</strong></span></div><div className="report-type-list">{(report?.by_type || []).map((item) => <div key={item.label}><span>{item.label}</span><b>{item.total} <small>{money(item.cost)}</small></b></div>)}</div></div>
        </section>
        <section className="panel table-panel report-detail-panel">
          <div className="panel-head"><div><h2>Detalhamento dos serviços</h2><p className="muted">Registros incluídos conforme os filtros selecionados</p></div><FileText size={19} /></div>
          <div className="table-wrap"><table><thead><tr><th>Equipamento</th><th>Tipo</th><th>Descrição</th><th>Local</th><th>Técnico</th><th>Entrada</th><th>Status</th><th>Custo</th></tr></thead><tbody>{(report?.items || []).map((item) => <tr key={item.id}><td><strong>{item.equipment_id}</strong></td><td><span className="tag">{item.maintenance_type}</span></td><td>{item.description}</td><td>{item.location}</td><td>{item.technician}</td><td>{date(item.entry_date)}</td><td><span className={`status ${maintenanceStatusClass(item.status)}`}>{item.status}</span></td><td className="mono">{money(item.cost)}</td></tr>)}</tbody></table>{!(report?.items || []).length && <div className="empty">Nenhum serviço encontrado com os filtros selecionados.</div>}</div>
        </section>
      </>}
      {showReport && <div className="modal-backdrop report-modal"><article className="report-document">
        <header className="report-document-head"><div><p className="eyebrow">ASSETGUARD / RELATÓRIO OPERACIONAL</p><h2>Relatório detalhado de manutenções</h2><p>Gerado em {new Date().toLocaleString("pt-BR")}</p></div><div className="report-document-actions"><button className="secondary no-print" onClick={() => setShowReport(false)}>Fechar</button><button className="primary no-print" onClick={() => window.print()}><Printer size={16} /> Imprimir relatório</button></div></header>
        <section className="report-document-summary"><div><span>Registros</span><strong>{metrics.total || 0}</strong></div><div><span>Finalizadas</span><strong>{metrics.completed || 0}</strong></div><div><span>Em aberto</span><strong>{metrics.in_progress || 0}</strong></div><div><span>Custo total</span><strong>{money(metrics.total_cost)}</strong></div></section>
        <section className="report-document-filters"><h3>Critérios utilizados</h3><div><span>Período: {filters.start_date || "Início"} até {filters.end_date || "Hoje"}</span><span>Local: {filters.location || "Todos"}</span><span>Tipo: {filters.maintenance_type || "Todos"}</span><span>Status: {filters.status || "Todos"}</span><span>Equipamento: {filters.equipment_id || "Todos"}</span><span>Técnico: {filters.technician || "Todos"}</span><span>Custo: {filters.min_cost || "0"} a {filters.max_cost || "sem limite"}</span></div></section>
        <table className="report-document-table"><thead><tr><th>Equipamento</th><th>Tipo</th><th>Descrição</th><th>Local</th><th>Técnico</th><th>Entrada</th><th>Status</th><th>Custo</th></tr></thead><tbody>{(report?.items || []).map((item) => <tr key={item.id}><td>{item.equipment_id}</td><td>{item.maintenance_type}</td><td>{item.description}</td><td>{item.location}</td><td>{item.technician}</td><td>{date(item.entry_date)}</td><td>{item.status}</td><td>{money(item.cost)}</td></tr>)}</tbody></table>
        {!(report?.items || []).length && <p className="empty">Nenhum serviço encontrado para os filtros selecionados.</p>}
      </article></div>}
    </>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [checking, setChecking] = useState(true);
  const load = async () => { try { const { data } = await http.get("/dashboard"); setData(data); } catch (e) {} };
  useEffect(() => {
    http.get("/auth/me").then((r) => { setUser(r.data); load(); }).catch(() => {}).finally(() => setChecking(false));
  }, []);
  if (checking) return <div className="loading">Carregando workspace...</div>;
  if (!user) return <Login onLogin={(u) => { setUser(u); load(); }} />;
  return (
    <Shell user={user} onUserUpdated={(updated) => setUser(updated)} onLogout={() => { localStorage.removeItem("asset_token"); setUser(null); }}>
      <Routes>
        <Route path="/" element={<Dashboard data={data} refresh={load} user={user} />} />
        <Route path="/equipamentos" element={<EquipmentPage data={data} refresh={load} user={user} />} />
        <Route path="/empresas" element={can(user, "manage_companies") ? <CompaniesPage http={http} /> : <Navigate to="/" />} />
        <Route path="/garantias" element={<WarrantiesPage data={data} refresh={load} user={user} />} />
        <Route path="/manutencoes" element={<MaintenancePage data={data} refresh={load} user={user} />} />
        <Route path="/relatorios/manutencoes" element={can(user, "view_reports") ? <MaintenanceReportsPage /> : <Navigate to="/" />} />
        <Route path="/usuarios" element={isAdmin(user) ? <AdminPage http={http} /> : <Navigate to="/" />} />
        <Route path="/auditoria" element={isAdmin(user) ? <AuditPage http={http} /> : <Navigate to="/" />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Shell>
  );
}
export default function Root() { return <BrowserRouter><App /></BrowserRouter>; }
