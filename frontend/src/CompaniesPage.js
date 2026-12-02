import { Building2, Eye, LoaderCircle, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

const emptyForm = { name: "", active: true, trade_name: "", document: "", email: "", phone: "", address: "", number: "", city: "", state: "", zip_code: "" };

function CompanyModal({ http, company, readOnly, onClose, onSaved }) {
  const [form, setForm] = useState(company || emptyForm);
  const [error, setError] = useState("");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookingUpCep, setLookingUpCep] = useState(false);
  const set = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const lookup = async () => {
    setError("");
    const document = form.document.replace(/\D/g, "");
    if (document.length !== 14) { setError("Informe um CNPJ com 14 dígitos para consultar"); return; }
    setLookingUp(true);
    try { const { data } = await http.get(`/companies/lookup/${document}`); setForm((current) => ({ ...current, ...data })); }
    catch (err) { setError(err.response?.data?.detail || "Não foi possível consultar o CNPJ"); }
    finally { setLookingUp(false); }
  };
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    try { if (company) await http.put(`/companies/${company.id}`, form); else await http.post("/companies", form); onSaved(); }
    catch (err) { setError(err.response?.data?.detail || "Não foi possível cadastrar a empresa"); }
  };
  const lookupCep = async () => {
    const cep = form.zip_code.replace(/\D/g, "");
    if (cep.length !== 8) return;
    setLookingUpCep(true);
    try { const { data } = await http.get(`/address/lookup/${cep}`); setForm((current) => ({ ...current, ...data, number: current.number || "" })); }
    catch (err) { setError(err.response?.data?.detail || "Não foi possível consultar o CEP"); }
    finally { setLookingUpCep(false); }
  };
  return <div className="modal-backdrop"><div className="modal user-modal">
    <div className="modal-head"><div><p className="eyebrow">CADASTRO / ORGANIZAÇÃO</p><h2>{readOnly ? "Visualizar empresa" : company ? "Editar empresa" : "Nova empresa"}</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={18} /></button></div>
    <form onSubmit={submit} className="form-grid">
      <label className="full-field">CNPJ <div className="head-actions"><input disabled={readOnly} data-testid="company-document-input" placeholder="00.000.000/0000-00" value={form.document} onChange={(event) => set("document", event.target.value)} /><button type="button" className="secondary" data-testid="lookup-company-button" onClick={lookup} disabled={readOnly || lookingUp}>{lookingUp ? <LoaderCircle size={16} /> : <Search size={16} />} Buscar dados</button></div><small className="muted">Opcional. Você também pode cadastrar a empresa manualmente.</small></label>
      <label>Razão social / Nome *<input disabled={readOnly} required data-testid="company-name-input" value={form.name} onChange={(event) => set("name", event.target.value)} /></label>
      <div className="check-row"><span>Status: <strong>{form.active !== false ? "Ativa" : "Inativa"}</strong></span><button type="button" className="secondary" data-testid="company-toggle-status-button" disabled={readOnly} onClick={() => set("active", form.active === false)}>{form.active !== false ? "Desativar empresa" : "Ativar empresa"}</button></div>
      <label>Nome fantasia<input disabled={readOnly} value={form.trade_name} onChange={(event) => set("trade_name", event.target.value)} /></label>
      <label>E-mail<input disabled={readOnly} type="email" value={form.email} onChange={(event) => set("email", event.target.value)} /></label>
      <label>Telefone<input disabled={readOnly} value={form.phone} onChange={(event) => set("phone", event.target.value)} /></label>
      <label>CEP<input disabled={readOnly} value={form.zip_code} onChange={(event) => set("zip_code", event.target.value)} onBlur={lookupCep} />{lookingUpCep && <small className="muted">Buscando endereço...</small>}</label>
      <label className="full-field">Endereço<input disabled={readOnly} value={form.address} onChange={(event) => set("address", event.target.value)} /></label>
      <label>Número<input disabled={readOnly} placeholder="Preencha o número" value={form.number} onChange={(event) => set("number", event.target.value)} /></label>
      <label>Cidade<input disabled={readOnly} value={form.city} onChange={(event) => set("city", event.target.value)} /></label>
      <label>UF<input disabled={readOnly} maxLength="2" value={form.state} onChange={(event) => set("state", event.target.value.toUpperCase())} /></label>
      {error && <div className="error form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>{readOnly ? "Fechar" : "Cancelar"}</button>{!readOnly && <button className="primary" data-testid="save-company-button"><Plus size={16} /> {company ? "Salvar alterações" : "Cadastrar empresa"}</button>}</div>
    </form>
  </div></div>;
}

export default function CompaniesPage({ http }) {
  const [companies, setCompanies] = useState([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null);
  const load = async () => { try { const { data } = await http.get("/companies"); setCompanies(data); } catch (err) { setError(err.response?.data?.detail || "Não foi possível carregar as empresas"); } };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const remove = async (company) => {
    if (!window.confirm(`Remover a empresa ${company.name}?`)) return;
    try { await http.delete(`/companies/${company.id}`); load(); }
    catch (err) { setError(err.response?.data?.detail || "Não foi possível remover a empresa"); }
  };
  return <>
    <header className="page-head"><div><p className="eyebrow">CADASTRO / ORGANIZAÇÃO</p><h1>Empresas</h1><p className="muted">Cadastre empresas para vinculá-las aos equipamentos.</p></div><button className="primary" data-testid="new-company-button" onClick={() => setCreating(true)}><Plus size={18} /> Nova empresa</button></header>
    {error && <div className="error page-error">{error}</div>}
    <section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>Empresa</th><th>CNPJ</th><th>Localização</th><th>Status</th><th className="col-actions">Ações</th></tr></thead><tbody>
      {companies.map((company) => <tr key={company.id}><td><div className="asset-name"><div className="device-icon"><Building2 size={16} /></div><span><strong>{company.name}</strong><small>{company.trade_name || company.email || ""}</small></span></div></td><td className="mono">{company.document || "Não informado"}</td><td>{[company.city, company.state].filter(Boolean).join(" / ") || "—"}</td><td><span className={`status ${company.active === false ? "descartado" : "disponível"}`}>{company.active === false ? "Inativa" : "Ativa"}</span></td><td className="row-actions"><button className="icon-button" title="Visualizar empresa" data-testid={`view-company-${company.id}-button`} onClick={() => setSelected({ company, readOnly: true })}><Eye size={15} /></button><button className="icon-button edit" title="Editar empresa" data-testid={`edit-company-${company.id}-button`} onClick={() => setSelected({ company, readOnly: false })}><Pencil size={15} /></button><button className="icon-button danger" title="Remover empresa" onClick={() => remove(company)}><Trash2 size={15} /></button></td></tr>)}
    </tbody></table>{!companies.length && <div className="empty company-empty"><Building2 size={30} /><strong>Nenhuma empresa cadastrada</strong><span>Use “Nova empresa” para começar.</span></div>}</div></section>
    {creating && <CompanyModal http={http} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); setError(""); load(); }} />}
    {selected && <CompanyModal http={http} company={selected.company} readOnly={selected.readOnly} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); setError(""); load(); }} />}
  </>;
}
