import { useState } from "react";
import {
  Activity, ArrowUpRight, Bell, CarFront, CheckCircle2, ChevronDown,
  ChevronLeft, CircleHelp, FileText, Inbox, LayoutDashboard, Menu,
  MessageSquareText, Plus, Search, Settings2, Sparkles, Users, X
} from "lucide-react";

const modules = [
  { id: "home", label: "Inicio", icon: LayoutDashboard },
  { id: "inbox", label: "Inbox", icon: Inbox, note: "WhatsApp · Instagram · Messenger" },
  { id: "cases", label: "Expedientes", icon: CarFront, note: "Captación y carpeta del vehículo" },
  { id: "operations", label: "Operación", icon: Activity, note: "Clientes · seguimiento · documentos" },
  { id: "capture", label: "Captación", icon: Plus, note: "Ingreso inicial de vehículos" },
];

const links = {
  inbox: "/inbox",
  cases: "/workspace",
  capture: "/captacion.html"
};

function App() {
  const [active, setActive] = useState("home");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [query, setQuery] = useState("");

  const activeModule = modules.find((m) => m.id === active);
  const openModule = (id) => { setActive(id); setQuery(""); };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "" : "sidebar-closed"}`}>
        <div className="brand-row">
          <div className="brand-mark">P</div>
          <span className="brand-word">PITLANE</span>
          <button className="icon-button sidebar-collapse" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú"><ChevronLeft size={17}/></button>
        </div>

        <button className="workspace-switch">
          <span className="workspace-avatar">PL</span>
          <span className="workspace-copy"><b>Pitlane</b><small>Workspace privado</small></span>
          <ChevronDown size={15}/>
        </button>

        <div className="nav-label">ESPACIO DE TRABAJO</div>
        <nav className="main-nav">
          {modules.map(({ id, label, icon: Icon, note }) => (
            <button key={id} className={`nav-item ${active === id ? "selected" : ""}`} onClick={() => openModule(id)} title={note || label}>
              <Icon size={17}/><span>{label}</span>
              {id === "inbox" && <i className="nav-indicator"/>}
            </button>
          ))}
        </nav>

        <div className="nav-label nav-label-spaced">GESTIÓN</div>
        <button className="nav-item" onClick={() => openModule("operations")}><Users size={17}/><span>Clientes</span></button>
        <button className="nav-item" onClick={() => openModule("operations")}><CheckCircle2 size={17}/><span>Seguimiento</span></button>
        <button className="nav-item" onClick={() => openModule("operations")}><FileText size={17}/><span>Documentos</span></button>

        <div className="sidebar-bottom">
          <button className="nav-item"><Settings2 size={17}/><span>Configuración</span></button>
          <div className="profile-row"><div className="profile-avatar">M</div><div><b>Administrador</b><small>Pitlane</small></div><button className="icon-button"><MoreDots/></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            {!sidebarOpen && <button className="icon-button" onClick={() => setSidebarOpen(true)}><Menu size={18}/></button>}
            <span className="breadcrumb">PITLANE <span>/</span> {activeModule?.label.toUpperCase() || "INICIO"}</span>
          </div>
          <div className="topbar-actions">
            <span className="connection"><i/> Sistemas existentes</span>
            <button className="icon-button"><Bell size={17}/></button>
            <button className="help-button"><CircleHelp size={15}/> Ayuda</button>
          </div>
        </header>

        {active === "home" && <Home openModule={openModule}/>}
        {active === "inbox" && <EmbeddedModule title="Inbox multicanal" description="Conversaciones centralizadas de WhatsApp, Instagram y Messenger." src={links.inbox}/>}
        {active === "cases" && <EmbeddedModule title="Expedientes de vehículos" description="Carpetas de captación, evaluación, documentación y aprobación." src={links.cases}/>}
        {active === "operations" && <EmbeddedModule title="Operación" description="Clientes, interesados, seguimiento, documentos y operaciones." src={links.cases}/>}
        {active === "capture" && <EmbeddedModule title="Captación" description="Formulario de ingreso y evaluación inicial del vehículo." src={links.capture}/>}
      </main>
    </div>
  );
}

function MoreDots() {
  return <span className="more-dots">···</span>;
}

function Home({ openModule }) {
  return (
    <section className="content home-content">
      <div className="welcome-line"><span className="eyebrow">PITLANE / OPERATIONS</span><span className="date-label">YERBA BUENA · TUCUMÁN</span></div>
      <div className="hero">
        <div className="hero-copy">
          <div className="hero-kicker"><Sparkles size={14}/> ESPACIO DE TRABAJO</div>
          <h1>Tu operación,<br/><span>en un solo lugar.</span></h1>
          <p>Una interfaz para gestionar conversaciones, vehículos y trabajo operativo de PITLANE.</p>
        </div>
        <div className="hero-symbol"><div className="symbol-ring"/><div className="symbol-core">P</div></div>
      </div>

      <div className="section-heading"><div><span className="eyebrow">ACCESO DIRECTO</span><h2>Áreas de trabajo</h2></div><span className="section-meta">Sistemas conectados en transición</span></div>
      <div className="module-grid">
        <ModuleCard icon={Inbox} title="Inbox" description="Atender mensajes y responder consultas." meta="WhatsApp · Instagram · Messenger" onClick={() => openModule("inbox")}/>
        <ModuleCard icon={CarFront} title="Expedientes" description="Captar y administrar cada vehículo." meta="Carpetas de clientes" onClick={() => openModule("cases")}/>
        <ModuleCard icon={Activity} title="Operación" description="Consultar clientes y tareas de seguimiento." meta="Gestión operativa" onClick={() => openModule("operations")}/>
        <ModuleCard icon={Plus} title="Captación" description="Abrir una carpeta desde el primer contacto." meta="Formulario de captación" onClick={() => openModule("capture")}/>
      </div>

      <div className="bottom-note"><div className="note-icon"><CheckCircle2 size={17}/></div><div><b>Migración sin interrupciones</b><p>Las herramientas actuales siguen funcionando. Esta interfaz reúne sus accesos mientras se integran y prueban sus funciones.</p></div><ArrowUpRight size={16}/></div>
    </section>
  );
}

function ModuleCard({ icon: Icon, title, description, meta, onClick }) {
  return <button className="module-card" onClick={onClick}><div className="card-top"><span className="card-icon"><Icon size={19}/></span><ArrowUpRight size={16} className="card-arrow"/></div><div className="card-copy"><h3>{title}</h3><p>{description}</p></div><div className="card-meta">{meta}</div></button>;
}

function EmbeddedModule({ title, description, src, external = false }) {
  const [failed, setFailed] = useState(false);
  return <section className="embedded-view">
    <div className="embedded-heading"><div><span className="eyebrow">PITLANE / WORKSPACE</span><h1>{title}</h1><p>{description}</p></div><a href={src} target={external ? "_blank" : undefined} rel={external ? "noreferrer" : undefined} className="open-link">Abrir por separado <ArrowUpRight size={14}/></a></div>
    {!failed ? <iframe title={title} src={src} onError={() => setFailed(true)} /> : <div className="embed-fallback"><p>No se pudo mostrar este módulo dentro del espacio.</p><a href={src} target="_blank" rel="noreferrer">Abrir módulo <ArrowUpRight size={14}/></a></div>}
  </section>;
}

export default App;