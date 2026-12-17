import { useEffect, useState } from "react";
import {
  Activity, ArrowUpRight, Bell, CarFront, CheckCircle2, ChevronDown,
  ChevronLeft, CircleHelp, FileText, Inbox, LayoutDashboard, LockKeyhole,
  Menu, Plus, Settings2, Sparkles, Users, LogOut
} from "lucide-react";

const modules = [
  { id: "home", label: "Inicio", icon: LayoutDashboard },
  { id: "inbox", label: "Inbox", icon: Inbox, note: "WhatsApp · Instagram · Messenger" },
  { id: "cases", label: "Expedientes", icon: CarFront, note: "Captación y carpeta del vehículo" },
  { id: "operations", label: "Operación", icon: Activity, note: "Clientes · seguimiento · documentos" },
  { id: "capture", label: "Captación", icon: Plus, note: "Ingreso inicial de vehículos" },
];
const links = { inbox: "/inbox", cases: "/workspace", capture: "/captacion.html" };

function App() {
  const [active, setActive] = useState("home");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/session", { credentials: "same-origin", cache: "no-store" })
      .then(r => r.json())
      .then(data => { if (live) setAuthenticated(Boolean(data.authenticated)); })
      .catch(() => { if (live) setError("No se pudo comprobar la sesión."); })
      .finally(() => { if (live) setChecking(false); });
    return () => { live = false; };
  }, []);

  async function signIn(e) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const response = await fetch("/api/login", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo iniciar sesión.");
      const verify = await fetch("/api/session", { credentials: "same-origin", cache: "no-store" });
      const session = await verify.json();
      if (!session.authenticated) throw new Error("La sesión no quedó guardada. Revisá la configuración del acceso.");
      setAuthenticated(true); setPassword("");
    } catch (e) { setError(e.message || "Error de acceso."); }
    finally { setBusy(false); }
  }

  async function signOut() {
    try { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); }
    finally { setAuthenticated(false); setActive("home"); }
  }

  if (checking) return <div className="auth-screen"><div className="auth-card"><div className="brand-mark">P</div><div className="auth-loading">Preparando tu espacio de trabajo…</div></div></div>;
  if (!authenticated) return <div className="auth-screen">
    <form className="auth-card" onSubmit={signIn}>
      <div className="auth-brand"><div className="brand-mark">P</div><span className="brand-word">PITLANE</span></div>
      <span className="eyebrow">ESPACIO PRIVADO</span>
      <h1>Todo listo para trabajar.</h1>
      <p>Ingresá una vez para acceder a las áreas de trabajo de Pitlane.</p>
      <label htmlFor="workspace-password">Contraseña de acceso</label>
      <input id="workspace-password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Ingresar contraseña" required autoFocus />
      {error && <div className="auth-error">{error}</div>}
      <button className="auth-submit" disabled={busy}>{busy ? "Ingresando…" : "Entrar al workspace"} <ArrowUpRight size={16}/></button>
      <div className="auth-foot"><LockKeyhole size={13}/> Sesión privada · acceso unificado</div>
    </form>
  </div>;

  const activeModule = modules.find(m => m.id === active);
  const openModule = id => setActive(id);
  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? "" : "sidebar-closed"}`}>
      <div className="brand-row"><div className="brand-mark">P</div><span className="brand-word">PITLANE</span><button className="icon-button sidebar-collapse" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú"><ChevronLeft size={17}/></button></div>
      <div className="workspace-switch"><span className="workspace-avatar">PL</span><span className="workspace-copy"><b>Pitlane</b><small>Workspace privado</small></span><ChevronDown size={15}/></div>
      <div className="nav-label">ESPACIO DE TRABAJO</div>
      <nav className="main-nav">{modules.map(({id,label,icon:Icon,note}) => <button key={id} className={`nav-item ${active===id?"selected":""}`} onClick={() => openModule(id)} title={note||label}><Icon size={17}/><span>{label}</span>{id==="inbox"&&<i className="nav-indicator"/>}</button>)}</nav>
      <div className="nav-label nav-label-spaced">GESTIÓN</div>
      <button className={`nav-item ${active==="operations"?"selected":""}`} onClick={() => openModule("operations")}><Users size={17}/><span>Clientes</span></button>
      <button className={`nav-item ${active==="operations"?"selected":""}`} onClick={() => openModule("operations")}><CheckCircle2 size={17}/><span>Seguimiento</span></button>
      <button className={`nav-item ${active==="operations"?"selected":""}`} onClick={() => openModule("operations")}><FileText size={17}/><span>Documentos</span></button>
      <div className="sidebar-bottom">
        <button className="nav-item" onClick={signOut}><LogOut size={17}/><span>Cerrar sesión</span></button>
        <div className="profile-row"><div className="profile-avatar">P</div><div><b>Administrador</b><small>Pitlane · sesión activa</small></div></div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="topbar-left">{!sidebarOpen&&<button className="icon-button" onClick={()=>setSidebarOpen(true)}><Menu size={18}/></button>}<span className="breadcrumb">PITLANE <span>/</span> {activeModule?.label.toUpperCase()||"INICIO"}</span></div>
        <div className="topbar-actions"><span className="connection"><i/> Sesión unificada</span><button className="icon-button" title="Cerrar sesión" onClick={signOut}><LogOut size={16}/></button><span className="help-button"><LockKeyhole size={14}/> Privado</span></div>
      </header>
      {active==="home"&&<Home openModule={openModule}/>}
      {active==="inbox"&&<EmbeddedModule title="Inbox multicanal" description="Conversaciones centralizadas de WhatsApp, Instagram y Messenger." src={links.inbox}/>}
      {active==="cases"&&<EmbeddedModule title="Expedientes de vehículos" description="Carpetas de captación, evaluación, documentación y aprobación." src={links.cases}/>}
      {active==="operations"&&<EmbeddedModule title="Operación" description="Clientes, interesados, seguimiento, documentos y operaciones." src={links.cases}/>}
      {active==="capture"&&<EmbeddedModule title="Captación" description="Formulario de ingreso y evaluación inicial del vehículo." src={links.capture}/>}
    </main>
  </div>;
}

function Home({openModule}) {
  return <section className="content home-content">
    <div className="welcome-line"><span className="eyebrow">PITLANE / OPERATIONS</span><span className="date-label">YERBA BUENA · TUCUMÁN</span></div>
    <div className="hero"><div className="hero-copy"><div className="hero-kicker"><Sparkles size={14}/> ESPACIO DE TRABAJO</div><h1>Tu operación,<br/><span>en un solo lugar.</span></h1><p>Conversaciones, expedientes y gestión diaria dentro de una misma interfaz.</p></div><div className="hero-symbol"><div className="symbol-ring"/><div className="symbol-core">P</div></div></div>
    <div className="section-heading"><div><span className="eyebrow">ACCESO DIRECTO</span><h2>Áreas de trabajo</h2></div><span className="section-meta">Un único acceso · sesión compartida</span></div>
    <div className="module-grid">
      <ModuleCard icon={Inbox} title="Inbox" description="Atender mensajes y responder consultas." meta="WhatsApp · Instagram · Messenger" onClick={()=>openModule("inbox")}/>
      <ModuleCard icon={CarFront} title="Expedientes" description="Captar y administrar cada vehículo." meta="Carpetas de clientes" onClick={()=>openModule("cases")}/>
      <ModuleCard icon={Activity} title="Operación" description="Clientes, tareas y documentos." meta="Gestión operativa" onClick={()=>openModule("operations")}/>
      <ModuleCard icon={Plus} title="Captación" description="Abrir una carpeta desde el primer contacto." meta="Formulario de captación" onClick={()=>openModule("capture")}/>
    </div>
    <div className="bottom-note"><div className="note-icon"><CheckCircle2 size={17}/></div><div><b>Una sesión para todo el workspace</b><p>El acceso se valida al entrar. Las secciones internas reutilizan la sesión y no vuelven a pedir la contraseña mientras siga vigente.</p></div><ArrowUpRight size={16}/></div>
  </section>;
}
function ModuleCard({icon:Icon,title,description,meta,onClick}) {
  return <button className="module-card" onClick={onClick}><div className="card-top"><span className="card-icon"><Icon size={19}/></span><ArrowUpRight size={16} className="card-arrow"/></div><div className="card-copy"><h3>{title}</h3><p>{description}</p></div><div className="card-meta">{meta}</div></button>;
}
function EmbeddedModule({title,description,src}) {
  return <section className="embedded-view"><div className="embedded-heading"><div><span className="eyebrow">PITLANE / WORKSPACE</span><h1>{title}</h1><p>{description}</p></div><a href={src} target="_blank" rel="noreferrer" className="open-link">Abrir por separado <ArrowUpRight size={14}/></a></div><iframe title={title} src={src}/></section>;
}
export default App;
