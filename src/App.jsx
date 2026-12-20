import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownUp, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Bell,
  BookOpen, CalendarDays, CarFront, Check, CheckCircle2, ChevronDown, ChevronLeft,
  ChevronRight, CircleAlert, ClipboardList, Clock3, Database, FileText, Filter,
  Gauge, Grid2X2, ImagePlus, Inbox, LayoutDashboard, ListFilter, LockKeyhole,
  LogOut, Menu, MoreHorizontal, Plus, Search, Settings2, ShieldCheck, SlidersHorizontal,
  Sparkles, Sun, Moon, Upload, Users, X, Zap, Mic
} from "lucide-react";
import Jarvis from "./Jarvis";
import VehicleStudio from "./VehicleStudio";
import "./vehicle-studio.css";

const API = "/api/data";
const INFOAUTO_URL = "https://www.infoauto.com.ar/";
const nav = [
  { id: "home", label: "Inicio", icon: LayoutDashboard, group: "workspace" },
  { id: "capture", label: "Captación", icon: Plus, group: "workspace" },
  { id: "inbox", label: "Inbox", icon: Inbox, group: "workspace", hint: "Mensajes multicanal" },
  { id: "jarvis", label: "Jarvis", icon: Mic, group: "workspace", hint: "Asistente de voz" },
  { id: "stock", label: "Vehículos", icon: CarFront, group: "vehicles" },
  { id: "cases", label: "Expedientes", icon: ClipboardList, group: "vehicles" },
  { id: "agenda", label: "Agenda", icon: CalendarDays, group: "management" },
  { id: "operations", label: "Operación", icon: Activity, group: "management" },
  { id: "contacts", label: "Contactos", icon: Users, group: "management" },
  { id: "opportunities", label: "Oportunidades", icon: Zap, group: "management" },
  { id: "quotes", label: "Presupuestos", icon: FileText, group: "management" },
  { id: "settings", label: "Canales", icon: Settings2, group: "management", hint: "WhatsApp y sitio público" },
  { id: "values", label: "Valores", icon: Gauge, group: "management" },
];
function routeFromPath(pathname) {
  const path = String(pathname || "/").replace(/\/+$/, "") || "/";
  const requested = new URLSearchParams(window.location.search).get("section");
  if (path === "/" && nav.some(item => item.id === requested)) return requested;
  if (path === "/captacion" || path === "/captacion.html") return "capture";
  if (path === "/inbox") return "inbox";
  const match = path.match(/^\/workspace\/([^/]+)$/);
  const section = match?.[1];
  return nav.some(item => item.id === section) ? section : "home";
}
function pathForRoute(id) {
  return id === "home" ? "/" : "/?section=" + encodeURIComponent(id);
}
const emptyData = { vehicles: [], inspections: [], documents: [], followup: [], leads: [], market: [], clients: [], operations: [], history: [], quotes: [], channels: [] };
const statusOptions = ["Contacto inicial","Inspección pendiente","En evaluación","Propuesta comercial","Pendiente de firma","Captación aprobada","Aprobado para publicar","Publicado","En negociación","Reservado","Transferencia en curso","Entregado / cerrado","No captado","Pausado"];
const money = n => n == null || n === "" ? "—" : new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(Number(n)||0);
const marketMoney = r => { const raw=String(field(r,"Observaciones")||"").match(/Moneda:\s*([A-Z]{3})/i)?.[1]?.toUpperCase(); if(!raw)return money(field(r,"Precio publicado")); try{return new Intl.NumberFormat("es-AR",{style:"currency",currency:raw,maximumFractionDigits:0}).format(Number(field(r,"Precio publicado"))||0);}catch{return money(field(r,"Precio publicado"));} };
const fmtDate = v => v ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v)+"T12:00:00" : v).toLocaleDateString("es-AR",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const field = (r,k) => r?.fields?.[k] ?? "";
const recTitle = r => field(r,"Expediente") || [field(r,"Marca"),field(r,"Modelo")].filter(Boolean).join(" ") || "Expediente";
const statusTone = s => /Publicado|Captación aprobada|Entregado|Completada|Recibido/i.test(s) ? "green" : /Reservado|Evaluación|Pendiente|Propuesta|Inspección/i.test(s) ? "amber" : /No captado|Vencido|Pausado/i.test(s) ? "red" : "muted";

async function encodePhoto(file) {
  let blob=file;
  if(file.size>2.4*1024*1024 && /^image\/(jpeg|png|webp)$/i.test(file.type) && typeof createImageBitmap==="function") {
    const bitmap=await createImageBitmap(file);
    const scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));
    canvas.height=Math.max(1,Math.round(bitmap.height*scale));
    canvas.getContext("2d").drawImage(bitmap,0,0,canvas.width,canvas.height);
    bitmap.close?.();
    const compressed=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.82));
    if(compressed && compressed.size<file.size) blob=compressed;
  }
  if(blob.size>3*1024*1024) throw new Error(file.name+": supera 3 MB. Reducila o elegí otra foto.");
  const contentType=blob.type||file.type;
  if(!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(contentType)) throw new Error(file.name+": formato de imagen no compatible.");
  const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("No se pudo leer "+file.name));reader.readAsDataURL(blob);});
  return {contentType,filename:blob!==file?file.name.replace(/\.[^.]+$/,"")+".jpg":file.name,file:String(dataUrl).split(",")[1]};
}

const safeText = v => String(v ?? "").trim();
const parseNumber = v => v === "" || v == null ? undefined : Number(String(v).replace(/[^\d.-]/g,""));
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

async function api(table, method="GET", fields=null, recordId=null) {
  const url = API + "?table=" + encodeURIComponent(table);
  const options = { method, credentials:"same-origin", headers:{"Content-Type":"application/json"} };
  if (method !== "GET") options.body = JSON.stringify({ fields, recordId });
  const response = await fetch(url,options);
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "No se pudo completar la operación.");
  return body;
}
function parseCsv(text) {
  const rows=[]; let row=[], cell="", quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(c==='"'&&quoted&&n==='"'){cell+='"';i++;}else if(c==='"'){quoted=!quoted;}else if((c===","||c===";"||c==="\t")&&!quoted){row.push(cell.trim());cell="";}else if((c==="\n"||c==="\r")&&!quoted){if(cell||row.length){row.push(cell.trim());rows.push(row);}cell="";row=[];if(c==="\r"&&n==="\n")i++;}else cell+=c;}
  if(cell||row.length){row.push(cell.trim());rows.push(row);}
  if(!rows.length)return [];
  const headers=rows.shift().map(h=>h.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim());
  return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i]??""])));
}
function VehicleArt({compact=false}) {
  return <div className={"vehicle-art"+(compact?" compact":"")} aria-hidden="true">
    <div className="art-glow"/><svg viewBox="0 0 620 230" role="presentation">
      <path d="M88 151l24-42c7-13 19-22 34-25l86-18c17-4 33-3 49 4l63 28 102 7c22 2 40 14 51 32l21 35c5 8 2 18-7 22l-20 8H114l-27-15c-10-6-13-24 1-36z" fill="url(#body)" stroke="#c6d0d8" strokeOpacity=".55" strokeWidth="2"/>
      <path d="M164 111l76-17c12-3 23-2 35 3l56 27H145z" fill="#26323d" stroke="#7e8b95" strokeOpacity=".5"/>
      <path d="M347 126l-24-27 119 8c16 1 29 9 39 22z" fill="#26323d" stroke="#7e8b95" strokeOpacity=".5"/>
      <path d="M110 150h410" stroke="#f4f7fa" strokeOpacity=".3" strokeWidth="2"/>
      <path d="M90 158l-12 11 1 18 35 8 10-26zM512 155l22 11 4 19-38 8-9-25z" fill="#dce4e9"/>
      <circle cx="176" cy="187" r="30" fill="#111820" stroke="#84919a" strokeWidth="4"/><circle cx="176" cy="187" r="13" fill="#66737d"/>
      <circle cx="444" cy="187" r="30" fill="#111820" stroke="#84919a" strokeWidth="4"/><circle cx="444" cy="187" r="13" fill="#66737d"/>
      <defs><linearGradient id="body" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#e1e7eb"/><stop offset=".42" stopColor="#788894"/><stop offset="1" stopColor="#26343f"/></linearGradient></defs>
    </svg>
    <span className="art-caption">PITLANE · VEHICLE PROFILE</span>
  </div>;
}
function Pill({children,tone="muted"}) { return <span className={"pill "+tone}><i/>{children}</span>; }
function PageHeader({eyebrow,title,description,action}) {
  return <div className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action&&<div className="header-action">{action}</div>}</div>;
}
function EmptyState({icon:Icon=Database,title,description,action}) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={22}/></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}
function Field({label,children,wide=false,hint}) {
  return <label className={"form-field"+(wide?" wide":"")}><span>{label}</span>{children}{hint&&<small>{hint}</small>}</label>;
}
function Input({label,value,onChange,type="text",placeholder="",wide=false,required=false,step}) {
  return <Field label={label} wide={wide}><input type={type} value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder} required={required} step={step}/></Field>;
}
function Select({label,value,onChange,options,wide=false}) {
  return <Field label={label} wide={wide}><select value={value??""} onChange={e=>onChange(e.target.value)}><option value="">Seleccionar…</option>{options.map(o=><option key={o} value={o}>{o}</option>)}</select></Field>;
}
function App() {
  const [active,setActive]=useState(()=>routeFromPath(window.location.pathname));
  const [menuOpen,setMenuOpen]=useState(false);
  const [authenticated,setAuthenticated]=useState(false);
  const [checking,setChecking]=useState(true);
  const [password,setPassword]=useState("");
  const [authError,setAuthError]=useState("");
  const [busy,setBusy]=useState(false);
  const [data,setData]=useState(emptyData);
  const [loading,setLoading]=useState(false);
  const [loadError,setLoadError]=useState("");
  const [toast,setToast]=useState("");
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("Todos");
  const [selected,setSelected]=useState(null);
  const [stockPreview,setStockPreview]=useState(false);
  const [dollarQuotes,setDollarQuotes]=useState([]);
  const [dollarError,setDollarError]=useState("");
  const [modal,setModal]=useState(null);
  const [saving,setSaving]=useState(false);
  const [operationTab,setOperationTab]=useState("followup");
  const [theme,setTheme]=useState(()=>{try{return localStorage.getItem("pitlane-theme")==="light"?"light":"dark";}catch{return "dark";}});
  const [globalSearch,setGlobalSearch]=useState("");
  const [valumotorQuery,setValumotorQuery]=useState("");
  const [valumotorResults,setValumotorResults]=useState([]);
  const [valumotorLoading,setValumotorLoading]=useState(false);
  const [valumotorError,setValumotorError]=useState("");
  const [valumotorRaw,setValumotorRaw]=useState(null);
  const [valumotorDetail,setValumotorDetail]=useState(null);
  const [valumotorDetailLoading,setValumotorDetailLoading]=useState(false);
  const [photoUploading,setPhotoUploading]=useState(false);
  const [vehicleStudio,setVehicleStudio]=useState(false);



  useEffect(()=>{let live=true;fetch("/api/session",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json()).then(d=>{if(live)setAuthenticated(Boolean(d.authenticated));}).catch(()=>{if(live)setAuthError("No se pudo comprobar la sesión.");}).finally(()=>{if(live)setChecking(false);});return()=>{live=false;};},[]);
  useEffect(()=>{const syncRoute=()=>{setActive(routeFromPath(window.location.pathname));setMenuOpen(false);setSelected(null);setModal(null);};window.addEventListener("popstate",syncRoute);return()=>window.removeEventListener("popstate",syncRoute);},[]);
  useEffect(()=>{if(authenticated)refresh();},[authenticated]);
  useEffect(()=>{if(active==="contacts")setOperationTab("clients");else if(active==="opportunities")setOperationTab("leads");else if(active==="quotes")setOperationTab("quotes");else if(active==="settings")setOperationTab("channels");else if(active==="agenda")setOperationTab("followup");},[active]);
  useEffect(()=>{if(!authenticated)return;let live=true;fetch("/api/dollar",{credentials:"same-origin",cache:"no-store"}).then(r=>r.json()).then(d=>{if(!live)return;if(!Array.isArray(d.quotes))throw new Error(d.error||"Cotización no disponible");setDollarQuotes(d.quotes);setDollarError("");}).catch(e=>{if(live)setDollarError(e.message||"No se pudo consultar el dólar.");});return()=>{live=false;};},[authenticated]);
  useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem("pitlane-theme",theme);}catch{}},[theme]);
  useEffect(()=>{const onKeyDown=e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();document.querySelector(".global-search input")?.focus();}if(e.key==="Escape")setGlobalSearch("");};window.addEventListener("keydown",onKeyDown);return()=>window.removeEventListener("keydown",onKeyDown);},[]);
  async function refresh() {
    setLoading(true);setLoadError("");
    const keys=Object.keys(emptyData);
    const results=await Promise.all(keys.map(async key=>{try{const r=await api(key);return [key,r.records||null];}catch(e){return [key,e.message];}}));
    const next={...emptyData};const errors=[];
    results.forEach(([key,value])=>{if(Array.isArray(value))next[key]=value;else errors.push(key+": "+value);});
    setData(next);if(errors.length)setLoadError(errors.join(" · "));
    setLoading(false);
  }
  function notify(message){setToast(message);window.clearTimeout(notify.timer);notify.timer=window.setTimeout(()=>setToast(""),3000);}
  async function signIn(e){e.preventDefault();setBusy(true);setAuthError("");try{const r=await fetch("/api/login",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});const d=await r.json();if(!r.ok)throw new Error(d.error||"No se pudo ingresar.");const s=await fetch("/api/session",{credentials:"same-origin",cache:"no-store"});if(!(await s.json()).authenticated)throw new Error("La sesión no quedó guardada.");setAuthenticated(true);setPassword("");}catch(e){setAuthError(e.message);}finally{setBusy(false);}}
  async function signOut(){try{await fetch("/api/logout",{method:"POST",credentials:"same-origin"});}finally{setAuthenticated(false);setData(emptyData);setActive("home");}}
  async function save(table,fields,recordId=null){setSaving(true);try{const result=await api(table,recordId?"PATCH":"POST",fields,recordId);await refresh();setModal(null);notify(result.warning||(recordId?"Cambios guardados":"Registro creado"));return result.record||true;}catch(e){notify(e.message);return false;}finally{setSaving(false);}}
  async function uploadVehiclePhotos(vehicle,files) {
    const selectedFiles=Array.from(files||[]).filter(file=>file.type.startsWith("image/"));
    if(!selectedFiles.length)return;
    setPhotoUploading(true);
    try {
      let uploaded=0;
      for(const file of selectedFiles) {
        const inspection=await api("inspections","POST",{
          "Registro de inspección":"Registro fotográfico · "+recTitle(vehicle)+" · "+file.name,
          "Fecha":new Date().toISOString().slice(0,10),
          "Área":"Observación general",
          "Elemento revisado":"Registro fotográfico",
          "Estado":"No revisado",
          "Origen del dato":"Observado por Pitlane",
          "Detalle / observación":"Archivo: "+file.name,
          "Responsable":"Pitlane",
          "Vehículo":[vehicle.id]
        });
        const inspectionId=inspection.record?.id;
        if(!inspectionId)throw new Error("Se creó la inspección pero no se recibió su identificador.");
        const payload=await encodePhoto(file);
        const response=await fetch("/api/vehicle-photo",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({inspectionRecordId:inspectionId,...payload})});
        const result=await response.json();
        if(!response.ok)throw new Error(result.error||"No se pudo subir "+file.name);
        uploaded++;
      }
      await refresh();
      notify(uploaded===1?"Fotografía agregada al expediente":uploaded+" fotografías agregadas al expediente");
    } catch(error) {
      await refresh();
      notify(error.message||"No se pudieron cargar las fotografías.");
    } finally {setPhotoUploading(false);}
  }

  async function uploadVehicleDocument(vehicle,label,kind,file) {
    if(!file)return;
    if(file.size>3*1024*1024){notify("El archivo debe pesar hasta 3 MB.");return;}
    const allowed=/^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/i;
    if(!allowed.test(file.type)){notify("Formato no admitido. Usá PDF, JPG, PNG, WebP o HEIC.");return;}
    setPhotoUploading(true);
    try {
      const existing=(data.documents||[]).find(r=>field(r,"Documento / consulta")===label&&field(r,"Tipo")===kind&&(field(r,"Vehículo")||[]).includes(vehicle.id));
      let recordId=existing?.id;
      if(!recordId){
        const created=await api("documents","POST",{"Documento / consulta":label,"Tipo":kind,"Estado":"Pendiente","Vehículo":[vehicle.id]});
        recordId=created.record?.id;
      }
      if(!recordId)throw new Error("No se pudo crear el registro documental.");
      const buffer=await file.arrayBuffer();
      let binary="";const bytes=new Uint8Array(buffer);for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
      const response=await fetch("/api/vehicle-document",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({documentRecordId:recordId,filename:file.name,contentType:file.type||"application/octet-stream",file:btoa(binary)})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"No se pudo adjuntar el documento.");
      await api("documents","PATCH",{"Estado":"Recibido","Fecha de recepción":new Date().toISOString().slice(0,10)},recordId);
      if(label==="DOC-02") {
        await api("vehicles","PATCH",{"Autorización de publicación":true},vehicle.id);
        setSelected(current=>current?({...current,fields:{...current.fields,"Autorización de publicación":true}}):current);
      }
      await refresh();
      notify("Documento adjuntado. Estado actualizado a Recibido.");
    }catch(error){await refresh();notify(error.message||"No se pudo cargar el documento.");}
    finally{setPhotoUploading(false);}
  }

  async function searchValumotor(e){
    e?.preventDefault?.();
    const q=valumotorQuery.trim();
    if(q.length<2){setValumotorError("Ingresá al menos dos caracteres.");return;}
    setValumotorLoading(true);setValumotorError("");setValumotorResults([]);setValumotorRaw(null);
    try{
      const response=await fetch("/api/valumotor?action=search&q="+encodeURIComponent(q),{credentials:"same-origin",cache:"no-store"});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||"No se pudo consultar Valumotor.");
      const payload=body.data??body;
      const rows=Array.isArray(payload)?payload:(payload.results||payload.resultados||payload.items||payload.data||payload.versions||payload.versiones||[]);
      setValumotorResults(Array.isArray(rows)?rows:[]);
      setValumotorRaw(payload);
      if(!Array.isArray(rows)||!rows.length)setValumotorError("La API respondió, pero no devolvió coincidencias para esa búsqueda.");
    }catch(error){setValumotorError(error.message||"Error de conexión con Valumotor.");}
    finally{setValumotorLoading(false);}
  }
  function valumotorLabel(item){
    return item.version||item.nombre||item.name||item.label||item.descripcion||item.modelo||("Versión "+(item.id||""));
  }
  function valumotorSubline(item){
    return [item.marca,item.modelo,item.version,item.anio||item.año].filter(Boolean).join(" · ")||item.descripcion||item.slug||"Coincidencia del catálogo";
  }

  async function loadValumotorVersion(item){
    const id=item.id||item.version_id||item.versionId;
    if(!id){setValumotorError("La coincidencia no incluye un identificador de versión para consultar sus precios.");return;}
    setValumotorDetailLoading(true);setValumotorError("");setValumotorDetail(null);
    try{
      const response=await fetch("/api/valumotor?action=version&id="+encodeURIComponent(id),{credentials:"same-origin",cache:"no-store"});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||"No se pudo consultar la versión.");
      setValumotorDetail(body.data??body);
    }catch(error){setValumotorError(error.message||"No se pudo abrir la versión.");}
    finally{setValumotorDetailLoading(false);}
  }
  function valumotorPriceRows(detail){
    if(!detail)return [];
    const root=detail.version||detail.data||detail;
    const rows=root.precios||root.prices||root.valores||root.years||root.anios||root.años||root.usados||[];
    return Array.isArray(rows)?rows:[];
  }
  async function saveValumotorPrice(row){
    const root=valumotorDetail?.version||valumotorDetail?.data||valumotorDetail||{};
    const price=parseNumber(row.precio??row.price??row.valor??row.value??row.importe);
    const year=parseNumber(row.anio??row.año??row.year??row.modelo_anio);
    if(!price){notify("La respuesta no incluye un precio numérico para guardar.");return;}
    const name=[root.marca,root.modelo,root.nombre||root.version||root.descripcion].filter(Boolean).join(" ");
    const currency=String(row.moneda||row.currency||root.moneda||"ARS").toUpperCase();
    const updated=row.fecha_actualizacion||row.actualizado||row.updated_at||row.fecha||"No informada";
    const fields={"Referencia":"Valumotor | "+(name||valumotorQuery),"Fuente":"Otro","URL":"https://valumotor.com/","Precio publicado":price,"Año":year,"Fecha de consulta":new Date().toISOString().slice(0,10),"Observaciones":"Fuente: Valumotor API. Moneda: "+currency+". Actualización informada por la fuente: "+updated+". Valor orientativo; no constituye tasación."};
    await save("market",fields);
  }
  const vehicles=data.vehicles;
  const published=vehicles.filter(v=>["Publicado","En negociación","Reservado","Vendido"].includes(field(v,"Estado del proceso")));
  const stockVehicles=vehicles.filter(v=>!["Entregado / cerrado","No captado"].includes(field(v,"Estado del proceso")));
  const activeCases=vehicles.filter(v=>!["Entregado / cerrado","No captado"].includes(field(v,"Estado del proceso")));
  const pendingTasks=data.followup.filter(r=>!["Completada","Hecha","Cerrada","Cancelada"].includes(field(r,"Estado de tarea")));
  const currentNav=nav.find(n=>n.id===active);
  const photosFor=id=>data.inspections.filter(r=>{const linked=field(r,"Vehículo");return Array.isArray(linked)&&linked.some(x=>(typeof x==="string"?x:x.id)===id);}).flatMap(r=>(field(r,"Foto / evidencia")||[]).map(file=>({...file,inspectionId:r.id,inspectionDate:field(r,"Fecha")})));
  const photoFor=id=>photosFor(id)[0]?.url||null;
  const filteredCases=useMemo(()=>vehicles.filter(v=>{const hay=[...Object.values(v.fields||{})].map(x=>typeof x==="object"?JSON.stringify(x):String(x)).join(" ").toLowerCase();const q=query.toLowerCase();return (!q||hay.includes(q))&&(filter==="Todos"||field(v,"Estado del proceso")===filter);}),[vehicles,query,filter]);
  const filteredValues=useMemo(()=>data.market.filter(r=>{const q=query.toLowerCase();const hay=Object.values(r.fields||{}).map(x=>String(x??"")).join(" ").toLowerCase();return !q||hay.includes(q);}),[data.market,query]);
  const globalResults=useMemo(()=>{const q=globalSearch.trim().toLowerCase();if(q.length<2)return [];const groups=[{key:"vehicles",label:"Vehículo",page:"cases",rows:data.vehicles,title:r=>[field(r,"Marca"),field(r,"Modelo"),field(r,"Versión"),field(r,"Patente"),field(r,"Expediente")].filter(Boolean).join(" "),detail:r=>field(r,"Estado del proceso")||"Expediente"},{key:"clients",label:"Cliente",page:"operations",rows:data.clients,title:r=>[field(r,"Nombre"),field(r,"Apellido"),field(r,"Nombre completo"),field(r,"Teléfono")].filter(Boolean).join(" "),detail:r=>field(r,"Teléfono")||"Cliente"},{key:"leads",label:"Interesado",page:"operations",rows:data.leads,title:r=>[field(r,"Nombre"),field(r,"Nombre completo"),field(r,"Teléfono"),field(r,"Vehículo de interés")].filter(Boolean).join(" "),detail:r=>field(r,"Estado comercial")||"Interesado"},{key:"followup",label:"Seguimiento",page:"operations",rows:data.followup,title:r=>[field(r,"Actividad"),field(r,"Próxima acción"),field(r,"Cliente"),field(r,"Vehículo")].filter(Boolean).join(" "),detail:r=>field(r,"Estado de tarea")||"Seguimiento"},{key:"documents",label:"Documento",page:"operations",rows:data.documents,title:r=>[field(r,"Documento"),field(r,"Tipo"),field(r,"Vehículo"),field(r,"Cliente")].filter(Boolean).join(" "),detail:r=>field(r,"Estado")||"Documento"}];return groups.flatMap(g=>g.rows.map(r=>({id:r.id,group:g.key,label:g.label,page:g.page,title:g.title(r)||g.label,detail:g.detail(r),record:r}))).filter(r=>(r.title+" "+r.detail).toLowerCase().includes(q)).slice(0,8);},[globalSearch,data]);

  if(checking)return <div className="auth-screen"><div className="auth-card"><div className="brand-lockup"><span className="brand-mark">P</span><b>PITLANE</b></div><div className="loading-line"><span/> Preparando el espacio de trabajo</div></div></div>;
  if(!authenticated)return <div className="auth-screen"><form className="auth-card" onSubmit={signIn}><div className="brand-lockup"><span className="brand-mark">P</span><b>PITLANE</b></div><div className="eyebrow">OPERATIONS · PRIVATE ACCESS</div><h1>Acceso al workspace</h1><p>Una sesión para expedientes, stock, valores y operación.</p><Field label="Contraseña de acceso"><input type="password" autoComplete="current-password" autoFocus value={password} onChange={e=>setPassword(e.target.value)} placeholder="Ingresar contraseña" required/></Field>{authError&&<div className="inline-error">{authError}</div>}<button className="button primary full" disabled={busy}>{busy?"Ingresando…":"Entrar al workspace"}<ArrowRight size={16}/></button><div className="auth-foot"><LockKeyhole size={13}/> Acceso privado · sesión unificada</div></form></div>;

  const go=id=>{const nextPath=pathForRoute(id);if(window.location.pathname!==nextPath)window.history.pushState({section:id},"",nextPath);setActive(id);setMenuOpen(false);setQuery("");setFilter("Todos");setSelected(null);setModal(null);};
  const pageAction=(label,fn,icon=Plus)=>{const Icon=icon;return <button className="button primary" onClick={fn}><Icon size={16}/>{label}</button>;};
  const openVehicle=(r)=>{setStockPreview(false);setSelected(r);};
  const renderHome=()=> {
    const now=new Date();
    const todayKey=[now.getFullYear(),String(now.getMonth()+1).padStart(2,"0"),String(now.getDate()).padStart(2,"0")].join("-");
    const dateLabel=now.toLocaleDateString("es-AR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
    const taskDate=r=>String(field(r,"Fecha límite")||field(r,"Fecha y hora")||"").slice(0,10);
    const scheduled=pendingTasks.filter(r=>taskDate(r)).sort((a,b)=>taskDate(a).localeCompare(taskDate(b)));
    const todayTasks=scheduled.filter(r=>taskDate(r)===todayKey);
    const upcomingTasks=scheduled.filter(r=>taskDate(r)>todayKey).slice(0,6);
    const overdueTasks=scheduled.filter(r=>taskDate(r)<todayKey);
    const channelCounts=["WhatsApp","Instagram","Facebook","Marketplace","Otro"].map(channel=>({channel,count:data.leads.filter(r=>String(field(r,"Origen")||"").toLowerCase().includes(channel.toLowerCase())).length}));
    const totalLeads=data.leads.length;
    const createTask=()=>{setOperationTab("followup");setModal({type:"generic",table:"followup",fields:["Actividad","Fecha y hora","Tipo","Responsable"],title:"Agendar actividad"});};
    const taskRow=r=><div className="agenda-row" key={r.id}><span className="agenda-marker"/><div className="agenda-copy"><b>{field(r,"Actividad")||"Actividad"}</b><small>{[field(r,"Tipo"),field(r,"Responsable")].filter(Boolean).join(" · ")||"Actividad programada"}</small></div><span className="agenda-time">{field(r,"Fecha y hora")?new Date(field(r,"Fecha y hora")).toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit"}):fmtDate(taskDate(r))}</span></div>;
    return <section className="page home-workspace">
      <div className="home-heading"><div><span className="eyebrow">PITLANE / CENTRO DE MANDO</span><h1>Buen día.</h1><p className="home-date"><CalendarDays size={15}/>{dateLabel}</p></div><div className="home-heading-actions"><button className="button secondary" onClick={()=>go("operations")}><CalendarDays size={15}/> Agenda</button><button className="button primary" onClick={createTask}><Plus size={16}/> Agendar actividad</button></div></div>
      <div className="dollar-strip"><div><span className="eyebrow">COTIZACIÓN DEL DÓLAR · HOY</span><small>{dollarError||"Referencia informativa · DolarAPI"}</small></div>{dollarQuotes.length?dollarQuotes.map(q=><div className="dollar-quote" key={q.name}><span>{q.name}</span><b>{money(q.buy)}</b><small>Venta {money(q.sell)}</small></div>):<span className="dollar-loading">{dollarError?"Sin cotización disponible":"Consultando…"}</span>}</div>
      <div className="home-kpis">
        <button className="home-kpi" onClick={()=>go("stock")}><span>STOCK ACTIVO</span><strong>{stockVehicles.length}</strong><small>Vehículos en cartera</small><CarFront/></button>
        <button className="home-kpi" onClick={()=>go("cases")}><span>EXPEDIENTES ACTIVOS</span><strong>{activeCases.length}</strong><small>En proceso</small><ClipboardList/></button>
        <button className="home-kpi" onClick={()=>{go("operations");setOperationTab("leads");}}><span>INTERESADOS REGISTRADOS</span><strong>{totalLeads}</strong><small>Personas, no mensajes</small><Users/></button>
        <button className="home-kpi" onClick={()=>{go("operations");setOperationTab("followup");}}><span>ACTIVIDADES PENDIENTES</span><strong>{pendingTasks.length}</strong><small>{overdueTasks.length} vencidas</small><Clock3/></button>
      </div>
      <div className="home-main-grid">
        <section className="home-panel agenda-panel">
          <div className="home-panel-head"><div><span className="eyebrow">TU DÍA</span><h2>Agenda de hoy</h2><p>Compromisos y tareas programadas para esta fecha.</p></div><span className="agenda-date-chip">{now.toLocaleDateString("es-AR",{day:"2-digit",month:"short"})}</span></div>
          {overdueTasks.length>0&&<div className="agenda-alert"><CircleAlert size={15}/>{overdueTasks.length} actividades vencidas <button onClick={()=>{go("operations");setOperationTab("followup");}}>Revisar</button></div>}
          {todayTasks.length?todayTasks.map(taskRow):<div className="agenda-empty"><CalendarDays size={22}/><b>No tenés actividades agendadas para hoy.</b><span>Cuando programes una llamada, visita, sesión de fotos o tarea, va a aparecer acá.</span><button className="button secondary small" onClick={createTask}><Plus size={14}/> Agendar para hoy</button></div>}
          <div className="agenda-footer"><button className="text-button" onClick={()=>{go("operations");setOperationTab("followup");}}>Ver todas las actividades <ArrowRight size={14}/></button></div>
        </section>
        <section className="home-panel upcoming-panel">
          <div className="home-panel-head"><div><span className="eyebrow">CALENDARIO</span><h2>Próximas actividades</h2><p>Lo que ya coordinaste para los siguientes días.</p></div><button className="icon-action" onClick={()=>{go("operations");setOperationTab("followup");}} title="Abrir agenda"><ArrowUpRight size={16}/></button></div>
          {upcomingTasks.length?upcomingTasks.map(r=><div className="upcoming-row" key={r.id}><div className="upcoming-date"><b>{new Date(taskDate(r)+"T12:00:00").toLocaleDateString("es-AR",{day:"2-digit"})}</b><small>{new Date(taskDate(r)+"T12:00:00").toLocaleDateString("es-AR",{month:"short"})}</small></div><div className="agenda-copy"><b>{field(r,"Actividad")||"Actividad"}</b><small>{[field(r,"Tipo"),field(r,"Responsable")].filter(Boolean).join(" · ")||"Actividad programada"}</small></div><span className="agenda-time">{field(r,"Fecha y hora")?new Date(field(r,"Fecha y hora")).toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit"}):""}</span></div>):<div className="upcoming-empty">Todavía no hay actividades futuras con fecha asignada.</div>}
          <button className="button secondary small upcoming-add" onClick={createTask}><Plus size={14}/> Programar actividad</button>
        </section>
      </div>
      <div className="home-lower-grid">
        <section className="home-panel channels-panel"><div className="home-panel-head"><div><span className="eyebrow">ENTRADA COMERCIAL</span><h2>Interesados por origen</h2><p>Conteo de registros del módulo Interesados.</p></div><button className="text-button" onClick={()=>{go("operations");setOperationTab("leads");}}>Abrir <ArrowUpRight size={14}/></button></div>
          {channelCounts.map(({channel,count})=><div className="channel-row" key={channel}><span>{channel}</span><div className="channel-track"><i style={{width:(totalLeads?Math.max(2,count/totalLeads*100):0)+"%"}}/></div><b>{count}</b></div>)}
          <div className="channel-total"><span>Total de interesados registrados</span><b>{totalLeads}</b></div>
        </section>
        <section className="home-panel business-panel"><div className="home-panel-head"><div><span className="eyebrow">ESTADO DEL NEGOCIO</span><h2>Vista general</h2><p>Acceso directo a la información operativa.</p></div></div>
          <button className="business-link" onClick={()=>go("stock")}><CarFront/><span><b>Stock</b><small>{stockVehicles.length} vehículos activos</small></span><ArrowUpRight/></button>
          <button className="business-link" onClick={()=>go("cases")}><ClipboardList/><span><b>Expedientes</b><small>{activeCases.length} carpetas abiertas</small></span><ArrowUpRight/></button>
          <button className="business-link" onClick={()=>go("inbox")}><Inbox/><span><b>Inbox</b><small>Mensajes y consultas</small></span><ArrowUpRight/></button>
          <button className="business-link" onClick={()=>go("values")}><Gauge/><span><b>Valores</b><small>Referencias de mercado</small></span><ArrowUpRight/></button>
        </section>
      </div>
    </section>;
  };

  const renderStock=()=> <section className="page">
    <PageHeader eyebrow="INVENTARIO / UNIDADES" title="Vehículos" description="Ficha comercial, fotografías y estado de cada unidad en un único flujo." action={<div className="action-group"><button className="button secondary" onClick={()=>go("capture")}><Plus size={15}/> Captación</button><button className="button primary" onClick={()=>setVehicleStudio(true)}><CarFront size={15}/> Nueva ficha</button></div>}/>
    <div className="source-note"><Database size={14}/> Stock interno conectado a Notion. La presencia en esta pantalla no implica autorización de publicación; el catálogo público conserva su circuito independiente en Google Sheets.</div><div className="stock-toolbar"><div className="search-box"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar marca, modelo o versión…"/></div><span className="count-label">{stockVehicles.length} unidades activas · {published.filter(v=>field(v,"Estado del proceso")!=="Vendido").length} publicadas</span></div>
    {stockVehicles.filter(v=>{const q=query.toLowerCase();return !q||[field(v,"Marca"),field(v,"Modelo"),field(v,"Versión"),field(v,"Patente")].join(" ").toLowerCase().includes(q);}).length? <div className="stock-grid">{stockVehicles.filter(v=>{const q=query.toLowerCase();return !q||[field(v,"Marca"),field(v,"Modelo"),field(v,"Versión"),field(v,"Patente")].join(" ").toLowerCase().includes(q);}).map(v=>{const photo=photoFor(v.id);const economic=field(v,"Precio de publicación propuesto")||field(v,"Precio pretendido por propietario")||field(v,"Neto pretendido");return <button className="stock-card" key={v.id} onClick={()=>{setSelected(v);setStockPreview(true);}}><div className="stock-image">{photo?<img src={photo} alt={recTitle(v)}/>:<><VehicleArt compact/><span className="photo-missing"><ImagePlus size={13}/> Foto pendiente</span></>}</div><div className="stock-card-body"><div className="stock-card-top"><Pill tone={statusTone(field(v,"Estado del proceso"))}>{field(v,"Estado del proceso")||"Sin estado"}</Pill><span className="stock-code">{field(v,"Código PL definitivo")||field(v,"Expediente")}</span></div><h3>{[field(v,"Marca"),field(v,"Modelo")].filter(Boolean).join(" ")}</h3><p>{[field(v,"Versión"),field(v,"Año")].filter(Boolean).join(" · ")}</p><div className="stock-specs"><span><Gauge size={13}/>{field(v,"Kilometraje")?Number(field(v,"Kilometraje")).toLocaleString("es-AR")+" km":"Km a confirmar"}</span><b>{money(economic)}</b></div></div></button>;})}</div>:<EmptyState icon={CarFront} title="No hay unidades activas" description="Las captaciones nuevas aparecen acá al guardarse como expedientes. Las unidades entregadas o descartadas quedan fuera de Stock." action={<button className="button secondary" onClick={()=>go("cases")}>Revisar expedientes <ArrowRight size={14}/></button>}/>}
  </section>;

  const renderValues=()=> <section className="page">
    <PageHeader eyebrow="INTELIGENCIA DE MERCADO" title="Valores de referencia" description="Base general de precios por marca, modelo, versión y año. Cada registro conserva fuente y fecha de consulta." action={<div className="action-group"><button className="button secondary" onClick={()=>document.getElementById("values-csv")?.click()}><Upload size={15}/> Importar CSV</button>{pageAction("Agregar valor",()=>setModal({type:"value"}))}<input id="values-csv" type="file" accept=".csv,text/csv" hidden onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{const rows=parseCsv(await file.text());let done=0;for(const r of rows){const ref=r.referencia||[r.marca,r.modelo,r.version,r.ano||r.año].filter(Boolean).join(" ");const price=parseNumber(r.precio||r.valor||r.precio_referencia);if(!ref||!price)continue;const rawSource=(r.fuente||"InfoAuto").trim();const isInfo=/infoauto/i.test(rawSource);const isValu=/valumotor/i.test(rawSource);const source=(isInfo||isValu)?"Otro":rawSource;const prefix=isInfo?"InfoAuto | ":isValu?"Valumotor | ":"";await api("market","POST",{"Referencia":prefix+ref,"Fuente":source,"URL":r.url||(isValu?"https://valumotor.com/":INFOAUTO_URL),"Precio publicado":price,"Año":parseNumber(r.ano||r.año),"Kilometraje":parseNumber(r.kilometraje||r.km),"Fecha de consulta":r.fecha||new Date().toISOString().slice(0,10),"Comparabilidad / diferencias":r.diferencias||"","Observaciones":r.observaciones||"Fuente de referencia: "+rawSource});done++;}await refresh();notify(done+" referencias importadas");}catch(err){notify("No se pudo importar: "+err.message);}finally{e.target.value="";}}}/></div>}/>

    <details className="vm-search-panel">
      <summary className="vm-summary"><b>Valumotor · consulta de precios</b><span>Expandir consulta</span></summary>
      <div className="vm-panel-content">
      <div className="vm-panel-heading"><div><span className="eyebrow">CONSULTA AUTOMÁTICA</span><h2>Valumotor <span>API</span></h2><p>Buscá marca, modelo o versión y consultá la referencia de precios disponible.</p></div><a className="button secondary small" href="https://valumotor.com/" target="_blank" rel="noreferrer">Abrir Valumotor <ArrowUpRight size={14}/></a></div>
      <form className="vm-search-form" onSubmit={searchValumotor}><div className="search-box"><Search size={16}/><input value={valumotorQuery} onChange={e=>setValumotorQuery(e.target.value)} placeholder="Ej.: Ford Ranger XL 4x4" aria-label="Buscar en Valumotor"/></div><button className="button primary" disabled={valumotorLoading}>{valumotorLoading?"Consultando…":"Consultar precios"} <ArrowRight size={15}/></button></form>
      {valumotorError&&<div className="vm-message">{valumotorError}{valumotorError.toLowerCase().includes("api key")||valumotorError.toLowerCase().includes("configur")?<a href="https://valumotor.com/" target="_blank" rel="noreferrer">Crear API key gratuita <ArrowUpRight size={13}/></a>:null}</div>}
      {valumotorResults.length>0&&<div className="vm-results"><div className="vm-results-head"><b>{valumotorResults.length} coincidencias</b><span>Datos devueltos por Valumotor</span></div>{valumotorResults.slice(0,12).map((item,index)=><div className="vm-result" key={item.id||item.version_id||index}><div><b>{valumotorLabel(item)}</b><small>{valumotorSubline(item)}</small></div><button className="button secondary small" onClick={()=>loadValumotorVersion(item)}>{valumotorDetailLoading?"Consultando…":"Ver precios"} <ArrowUpRight size={13}/></button></div>)}</div>}
      {valumotorRaw&&!valumotorResults.length&&<details className="vm-raw"><summary>Ver respuesta técnica</summary><pre>{JSON.stringify(valumotorRaw,null,2)}</pre></details>}
      {valumotorDetail&&<div className="vm-detail-panel"><div className="vm-results-head"><b>Detalle de versión</b><span>Valumotor · datos originales</span></div>
        {valumotorPriceRows(valumotorDetail).length>0?<div className="table-scroll"><table><thead><tr><th>AÑO</th><th>PRECIO</th><th>MONEDA</th><th>ACTUALIZACIÓN</th><th></th></tr></thead><tbody>{valumotorPriceRows(valumotorDetail).map((row,index)=><tr key={row.anio||row.año||row.year||index}><td>{row.anio||row.año||row.year||"—"}</td><td className="money-cell">{money(row.precio??row.price??row.valor??row.value??row.importe)}</td><td>{row.moneda||row.currency||"—"}</td><td>{row.fecha_actualizacion||row.actualizado||row.updated_at||row.fecha||"—"}</td><td><button className="button primary small" onClick={()=>saveValumotorPrice(row)}>Guardar referencia</button></td></tr>)}</tbody></table></div>
        :<details className="vm-raw" open><summary>Respuesta de precios recibida</summary><pre>{JSON.stringify(valumotorDetail,null,2)}</pre></details>}
      </div>}

      <div className="vm-disclaimer">La referencia es un precio de lista orientativo, no una tasación del estado particular de la unidad. Se conserva la moneda y la fecha informada por la fuente.</div>
      </div>
    </details>
    <div className="infoauto-banner"><div className="infoauto-logo">INFO<span>AUTO</span></div><div><b>Consulta de referencia y trazabilidad</b><p>InfoAuto se registra manualmente desde una consulta habilitada. Valumotor permite búsqueda automática cuando la API key está configurada. No se generan precios estimados sin fuente.</p></div><a href={INFOAUTO_URL} target="_blank" rel="noreferrer">Abrir InfoAuto <ArrowUpRight size={14}/></a></div>
    <div className="values-metrics"><div><span>REFERENCIAS REGISTRADAS</span><strong>{data.market.length}</strong></div><div><span>FUENTES IDENTIFICADAS</span><strong>{data.market.filter(r=>/^(?:infoauto|valumotor)\s*[|·—-]/i.test(String(field(r,"Referencia")))).length}</strong></div><div><span>ÚLTIMA CONSULTA</span><strong>{data.market.length?fmtDate([...data.market].sort((a,b)=>String(field(b,"Fecha de consulta")).localeCompare(String(field(a,"Fecha de consulta"))))[0]&&field([...data.market].sort((a,b)=>String(field(b,"Fecha de consulta")).localeCompare(String(field(a,"Fecha de consulta"))))[0],"Fecha de consulta")):"—"}</strong></div></div>
    <div className="table-panel"><div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar marca, modelo, versión…"/></div><span className="count-label">{filteredValues.length} resultados</span></div>
    {filteredValues.length?<div className="table-scroll"><table><thead><tr><th>VEHÍCULO / VERSIÓN</th><th>AÑO</th><th>VALOR DE REFERENCIA</th><th>FUENTE</th><th>CONSULTA</th><th></th></tr></thead><tbody>{filteredValues.map(r=>{const ref=String(field(r,"Referencia"));const info=/^infoauto\s*[|·—-]/i.test(ref);const valu=/^valumotor\s*[|·—-]/i.test(ref);const sourceLabel=info?"INFOAUTO":valu?"VALUMOTOR":field(r,"Fuente")||"—";return <tr key={r.id}><td><b>{ref.replace(/^(?:InfoAuto|Valumotor)\s*[|·—-]\s*/i,"")}</b><small>{field(r,"Comparabilidad / diferencias")||field(r,"Observaciones")||"Sin observaciones"}</small></td><td>{field(r,"Año")||"—"}</td><td className="money-cell">{marketMoney(r)}</td><td><Pill tone={info?"blue":valu?"green":"muted"}>{sourceLabel}</Pill></td><td>{fmtDate(field(r,"Fecha de consulta"))}</td><td>{field(r,"URL")&&<a className="table-link" href={field(r,"URL")} target="_blank" rel="noreferrer"><ArrowUpRight size={14}/></a>}</td></tr>;})}</tbody></table></div>:<EmptyState icon={Gauge} title="La guía todavía no tiene valores cargados" description="Podés registrar consultas de InfoAuto una por una o importar una planilla CSV. Cada precio queda asociado a su versión y fecha de consulta." action={<button className="button primary" onClick={()=>setModal({type:"value"})}><Plus size={15}/> Cargar primera referencia</button>}/>}</div>
    <div className="values-footnote"><CircleAlert size={15}/><span>Los valores de InfoAuto se cargan manualmente desde una consulta habilitada. Las consultas de Valumotor requieren VALUMOTOR_API_KEY en el entorno Preview. Cada registro conserva la fuente y fecha; no es una tasación de la unidad.</span></div>
  </section>;

  const renderCases=()=> <section className="page">
    <PageHeader eyebrow="GESTIÓN DE VEHÍCULOS" title="Expedientes" description="Una carpeta por unidad, desde el primer contacto hasta la decisión comercial." action={pageAction("Nuevo expediente",()=>go("capture"))}/>
    <div className="table-panel"><div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar expediente, titular, patente o modelo…"/></div><select className="filter-select" value={filter} onChange={e=>setFilter(e.target.value)}><option>Todos</option>{statusOptions.map(s=><option key={s}>{s}</option>)}</select><span className="count-label">{filteredCases.length} carpetas</span></div>
    {filteredCases.length?<div className="table-scroll"><table><thead><tr><th>EXPEDIENTE</th><th>VEHÍCULO</th><th>TITULAR</th><th>ESTADO</th><th>NETO PRETENDIDO</th><th></th></tr></thead><tbody>{filteredCases.map(v=><tr key={v.id} onClick={()=>openVehicle(v)} className="click-row"><td><b>{field(v,"Expediente")||"Sin número"}</b><small>{field(v,"Código PL definitivo")||"Código comercial pendiente"}</small></td><td><b>{[field(v,"Marca"),field(v,"Modelo")].filter(Boolean).join(" ")||"Vehículo pendiente"}</b><small>{[field(v,"Versión"),field(v,"Año")].filter(Boolean).join(" · ")}</small></td><td>{field(v,"Propietario / contacto")||"Sin titular"}</td><td><Pill tone={statusTone(field(v,"Estado del proceso"))}>{field(v,"Estado del proceso")||"Sin estado"}</Pill></td><td className="money-cell">{money(field(v,"Neto pretendido"))}</td><td><button className="icon-action" onClick={e=>{e.stopPropagation();openVehicle(v);}}><ArrowUpRight size={15}/></button></td></tr>)}</tbody></table></div>:<EmptyState icon={ClipboardList} title="No hay expedientes para mostrar" description="Las nuevas carpetas se crean desde Captación y quedan guardadas en Notion." action={<button className="button primary" onClick={()=>go("capture")}><Plus size={15}/> Iniciar captación</button>}/>}</div>
  </section>;

  const renderOperations=()=> {
    const configs={
      followup:{title:"Seguimiento",desc:"Tareas, compromisos y próximos contactos.",table:"followup",rows:data.followup,cols:["Actividad","Próxima acción","Fecha límite","Canal","Estado de tarea"],fields:["Actividad","Fecha y hora","Tipo","Canal","Resultado / detalle","Próxima acción","Fecha límite","Estado de tarea","Responsable"],primary:"Actividad"},
      clients:{title:"Contactos",desc:"Directorio central de propietarios, compradores y personas vinculadas a Pitlane.",table:"clients",rows:data.clients,cols:["Cliente","Teléfono","Email","Localidad"],fields:["Cliente","DNI / CUIT","Teléfono","Email","Domicilio","Localidad","Condición frente al vehículo","Observaciones del cliente"],primary:"Cliente"},
      leads:{title:"Oportunidades",desc:"Seguimiento comercial de cada interesado.",table:"leads",rows:data.leads,cols:["Interesado","Teléfono","Origen","Estado comercial","Oferta"],fields:["Interesado","Teléfono","Email","Fecha de ingreso","Origen","Estado comercial","Oferta","Forma de pago","Observaciones","Próximo seguimiento","Vehículo"],primary:"Interesado"},
      documents:{title:"Documentos",desc:"Control de documentación recibida, pendiente y vencida.",table:"documents",rows:data.documents,cols:["Documento / consulta","Tipo","Estado","Fecha de recepción","Vencimiento"],fields:["Documento / consulta","Tipo","Estado","Fecha de solicitud","Fecha de recepción","Vencimiento","Observaciones"],primary:"Documento / consulta"},
      operations:{title:"Operaciones",desc:"Cierres, importes y documentación final.",table:"operations",rows:data.operations,cols:["Operación","Comprador","Fecha de operación","Precio final de venta","Estado del pago"],fields:["Operación","Comprador","Teléfono comprador","Fecha de operación","Precio final de venta","Importe al propietario","Honorarios Pitlane","Gastos asociados","Modalidad de pago","Estado del pago","Observaciones"],primary:"Operación"},
      quotes:{title:"Presupuestos",desc:"Propuestas comerciales emitidas, vigencia y estado de respuesta.",table:"quotes",rows:data.quotes,cols:["Presupuesto","Cliente","Fecha de emisión","Precio ofrecido","Estado"],fields:["Presupuesto","Cliente","Teléfono","Vehículo","Fecha de emisión","Vigencia hasta","Precio ofrecido","Neto propietario","Honorarios Pitlane","Modalidad de honorarios","Estado","Condiciones","Observaciones"],primary:"Presupuesto"},
      channels:{title:"Canales y conexiones",desc:"Prepará los datos de WhatsApp y del sitio público. La vinculación se realiza manualmente desde cada proveedor; esta pantalla no inicia conexiones ni envía mensajes.",table:"channels",rows:data.channels,cols:["Canal","Estado","Número de WhatsApp","URL de WhatsApp","URL del sitio público"],fields:["Canal","Estado","Número de WhatsApp","URL de WhatsApp","URL del sitio público","Usuario / perfil","Instrucciones / notas","Última revisión"],primary:"Canal"}
    };
    const c=configs[operationTab]||configs.followup;
    const rows=c.rows.filter(r=>!query||Object.values(r.fields||{}).join(" ").toLowerCase().includes(query.toLowerCase()));
    if(active==="agenda") {
      const agendaRows=[...data.followup].sort((a,b)=>String(field(a,"Fecha límite")||field(a,"Fecha próxima acción")||"9999").localeCompare(String(field(b,"Fecha límite")||field(b,"Fecha próxima acción")||"9999")));
      return <section className="page"><PageHeader eyebrow="ORGANIZACIÓN DIARIA" title="Agenda" description="Inspecciones, reuniones, llamadas y próximos seguimientos." action={pageAction("Nueva actividad",()=>setModal({type:"generic",table:"followup",fields:configs.followup.fields,title:"Nueva actividad"}))}/>
        <div className="table-panel"><div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar actividad, cliente o responsable…"/></div><span className="count-label">{agendaRows.filter(r=>!query||Object.values(r.fields||{}).join(" ").toLowerCase().includes(query.toLowerCase())).length} actividades</span></div>
          {agendaRows.filter(r=>!query||Object.values(r.fields||{}).join(" ").toLowerCase().includes(query.toLowerCase())).length?<div className="table-scroll"><table><thead><tr><th>ACTIVIDAD</th><th>TIPO</th><th>FECHA</th><th>PRÓXIMA ACCIÓN</th><th>RESPONSABLE</th><th>ESTADO</th></tr></thead><tbody>{agendaRows.filter(r=>!query||Object.values(r.fields||{}).join(" ").toLowerCase().includes(query.toLowerCase())).map(r=><tr key={r.id} onClick={()=>setModal({type:"generic",table:"followup",fields:configs.followup.fields,title:"Editar actividad",record:r})} style={{cursor:"pointer"}}><td>{field(r,"Actividad")||"—"}</td><td>{field(r,"Tipo")||"—"}</td><td>{fmtDate(field(r,"Fecha límite")||field(r,"Fecha y hora"))}</td><td>{field(r,"Próxima acción")||"—"}</td><td>{field(r,"Responsable")||"—"}</td><td><Pill tone={statusTone(field(r,"Estado de tarea"))}>{field(r,"Estado de tarea")||"Nuevo"}</Pill></td></tr>)}</tbody></table></div>:<EmptyState icon={CalendarDays} title="Agenda vacía" description="Las actividades y seguimientos aparecerán acá." action={<button className="button primary" onClick={()=>setModal({type:"generic",table:"followup",fields:configs.followup.fields,title:"Nueva actividad"})}>Crear actividad</button>}/>}
        </div></section>;
    }
    const stages=["Nuevo","Contactado","Visita","Negociación","Vendido","Perdido"];
    if(operationTab==="leads") return <section className="page">
      <PageHeader eyebrow="GESTIÓN COMERCIAL" title="Oportunidades" description="Tablero de seguimiento comercial." action={pageAction("Nueva oportunidad",()=>setModal({type:"generic",table:"leads",fields:configs.leads.fields,title:"Nueva oportunidad",vehicles:data.vehicles}))}/>
      <div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar interesado, teléfono o vehículo…"/></div><span className="count-label">{rows.length} oportunidades</span></div>
      <div className="opportunity-board" style={{display:"grid",gridTemplateColumns:"repeat(6,minmax(210px,1fr))",gap:12,overflowX:"auto",paddingBottom:12,alignItems:"start"}}>
        {stages.map(stage=>{const cards=rows.filter(r=>field(r,"Estado comercial")===stage);return <section key={stage} className="opportunity-column" style={{minWidth:210,background:"var(--panel, rgba(255,255,255,.035))",border:"1px solid var(--line, rgba(255,255,255,.09))",borderRadius:14,padding:12}}>
          <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,marginBottom:12}}><b>{stage}</b><span className="count-label">{cards.length}</span></header>
          <div style={{display:"grid",gap:9}}>{cards.map(r=><article key={r.id} className="opportunity-card" role="button" tabIndex={0} onClick={()=>setModal({type:"generic",table:"leads",fields:configs.leads.fields,title:"Editar oportunidad",record:r,vehicles:data.vehicles})} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setModal({type:"generic",table:"leads",fields:configs.leads.fields,title:"Editar oportunidad",record:r,vehicles:data.vehicles});}}} style={{border:"1px solid var(--line, rgba(255,255,255,.1))",borderRadius:11,padding:12,background:"var(--surface, rgba(0,0,0,.12))",cursor:"pointer"}}>
            <b>{field(r,"Interesado")||"Sin nombre"}</b>
            <p style={{margin:"6px 0",fontSize:13,opacity:.75}}>{[field(r,"Teléfono"),field(r,"Origen")].filter(Boolean).join(" · ")}</p>
            {field(r,"Oferta")!==""&&<div style={{fontSize:13,marginBottom:8}}>{money(field(r,"Oferta"))}</div>}
            {field(r,"Observaciones")&&<p style={{fontSize:12,opacity:.7,margin:"6px 0 10px"}}>{field(r,"Observaciones")}</p>}
            <label style={{display:"grid",gap:5,fontSize:11,opacity:.8}}>ETAPA<select value={stage} onClick={e=>e.stopPropagation()} onChange={e=>{e.stopPropagation();save("leads",{"Estado comercial":e.target.value},r.id);}} style={{width:"100%"}}>{stages.map(v=><option key={v}>{v}</option>)}</select></label>
          </article>)}</div>
          {!cards.length&&<p style={{fontSize:12,opacity:.55}}>Sin oportunidades</p>}
        </section>;})}
      </div>
    </section>;
    return <section className="page"><PageHeader eyebrow="GESTIÓN DIARIA" title={c.title} description={c.desc}/>
      <div className="tabs-row">{Object.entries(configs).map(([k,v])=><button key={k} className={operationTab===k?"active":""} onClick={()=>{setOperationTab(k);setQuery("");}}>{v.title}<span>{v.rows.length}</span></button>)}</div>
      <div className="table-panel"><div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={"Buscar en "+c.title.toLowerCase()+"…"}/></div><span className="count-label">{rows.length} registros</span><button className="button primary small" onClick={()=>setModal({type:"generic",table:c.table,fields:c.fields,title:"Nuevo registro · "+c.title,vehicles:data.vehicles})}><Plus size={14}/> Nuevo</button></div>
      {rows.length?<div className="table-scroll"><table><thead><tr>{c.cols.map(col=><th key={col}>{col.toUpperCase()}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>{c.cols.map(col=><td key={col}>{col==="Estado de tarea"||col==="Estado"||col==="Estado comercial"||col==="Estado del pago"?<Pill tone={statusTone(field(r,col))}>{field(r,col)||"—"}</Pill>:col.includes("Precio")||col==="Oferta"?money(field(r,col)):col.includes("Fecha")||col==="Vencimiento"?fmtDate(field(r,col)):field(r,col)||"—"}</td>)}</tr>)}</tbody></table></div>:<EmptyState icon={ClipboardList} title={"Sin registros de "+c.title.toLowerCase()} description="Los registros que agregues se guardan en la base operativa de Pitlane." action={<button className="button secondary" onClick={()=>setModal({type:"generic",table:c.table,fields:c.fields,title:"Nuevo registro · "+c.title})}><Plus size={15}/> Crear registro</button>}/>}</div>
    </section>;
  };

  const renderCapture=()=> <CaptureWizard records={data.vehicles.filter(v=>Boolean(field(v,"Estado de captación")))} onStatusChange={(record,status)=>save("vehicles",{"Estado de captación":status,"Estado del proceso":status==="Rechazado"?"No captado":"En evaluación"},record.id)} onSave={async fields=>{const ok=await save("vehicles",fields);if(ok){localStorage.removeItem("pitlane-capture-draft-v2");}}} saving={saving}/>;

  const renderInbox=()=> <section className="inbox-page"><div className="inbox-header"><div><span className="eyebrow">CANALES CONECTADOS</span><h1>Inbox</h1><p>WhatsApp · Instagram · Messenger · Web</p></div><a className="button secondary" href="/?section=inbox" target="_blank" rel="noreferrer">Abrir en otra ventana <ArrowUpRight size={14}/></a></div><iframe src="/inbox-embedded?embedded=1" title="Inbox multicanal" /></section>;

  return <div className="workspace" data-theme={theme}>
    {menuOpen&&<button className="mobile-scrim" onClick={()=>setMenuOpen(false)} aria-label="Cerrar menú"/>}
    <aside className={"sidebar"+(menuOpen?" open":"")}><div className="sidebar-brand"><span className="brand-mark">P</span><span className="brand-name">PITLANE</span><button className="sidebar-close" onClick={()=>setMenuOpen(false)}><X size={17}/></button></div><div className="workspace-badge"><span className="workspace-avatar">PL</span><span><b>Operations</b><small>Espacio privado</small></span><ChevronDown size={14}/></div>
      <div className="nav-section"><span>WORKSPACE</span>{nav.filter(n=>n.group==="workspace").map(({id,label,icon:Icon})=><button key={id} className={"nav-button nav-"+id+(active===id?" active":"")} onClick={()=>go(id)}><Icon size={17}/>{label}{id==="inbox"&&<i className="nav-dot"/>}</button>)}</div>
      <div className="nav-section"><span>VEHÍCULOS</span>{nav.filter(n=>n.group==="vehicles").map(({id,label,icon:Icon})=><button key={id} className={"nav-button nav-"+id+(active===id?" active":"")} onClick={()=>go(id)}><Icon size={17}/>{label}</button>)}</div>
      <div className="nav-section"><span>GESTIÓN</span>{nav.filter(n=>n.group==="management").map(({id,label,icon:Icon})=><button key={id} className={"nav-button nav-"+id+(active===id?" active":"")} onClick={()=>go(id)}><Icon size={17}/>{label}</button>)}</div>
      <div className="sidebar-bottom"><div className="system-state"><span className="state-light"/><span><b>Sesión activa</b><small>Datos protegidos</small></span></div><button className="nav-button logout" onClick={signOut}><LogOut size={16}/> Cerrar sesión</button><div className="profile-chip"><span className="profile-avatar">P</span><span><b>Administrador</b><small>Pitlane · Yerba Buena</small></span><MoreHorizontal size={16}/></div></div>
    </aside>
    <nav className="mobile-dock" aria-label="Navegación principal">{["home","inbox","jarvis","cases","capture"].map(id=>{const item=nav.find(n=>n.id===id);const Icon=item.icon;return <button key={id} type="button" className={active===id?"active":""} onClick={()=>go(id)} aria-label={item.label}><Icon size={19} aria-hidden="true"/><span>{item.label}</span></button>;})}</nav>
    <main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={()=>setMenuOpen(true)}><Menu size={19}/></button><span className="breadcrumb">PITLANE <i>/</i> {currentNav?.label.toUpperCase()}</span></div><div className="topbar-right"><div className="global-search"><Search size={15}/><input aria-label="Buscar en todo PITLANE" value={globalSearch} onChange={e=>setGlobalSearch(e.target.value)} placeholder="Buscar en todo PITLANE · ⌘K"/>{globalSearch&&<button className="global-search-clear" onClick={()=>setGlobalSearch("")} aria-label="Limpiar búsqueda"><X size={13}/></button>}{globalSearch.trim().length>=2&&<div className="global-search-results">{globalResults.length?globalResults.map(r=><button key={r.group+"-"+r.id} onClick={()=>{if(r.group!=="vehicles")setOperationTab(r.group==="clients"?"clients":r.group==="leads"?"leads":r.group==="documents"?"documents":"followup");go(r.page);if(r.group==="vehicles")setSelected(r.record);setGlobalSearch("");}}><span className="global-result-type">{r.label}</span><span className="global-result-main"><b>{r.title}</b><small>{r.detail}</small></span><ArrowUpRight size={14}/></button>):<div className="global-search-empty">No hay coincidencias.</div>}</div>}</div><span className="sync-indicator"><i/> {loading?"Actualizando":"Sistema operativo"}</span><button className="icon-action" onClick={refresh} title="Actualizar datos"><ArrowDownUp size={15}/></button><button className="icon-action theme-toggle" onClick={()=>setTheme(t=>t==="dark"?"light":"dark")} title={theme==="dark"?"Cambiar a tema claro":"Cambiar a tema oscuro"} aria-label={theme==="dark"?"Activar tema claro":"Activar tema oscuro"}>{theme==="dark"?<Sun size={16}/>:<Moon size={16}/>}</button><button className="top-private"><LockKeyhole size={13}/> Privado</button></div></header>
      {loadError&&<div className="data-warning"><CircleAlert size={15}/><span>Algunas fuentes no respondieron: {loadError}</span><button onClick={refresh}>Reintentar</button></div>}
      {active==="home"&&renderHome()}{active==="stock"&&renderStock()}{active==="values"&&renderValues()}{active==="cases"&&renderCases()}{["operations","contacts","opportunities","quotes","settings","agenda"].includes(active)&&renderOperations()}{active==="capture"&&renderCapture()}{active==="inbox"&&renderInbox()}{active==="jarvis"&&<Jarvis/>}
    </main>
    {selected&&stockPreview?<StockVehiclePreview vehicle={selected} photo={photoFor(selected.id)} onClose={()=>{setSelected(null);setStockPreview(false);}} onOpenFolder={()=>setStockPreview(false)}/>:null}
    {selected&&!stockPreview&&<VehicleDrawer vehicle={selected} photo={photoFor(selected.id)} photos={photosFor(selected.id)} inspections={data.inspections.filter(r=>(field(r,"Vehículo")||[]).some(x=>(typeof x==="string"?x:x.id)===selected.id))} documents={data.documents.filter(r=>(field(r,"Vehículo")||[]).some(x=>(typeof x==="string"?x:x.id)===selected.id))} followup={data.followup.filter(r=>(field(r,"Vehículo")||[]).some(x=>(typeof x==="string"?x:x.id)===selected.id))} market={data.market.filter(r=>(field(r,"Vehículo")||[]).some(x=>(typeof x==="string"?x:x.id)===selected.id))} onUpload={files=>uploadVehiclePhotos(selected,files)} onSaveVehicle={async fields=>{const ok=await save("vehicles",fields,selected.id);if(ok)setSelected(s=>s?({...s,fields:{...s.fields,...fields}}):s);return ok;}} onSaveDocument={async(fields,id)=>{const ok=await save("documents",fields,id);return ok;}} onUploadDocument={uploadVehicleDocument} onSaveInspection={async(fields,id)=>{const ok=await save("inspections",fields,id);return ok;}} uploading={photoUploading} onClose={()=>setSelected(null)} onEdit={()=>setModal({type:"vehicle",record:selected})} onRefresh={refresh}/>}
    {vehicleStudio&&<VehicleStudio onClose={()=>setVehicleStudio(false)} saving={saving} uploading={photoUploading} onSave={async(fields,files)=>{const record=await save("vehicles",fields);if(!record||!record.id)return false;if(files?.length)await uploadVehiclePhotos(record,files);else notify("Ficha creada y guardada en el expediente.");setVehicleStudio(false);return true;}} onUpload={uploadVehiclePhotos}/>}
    {modal&&<DataModal modal={modal} onClose={()=>setModal(null)} onSave={save} saving={saving}/>}
    {toast&&<div className="toast"><CheckCircle2 size={16}/>{toast}</div>}
  </div>;
}

function CaptureWizard({onSave,saving,records=[],onStatusChange}) {
  const [form,setForm]=useState({ "Estado de captación":"Ingresado", "Fecha de apertura":new Date().toISOString().slice(0,10) });
  const [search,setSearch]=useState("");
  const [error,setError]=useState("");
  const update=(key,value)=>setForm(current=>({...current,[key]:value}));
  const submit=e=>{
    e.preventDefault();setError("");
    if(!form.Marca||!form.Modelo){setError("Marca y modelo son obligatorios.");return;}
    const rejected=form["Estado de captación"]==="Rechazado";
    const fields={
      "Expediente":"CAP-"+Date.now().toString().slice(-8),
      "Estado del proceso":rejected?"No captado":"En evaluación",
      "Estado de captación":form["Estado de captación"],
      "Fecha de apertura":form["Fecha de apertura"]||new Date().toISOString().slice(0,10),
      "Link de referencia":form["Link de referencia"]||"",
      "Marca":form.Marca,"Modelo":form.Modelo,"Versión":form.Versión||"",
      "Año":parseNumber(form.Año),"Patente":form.Patente||"",
      "Kilometraje":parseNumber(form.Kilometraje),"Tipo":form.Tipo||"",
      "Número de chasis":form["Número de chasis"]||"","Número de motor":form["Número de motor"]||"",
      "Ubicación actual":form["Ubicación actual"]||"","Fecha de patentamiento":form["Fecha de patentamiento"]||"",
      "Motivo de venta":form["Motivo de venta"]||"","Tipo de operación":form["Tipo de operación"]||"",
      "Equipamiento":form.Equipamiento||"",
      "Combustible":form.Combustible||"","Transmisión":form.Transmisión||"",
      "Tracción":form.Tracción||"","Color":form.Color||"",
      "Nombre propietario":form["Nombre propietario"]||"",
      "Teléfono propietario":form["Teléfono propietario"]||"",
      "Email propietario":form["Email propietario"]||"",
      "DNI / CUIT propietario":form["DNI / CUIT propietario"]||"",
      "Relación con vehículo":form["Relación con vehículo"]||"",
      "Medio preferido contacto":form["Medio preferido contacto"]||"",
      "Origen del contacto":form["Origen del contacto"]||"",
      "Neto pretendido":parseNumber(form["Neto pretendido"]),
      "Observaciones captación":form["Observaciones captación"]||"",
      "Referencia interna":form["Referencia interna"]||""
    };
    Object.keys(fields).forEach(k=>fields[k]===undefined||fields[k]===""?delete fields[k]:null);
    onSave(fields);
  };
  const visibleRecords=records.filter(r=>!search||[recTitle(r),field(r,"Patente"),field(r,"Versión"),field(r,"Nombre propietario"),field(r,"Teléfono propietario")].join(" ").toLowerCase().includes(search.toLowerCase()));
  return <section className="page capture-page">
    <PageHeader eyebrow="PROSPECCIÓN DE VEHÍCULOS" title="Captación" description="Registro inicial de unidades. Cada registro puede quedar Ingresado o Rechazado."/>
    <div className="table-panel" style={{marginBottom:18}}><div className="table-toolbar"><div className="search-box"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por vehículo, dominio o propietario…"/></div><span className="count-label">{visibleRecords.length} captaciones</span></div>
      {visibleRecords.length?<div className="table-scroll"><table><thead><tr><th>VEHÍCULO</th><th>DOMINIO</th><th>PROPIETARIO</th><th>CONTACTO</th><th>ESTADO</th></tr></thead><tbody>{visibleRecords.map(r=><tr key={r.id}><td>{[field(r,"Marca"),field(r,"Modelo"),field(r,"Versión"),field(r,"Año")].filter(Boolean).join(" ")}</td><td>{field(r,"Patente")||"—"}</td><td>{field(r,"Nombre propietario")||"—"}</td><td>{field(r,"Teléfono propietario")||"—"}</td><td><select value={field(r,"Estado de captación")||"Ingresado"} onChange={e=>onStatusChange(r,e.target.value)}><option>Ingresado</option><option>Rechazado</option></select></td></tr>)}</tbody></table></div>:<div className="empty-state"><p>No hay captaciones registradas.</p></div>}
    </div>
    <form className="capture-card" onSubmit={submit}>
      <div className="capture-card-head"><span className="eyebrow">01 / REFERENCIA</span><h2>Origen de la unidad</h2><p>Guardá el enlace de la publicación y los datos identificatorios disponibles.</p></div>
      <div className="form-grid">
        <Input label="Fecha de ingreso" value={form["Fecha de apertura"]} onChange={v=>update("Fecha de apertura",v)} type="date"/>
        <Input label="Link de referencia" value={form["Link de referencia"]} onChange={v=>update("Link de referencia",v)} type="url" wide placeholder="https://…"/>
        <Input label="Marca" value={form.Marca} onChange={v=>update("Marca",v)} required/>
        <Input label="Modelo" value={form.Modelo} onChange={v=>update("Modelo",v)} required/>
        <Input label="Versión" value={form.Versión} onChange={v=>update("Versión",v)}/>
        <Input label="Año" value={form.Año} onChange={v=>update("Año",v)} type="number"/>
        <Input label="Dominio" value={form.Patente} onChange={v=>update("Patente",v)}/>
        <Input label="Kilometraje" value={form.Kilometraje} onChange={v=>update("Kilometraje",v)} type="number"/>
        <Select label="Tipo" value={form.Tipo} onChange={v=>update("Tipo",v)} options={["Hatchback","Sedán","SUV","Pickup","Utilitario","Van","Otro"]}/>
        <Select label="Combustible" value={form.Combustible} onChange={v=>update("Combustible",v)} options={["Nafta","Diésel","Híbrido","Eléctrico","GNC","Otro","Pendiente"]}/>
        <Select label="Transmisión" value={form.Transmisión} onChange={v=>update("Transmisión",v)} options={["Manual","Automática","Otra","Pendiente"]}/>
        <Input label="Tracción" value={form.Tracción} onChange={v=>update("Tracción",v)}/>
        <Input label="Color" value={form.Color} onChange={v=>update("Color",v)}/>
        <Input label="Número de chasis" value={form["Número de chasis"]} onChange={v=>update("Número de chasis",v)}/>
        <Input label="Número de motor" value={form["Número de motor"]} onChange={v=>update("Número de motor",v)}/>
        <Input label="Fecha de patentamiento" value={form["Fecha de patentamiento"]} onChange={v=>update("Fecha de patentamiento",v)} type="date"/>
        <Input label="Ubicación actual" value={form["Ubicación actual"]} onChange={v=>update("Ubicación actual",v)}/>
        <Input label="Equipamiento" value={form.Equipamiento} onChange={v=>update("Equipamiento",v)} wide/>
      </div>
      <div className="capture-card-head"><span className="eyebrow">02 / CONTACTO</span><h2>Propietario y origen</h2></div>
      <div className="form-grid">
        <Input label="Nombre propietario" value={form["Nombre propietario"]} onChange={v=>update("Nombre propietario",v)}/>
        <Input label="Teléfono propietario" value={form["Teléfono propietario"]} onChange={v=>update("Teléfono propietario",v)} type="tel"/>
        <Input label="Email propietario" value={form["Email propietario"]} onChange={v=>update("Email propietario",v)} type="email"/>
        <Input label="DNI / CUIT propietario" value={form["DNI / CUIT propietario"]} onChange={v=>update("DNI / CUIT propietario",v)}/>
        <Input label="Relación con vehículo" value={form["Relación con vehículo"]} onChange={v=>update("Relación con vehículo",v)}/>
        <Select label="Medio preferido contacto" value={form["Medio preferido contacto"]} onChange={v=>update("Medio preferido contacto",v)} options={["WhatsApp","Llamada","Email","Otro"]}/>
        <Input label="Origen del contacto" value={form["Origen del contacto"]} onChange={v=>update("Origen del contacto",v)}/>
        <Input label="Neto pretendido" value={form["Neto pretendido"]} onChange={v=>update("Neto pretendido",v)} type="number"/>
        <Input label="Motivo de venta" value={form["Motivo de venta"]} onChange={v=>update("Motivo de venta",v)}/>
        <Select label="Tipo de operación" value={form["Tipo de operación"]} onChange={v=>update("Tipo de operación",v)} options={["Consignación","Intermediación","Permuta","Otro"]}/>
        <Input label="Referencia interna" value={form["Referencia interna"]} onChange={v=>update("Referencia interna",v)}/>
        <Input label="Observaciones captación" value={form["Observaciones captación"]} onChange={v=>update("Observaciones captación",v)} wide/>
        <Select label="Estado de captación" value={form["Estado de captación"]} onChange={v=>update("Estado de captación",v)} options={["Ingresado","Rechazado"]}/>
      </div>
      {error&&<div className="inline-error">{error}</div>}
      <div className="capture-actions"><span className="autosave">El registro se guarda en el expediente operativo.</span><button className="button primary" disabled={saving}>{saving?"Guardando…":"Guardar captación"} <Check size={15}/></button></div>
    </form>
  </section>;
}

function StockVehiclePreview({vehicle,photo,onClose,onOpenFolder}) {
  const f=vehicle.fields||{};
  const specs=[["Año",f["Año"]],["Versión",f["Versión"]],["Dominio",f["Patente"]],["Kilometraje",f["Kilometraje"]?Number(f["Kilometraje"]).toLocaleString("es-AR")+" km":""],["Combustible",f["Combustible"]],["Transmisión",f["Transmisión"]],["Tracción",f["Tracción"]],["Color",f["Color"]]];
  return <div className="drawer-scrim" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><article className="vehicle-drawer stock-preview"><header className="dossier-topbar"><div className="dossier-brand"><span className="brand-mark">P</span><span>PITLANE <small>· STOCK</small></span></div><button className="icon-action" onClick={onClose}><X size={18}/></button></header><div className="stock-preview-hero">{photo?<img src={photo} alt={[f.Marca,f.Modelo].filter(Boolean).join(" ")}/>:<VehicleArt/>}</div><div className="stock-preview-content"><span className="eyebrow">FICHA DE UNIDAD</span><h1>{[f.Marca,f.Modelo].filter(Boolean).join(" ")||"Vehículo"}</h1><p>{[f.Versión,f["Año"],f.Patente].filter(Boolean).join(" · ")}</p><div className="stock-preview-specs">{specs.filter(([,v])=>v!==""&&v!=null).map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}</div><div className="stock-preview-footer"><Pill tone={statusTone(f["Estado del proceso"])}>{f["Estado del proceso"]||"Sin estado"}</Pill><button className="button primary" onClick={onOpenFolder}>Abrir expediente completo <ArrowUpRight size={15}/></button></div></div></article></div>;
}

function VehicleDrawer({vehicle,photo,photos=[],inspections=[],documents=[],followup=[],market=[],onClose,onEdit,onUpload,onRefresh,uploading,onSaveVehicle,onSaveDocument,onUploadDocument,onSaveInspection}) {
  const f=vehicle.fields||{};
  const [values,setValues]=useState(()=>({...f}));
  useEffect(()=>{setValues(current=>({...current,"Autorización de publicación":Boolean(f["Autorización de publicación"])}));},[f["Autorización de publicación"]]);
  const [savingFields,setSavingFields]=useState(false);
  const [savingItem,setSavingItem]=useState("");
  const [notes,setNotes]=useState({});
  const specs=[["Año",f.Año],["Versión",f.Versión],["Dominio",f.Patente],["Kilometraje",f.Kilometraje?Number(f.Kilometraje).toLocaleString("es-AR")+" km":""],["Combustible",f.Combustible],["Transmisión",f.Transmisión],["Tracción",f.Tracción],["Color",f.Color]];
  const picker=<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif" multiple disabled={uploading} onChange={e=>{onUpload(e.target.files);e.target.value="";}} hidden/>;
  const documentsRequired=[
    ["DNI del titular","Identidad del titular y coincidencia con la documentación."],
    ["Título / CAT","Título digital o constancia de asignación de título."],
    ["Cédula","Cédula vigente disponible; indicar si corresponde cédula adicional."],
    ["Informe de dominio","Verificar titularidad, prendas, embargos y restricciones registrales."],
    ["Informe de infracciones","Consulta de infracciones nacionales y jurisdicciones aplicables."],
    ["Libre deuda / multas","Constancias o detalle de deuda de multas."],
    ["Patentes","Libre deuda y estado de cuenta de patente."],
    ["Verificación física","Formulario/constancia de verificación policial cuando corresponda."],
    ["VTV / RTO","Constancia vigente o motivo de no aplicabilidad."],
    ["DOC-01","Contrato de intermediación / consignación firmado."],
    ["DOC-02","Autorización expresa para publicar y comercializar."],
    ["DOC-03","Acta de recepción e inspección, si corresponde."],
    ["08 / transferencia","Documentación y condiciones de transferencia, según operación."],
    ["Llaves y accesorios","Registro de llaves, manuales y accesorios entregados."],
  ];
  const inspectionItems=[
    ["Exterior y carrocería","Paneles, pintura, golpes, cristales, ópticas y cierres."],
    ["Interior","Tapizados, tablero, comandos, climatización y desgaste."],
    ["Motor y fluidos","Arranque, pérdidas visibles, niveles y ruidos declarados/observados."],
    ["Transmisión y tracción","Embrague/caja, diferencial y funcionamiento de la tracción."],
    ["Neumáticos y frenos","Estado, desgaste, medidas, frenos y tren rodante."],
    ["Electricidad y equipamiento","Luces, instrumental, accesorios y sistemas eléctricos."],
    ["Prueba de funcionamiento","Prueba realizada, condiciones y observaciones."],
  ];
  const debtsRequired=[
    ["Infracciones nacionales","Multas registradas en consulta nacional."],
    ["Infracciones provinciales","Multas de la provincia de radicación y circulación."],
    ["Infracciones municipales","Multas de municipios donde corresponda consultar."],
    ["Patentes provinciales","Deuda, cuotas, intereses y períodos impagos."],
    ["Deudas municipales","Tributos o tasas locales asociados al vehículo, si aplican."],
    ["Prenda / acreedor","Existencia de prenda, saldo y cancelación registral."],
    ["Embargos / medidas","Embargos, inhibiciones u otras restricciones detectadas."],
    ["Otras deudas","Cualquier obligación o reclamo informado por el titular."],
  ];
  const linkedId=r=>{const v=field(r,"Vehículo");return Array.isArray(v)?v.some(x=>(typeof x==="string"?x:x.id)===vehicle.id):false;};
  const docRecord=(label,kind)=>documents.find(r=>field(r,"Documento / consulta")===label&&(!kind||field(r,"Tipo")===kind)&&((field(r,"Vehículo")||[]).includes(vehicle.id)));
  const inspectionRecord=(label)=>inspections.find(r=>field(r,"Elemento revisado")===label);
  const persistInspection=async(label,status,detail="")=>{
    const existing=inspectionRecord(label),key="INSPECCIÓN::"+label;setSavingItem(key);
    const area=({"Exterior y carrocería":"Exterior","Interior":"Interior","Motor y fluidos":"Motor","Transmisión y tracción":"Transmisión","Neumáticos y frenos":"Neumáticos y frenos","Electricidad y equipamiento":"Electricidad y equipamiento","Prueba de funcionamiento":"Observación general"})[label]||"Observación general";
    const fields={"Registro de inspección":label+" · "+recTitle(vehicle),"Fecha":new Date().toISOString().slice(0,10),"Área":area,"Elemento revisado":label,"Estado":status,"Origen del dato":"Observado por Pitlane","Detalle / observación":detail||field(existing,"Detalle / observación")||"","Responsable":"Pitlane","Vehículo":[vehicle.id]};
    try{await onSaveInspection(fields,existing?.id||null);}finally{setSavingItem("");}
  };
  const docStatus=r=>field(r,"Estado")||"Pendiente";
  const persistItem=async(label,kind,status,observation="")=>{
    const key=kind+"::"+label;setSavingItem(key);
    const existing=docRecord(label,kind);
    const fields={"Documento / consulta":label,"Tipo":kind,"Estado":status,"Observaciones":observation||field(existing,"Observaciones")||"","Vehículo":[vehicle.id]};
    try{await onSaveDocument(fields,existing?.id||null);}finally{setSavingItem("");}
  };
  const updateValue=(key,value)=>setValues(s=>({...s,[key]:value}));
  const saveFields=async()=>{
    const keys=["Propietario / contacto","DNI / CUIT","Teléfono","Email","¿Es titular registral?","Marca","Modelo","Versión","Año","Fecha de patentamiento","Patente","Número de chasis","Número de motor","Kilometraje","Combustible","Transmisión","Tracción","Color","Equipamiento","Origen del contacto","Motivo de venta","Neto pretendido","Precio estimado de mercado","Modalidad de honorarios","Honorarios Pitlane (%)","Precio de publicación propuesto","Fecha de publicación","Canales de publicación","Enlaces a publicaciones","Autorización de publicación","Condiciones / margen autorizado","Resumen de evaluación","Pendientes principales","Notas internas"];
    const numeric=["Año","Kilometraje","Neto pretendido","Precio estimado de mercado","Honorarios Pitlane (%)","Precio de publicación propuesto"];
    const fields={};
    keys.forEach(k=>{const v=values[k];if(v!==undefined&&v!==""&&v!==f[k])fields[k]=numeric.includes(k)?Number(String(v).replace(/[^\d.-]/g,"")):v;});
    if(!Object.keys(fields).length)return;
    setSavingFields(true);
    try{await onSaveVehicle(fields); }finally{setSavingFields(false);}
  };
  const checklist=(title,items,kind,sub)=>{
    const done=items.filter(([label])=>["Recibido","Verificado","No corresponde"].includes(docStatus(docRecord(label,kind)))).length;
    return <section className="dossier-section dossier-check-section">
      <div className="dossier-section-head"><div><span className="eyebrow">{sub}</span><h2>{title}</h2><p>{done} de {items.length} resueltos · Los cambios se guardan en Notion.</p></div><span className="dossier-count">{done}/{items.length}</span></div>
      <div className="dossier-checklist">{items.map(([label,description])=>{
        const record=docRecord(label,kind),status=docStatus(record),key=kind+"::"+label;
        return <div className="dossier-check-row" key={label}>
          <div className="dossier-check-copy"><b>{label}</b><small>{description}</small>{record&&field(record,"Observaciones")&&<p>{field(record,"Observaciones")}</p>}</div>
          <select aria-label={"Estado de "+label} value={status} disabled={savingItem===key} onChange={e=>persistItem(label,kind,e.target.value)}>
            {["Pendiente","Solicitado","Recibido","Verificado","Observado","No corresponde"].map(v=><option key={v}>{v}</option>)}
          </select>
        </div>;
      })}</div>
    </section>;
  };
  const fieldInput=(label,type="text",wide=false,options=null)=> <label className={"form-field dossier-inline-field"+(wide?" wide":"")}><span>{label}</span>{options?<select value={values[label]??""} onChange={e=>updateValue(label,e.target.value)}><option value="">Seleccionar…</option>{options.map(v=><option key={v}>{v}</option>)}</select>:<input type={type} value={values[label]??""} onChange={e=>updateValue(label,e.target.value)} />}</label>;
  return <div className="drawer-scrim dossier-scrim" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><article className="vehicle-drawer dossier-page">
    <header className="dossier-topbar"><div className="dossier-brand"><span className="brand-mark">P</span><span>PITLANE <small>· EXPEDIENTE PRIVADO</small></span></div><div className="dossier-top-actions"><Pill tone={statusTone(f["Estado del proceso"])}>{f["Estado del proceso"]||"Sin estado"}</Pill><button className="button secondary small" onClick={onEdit}><Settings2 size={14}/> Edición avanzada</button><button className="icon-action" onClick={onClose} aria-label="Cerrar expediente"><X size={18}/></button></div></header>
    <section className="dossier-hero"><div className="dossier-hero-copy"><span className="eyebrow">CARPETA DE VEHÍCULO · {f.Expediente||"SIN NÚMERO"}</span><h1>{[f.Marca,f.Modelo].filter(Boolean).join(" ")||"Vehículo sin identificar"}</h1><p>{[f.Versión,f.Año,f.Patente].filter(Boolean).join(" · ")}</p><div className="dossier-hero-meta"><span><Gauge size={15}/>{f.Kilometraje?Number(f.Kilometraje).toLocaleString("es-AR")+" km":"Kilometraje pendiente"}</span><span>{money(f["Neto pretendido"])} neto pretendido</span></div></div><div className="dossier-hero-visual">{photo?<img src={photo} alt={recTitle(vehicle)}/>:<VehicleArt/>}</div></section>
    <div className="dossier-content">
      <section className="dossier-section dossier-photos-section"><div className="dossier-section-head"><div><span className="eyebrow">01 / MATERIAL AUDIOVISUAL</span><h2>Fotografías del vehículo</h2><p>{photos.length?photos.length+" archivos guardados en Notion":"Todavía no hay fotografías en este expediente."}</p></div><label className={"button primary dossier-upload"+(uploading?" disabled":"")}><Upload size={15}/>{uploading?"Subiendo…":"Agregar fotografías"}{picker}</label></div>
      {photos.length?<div className="dossier-photo-grid">{photos.map((p,i)=><a key={p.id||p.url||i} href={p.url} target="_blank" rel="noreferrer" className="dossier-photo"><img src={p.thumbnails?.large?.url||p.url} alt={p.filename||"Fotografía del vehículo"}/><span>{p.filename||"Foto "+(i+1)}</span></a>)}</div>:<label className="dossier-dropzone">{picker}<span className="dossier-drop-icon"><ImagePlus size={25}/></span><b>Subí las fotos de esta unidad</b><span>Seleccioná varias imágenes desde tu iPhone o iPad. Se guardan directamente en Notion.</span><small>JPG · PNG · WEBP · HEIC · hasta 3 MB por foto</small><span className="button secondary small">Elegir fotografías</span></label>}
      {photos.length>0&&<label className="dossier-add-more">{picker}<Plus size={15}/> Agregar más fotos</label>}{uploading&&<div className="dossier-upload-progress"><span/> Preparando y guardando las imágenes en Notion…</div>}</section>

      <section className="dossier-section dossier-edit-section"><div className="dossier-section-head"><div><span className="eyebrow">02 / FICHA EDITABLE</span><h2>Completá el expediente desde acá</h2><p>Los campos se editan en esta misma pantalla. Guardá los cambios antes de cerrar.</p></div><button className="button primary" disabled={savingFields} onClick={saveFields}><Check size={15}/>{savingFields?"Guardando…":"Guardar ficha"}</button></div>
        <div className="dossier-form-group"><h3>Vehículo e identificación</h3><div className="form-grid dossier-form-grid">{fieldInput("Marca")}{fieldInput("Modelo")}{fieldInput("Versión")}{fieldInput("Año","number")}{fieldInput("Fecha de patentamiento","date")}{fieldInput("Patente")}{fieldInput("Kilometraje","number")}{fieldInput("Número de chasis")}{fieldInput("Número de motor")}{fieldInput("Combustible","text",false,["Nafta","Diésel","Híbrido","Eléctrico","GNC","Otro","Pendiente"])}{fieldInput("Transmisión","text",false,["Manual","Automática","Otra","Pendiente"])}{fieldInput("Tracción")}{fieldInput("Color")}{fieldInput("Equipamiento","text",true)}</div></div>
        <div className="dossier-form-group"><h3>Propietario y contacto</h3><div className="form-grid dossier-form-grid">{fieldInput("Propietario / contacto")}{fieldInput("DNI / CUIT")}{fieldInput("Teléfono","tel")}{fieldInput("Email","email")}{fieldInput("¿Es titular registral?","text",false,["Sí","No","Pendiente"])}</div></div>
        <div className="dossier-form-group"><h3>Captación y evaluación</h3><div className="form-grid dossier-form-grid">{fieldInput("Origen del contacto")}{fieldInput("Motivo de venta")}{fieldInput("Neto pretendido","number")}{fieldInput("Precio estimado de mercado","number")}{fieldInput("Precio de publicación propuesto","number")}{fieldInput("Modalidad de honorarios","text",false,["Porcentaje sobre venta","Diferencia sobre neto","A definir"])}{fieldInput("Honorarios Pitlane (%)","number")}{fieldInput("Fecha de publicación","date")}{fieldInput("Canales de publicación","text",true)}{fieldInput("Enlaces a publicaciones","text",true)}<label className="dossier-auth-toggle"><input type="checkbox" checked={Boolean(values["Autorización de publicación"])} onChange={e=>updateValue("Autorización de publicación",e.target.checked)}/><span>DOC-02 firmado: autorización expresa de publicación registrada.</span></label>{fieldInput("Condiciones / margen autorizado","text",true)}{fieldInput("Resumen de evaluación","text",true)}{fieldInput("Pendientes principales","text",true)}{fieldInput("Notas internas","text",true)}</div></div>
      </section>

      <div className="dossier-columns">
        <section className="dossier-section dossier-check-section"><div className="dossier-section-head"><div><span className="eyebrow">03 / INSPECCIÓN</span><h2>Control físico y funcional</h2><p>Registrá el resultado y una observación por área. El sistema no marca controles como realizados por defecto.</p></div><span className="dossier-count">{inspectionItems.filter(([label])=>["Correcto","Observado","Requiere revisión","No corresponde"].includes(field(inspectionRecord(label),"Estado"))).length}/{inspectionItems.length}</span></div><div className="dossier-checklist">{inspectionItems.map(([label,description])=>{const record=inspectionRecord(label),status=field(record,"Estado")||"No revisado",key="INSPECCIÓN::"+label;return <div className="dossier-check-row debt-row" key={label}><div className="dossier-check-copy"><b>{label}</b><small>{description}</small><input className="dossier-note-input" placeholder="Observación del control" value={notes["INSPECCIÓN::"+label]??field(record,"Detalle / observación")??""} onChange={e=>setNotes(s=>({...s,["INSPECCIÓN::"+label]:e.target.value}))} onBlur={()=>{if(record||notes["INSPECCIÓN::"+label])persistInspection(label,status,notes["INSPECCIÓN::"+label]);}}/></div><select aria-label={"Resultado de "+label} value={status} disabled={savingItem===key} onChange={e=>persistInspection(label,e.target.value,notes["INSPECCIÓN::"+label]??field(record,"Detalle / observación")??"")}>{["No revisado","Pendiente","Correcto","Observado","Requiere revisión","No corresponde"].map(v=><option key={v}>{v}</option>)}</select></div>;})}</div><p className="dossier-empty">Una observación visual no reemplaza un diagnóstico mecánico ni una verificación profesional.</p></section>
        <section className="dossier-section"><div className="dossier-section-head"><div><span className="eyebrow">04 / ECONOMÍA</span><h2>Condiciones comerciales</h2></div></div>{[["Neto pretendido",f["Neto pretendido"]],["Precio estimado de mercado",f["Precio estimado de mercado"]],["Precio de publicación propuesto",f["Precio de publicación propuesto"]]].map(([k,v])=><div className="dossier-money-row" key={k}><span>{k}</span><b>{money(v)}</b></div>)}<div className="dossier-longtext"><span>MODALIDAD DE HONORARIOS</span><p>{f["Modalidad de honorarios"]||"A definir después de la evaluación"}</p></div></section>
      </div>

      
      
      <div className="dossier-columns dossier-check-columns">
        
        <section className="dossier-section dossier-check-section"><div className="dossier-section-head"><div><span className="eyebrow">05 / DOCUMENTACIÓN</span><h2>Documentación de la unidad</h2><p>El estado es automático: cambia cuando adjuntás el archivo correspondiente. No hace falta marcarlo manualmente.</p></div><span className="dossier-count">{documentsRequired.filter(([label])=>{const kind=({"DNI del titular":"DNI / identificación","Título / CAT":"Título / CAT","Cédula":"Cédula","Informe de dominio":"Informe de dominio","Informe de infracciones":"Libre deuda / multas","Libre deuda / multas":"Libre deuda / multas","Patentes":"Patentes","Verificación física":"Verificación física","DOC-01":"DOC-01","DOC-02":"DOC-02","DOC-03":"DOC-03","08 / transferencia":"08 / transferencia","VTV / RTO":"Otro","Llaves y accesorios":"Otro"})[label];const r=docRecord(label,kind);return (field(r,"Archivo")||[]).length>0;}).length}/{documentsRequired.length}</span></div><div className="dossier-checklist">{documentsRequired.map(([label,description])=>{const kind=({"DNI del titular":"DNI / identificación","Título / CAT":"Título / CAT","Cédula":"Cédula","Informe de dominio":"Informe de dominio","Informe de infracciones":"Libre deuda / multas","Libre deuda / multas":"Libre deuda / multas","Patentes":"Patentes","Verificación física":"Verificación física","DOC-01":"DOC-01","DOC-02":"DOC-02","DOC-03":"DOC-03","08 / transferencia":"08 / transferencia","VTV / RTO":"Otro","Llaves y accesorios":"Otro"})[label];const record=docRecord(label,kind),attachments=field(record,"Archivo")||[],received=attachments.length>0;const inputId="doc-"+vehicle.id+"-"+label.replace(/[^a-z0-9]/gi,"-");return <div className="dossier-check-row dossier-document-row" key={label}><div className="dossier-check-copy"><b>{label}</b><small>{description}</small>{received&&attachments.map((a,n)=><a className="dossier-document-file" href={a.url} target="_blank" rel="noreferrer" key={a.id||n}><FileText size={13}/>{a.filename||"Abrir documento"}</a>)}{record&&field(record,"Observaciones")&&<p>{field(record,"Observaciones")}</p>}</div><div className="dossier-document-action"><span className={"dossier-auto-status "+(received?"is-received":"is-pending")}><i/>{received?"Adjuntado":"Pendiente"}</span><label className="button secondary small dossier-document-upload" htmlFor={inputId}>{received?"Reemplazar / sumar":"Añadir archivo"}<input id={inputId} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif" disabled={uploading} onChange={e=>{const file=e.target.files?.[0];if(file)onUploadDocument(vehicle,label,kind,file);e.target.value="";}} hidden/></label></div></div>;})}</div></section><section className="dossier-section dossier-check-section"><div className="dossier-section-head"><div><span className="eyebrow">06 / DEUDAS Y RESTRICCIONES</span><h2>Situación registral y deudas</h2><p>Marcá cada consulta. Si existe deuda, dejá importe, período, jurisdicción y comprobante en observaciones.</p></div></div><div className="dossier-checklist">{debtsRequired.map(([label,description])=>{const record=docRecord("DEUDA · "+label,"Otro"),status=docStatus(record),key="Otro::DEUDA · "+label;return <div className="dossier-check-row debt-row" key={label}><div className="dossier-check-copy"><b>{label}</b><small>{description}</small><input className="dossier-note-input" placeholder="Importe / período / jurisdicción / observaciones" value={notes[label]??field(record,"Observaciones")??""} onChange={e=>setNotes(s=>({...s,[label]:e.target.value}))} onBlur={()=>{if(record||notes[label])persistItem("DEUDA · "+label,"Otro",status,notes[label]||"");}}/></div><select aria-label={"Estado de "+label} value={status} disabled={savingItem===key} onChange={e=>persistItem("DEUDA · "+label,"Otro",e.target.value,notes[label]??field(record,"Observaciones")??"")}>{["Pendiente","Solicitado","Recibido","Verificado","Observado","No corresponde"].map(v=><option key={v}>{v}</option>)}</select></div>;})}</div></section>
      </div>

      <div className="dossier-columns dossier-lower-columns">
        <section className="dossier-section"><div className="dossier-section-head"><div><span className="eyebrow">07 / SEGUIMIENTO</span><h2>Actividad reciente</h2></div><span className="dossier-count">{followup.length}</span></div>{followup.length?followup.map(r=><div className="dossier-record-row" key={r.id}><b>{field(r,"Actividad")||"Actividad"}</b><span>{field(r,"Resultado / detalle")||field(r,"Próxima acción")||"Sin detalle"}</span><small>{fmtDate(field(r,"Fecha y hora"))} · {field(r,"Estado de tarea")||"—"}</small></div>):<p className="dossier-empty">No hay actividad registrada.</p>}</section>
        <section className="dossier-section"><div className="dossier-section-head"><div><span className="eyebrow">08 / MERCADO</span><h2>Referencias vinculadas</h2></div><span className="dossier-count">{market.length}</span></div>{market.length?market.map(r=><div className="dossier-record-row" key={r.id}><b>{field(r,"Referencia")||"Referencia"}</b><span>{marketMoney(r)}</span><small>{field(r,"Fuente")||"Fuente"} · {fmtDate(field(r,"Fecha de consulta"))}</small></div>):<p className="dossier-empty">No hay referencias vinculadas.</p>}</section>
      </div>
      <footer className="dossier-footer"><span>PITLANE · YERBA BUENA · TUCUMÁN</span><button className="button secondary" onClick={onClose}>Cerrar carpeta</button></footer>
    </div></article></div>;
}

function DataModal({modal,onClose,onSave,saving}) {
  const isValue=modal.type==="value",isVehicle=modal.type==="vehicle",isGeneric=modal.type==="generic";
  const [values,setValues]=useState(()=>({...((modal.record?.fields)||{})}));
  const [error,setError]=useState("");
  const set=(k,v)=>setValues(s=>({...s,[k]:v}));
  const title=isValue?"Nueva referencia de valor":isVehicle?"Editar expediente":modal.title;
  const submit=async e=>{e.preventDefault();setError("");let table=isValue?"market":isVehicle?"vehicles":modal.table;let fields={};
    if(isValue){const ref=[values.Marca,values.Modelo,values.Versión,values.Año].filter(Boolean).join(" ");if(!ref||!values.Precio) {setError("Completá al menos modelo y precio.");return;}const selectedSource=values.Fuente||"InfoAuto";const isInfo=/infoauto/i.test(selectedSource);const isValu=/valumotor/i.test(selectedSource);fields={"Referencia":(isInfo?"InfoAuto | ":isValu?"Valumotor | ":"")+ref,"Fuente":(isInfo||isValu)?"Otro":selectedSource,"URL":values.URL||(isValu?"https://valumotor.com/":INFOAUTO_URL),"Precio publicado":parseNumber(values.Precio),"Año":parseNumber(values.Año),"Kilometraje":parseNumber(values.Kilometraje),"Fecha de consulta":values["Fecha de consulta"]||new Date().toISOString().slice(0,10),"Comparabilidad / diferencias":values["Comparabilidad / diferencias"]||"","Observaciones":values.Observaciones||("Fuente de referencia: "+selectedSource+". Valor cargado manualmente; no constituye tasación.")};}
    else if(isVehicle){const keys=["Propietario / contacto","DNI / CUIT","Teléfono","Email","¿Es titular registral?","Marca","Modelo","Versión","Año","Patente","Kilometraje","Combustible","Transmisión","Tracción","Color","Neto pretendido","Precio estimado de mercado","Precio de publicación propuesto","Modalidad de honorarios","Honorarios Pitlane (%)","Autorización de publicación","Estado del proceso","Resumen de evaluación","Pendientes principales","Notas internas"];for(const k of keys){let v=values[k];if(v!==undefined&&v!=="")fields[k]=k==="Honorarios Pitlane (%)"?(parseNumber(v)/100):["Año","Kilometraje","Neto pretendido","Precio estimado de mercado","Precio de publicación propuesto"].includes(k)?parseNumber(v):v;}if(fields["Código PL definitivo"]&&fields["Estado del proceso"]!=="Captación aprobada")delete fields["Código PL definitivo"];}
    else {Object.entries(values).forEach(([k,v])=>{if(v!=="")fields[k]=["Precio final de venta","Importe al propietario","Honorarios Pitlane","Gastos asociados","Oferta","Precio ofrecido","Neto propietario"].includes(k)?parseNumber(v):v;});if(["quotes","leads"].includes(modal.table)&&values.Vehículo)fields.Vehículo=[Array.isArray(values.Vehículo)?values.Vehículo[0]:values.Vehículo];}
    if(modal.table==="followup"&&fields["Actividad"])fields["Estado de tarea"]="Nuevo";
    const ok=await onSave(table,fields,modal.record?.id||null);if(!ok)setError("No se pudo guardar el registro. Revisá los campos y volvé a intentar.");
  };
  const genericFields=modal.fields||[];
  return <div className="modal-scrim" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><form className="data-modal" onSubmit={submit}><div className="modal-head"><div><span className="eyebrow">PITLANE / REGISTRO</span><h2>{title}</h2><p>{isValue?"La fuente y la fecha de consulta quedan guardadas junto al valor.":isVehicle?"Los cambios se guardan en la carpeta del vehículo.":"Completá los datos para guardar el registro."}</p></div><button type="button" className="icon-action" onClick={onClose}><X size={17}/></button></div>
    <div className="form-grid">
    {isValue&&<><Input label="Marca" value={values.Marca} onChange={v=>set("Marca",v)} required/><Input label="Modelo" value={values.Modelo} onChange={v=>set("Modelo",v)} required/><Input label="Versión" value={values.Versión} onChange={v=>set("Versión",v)}/><Input label="Año" value={values.Año} onChange={v=>set("Año",v)} type="number"/><Input label="Precio de referencia (ARS)" value={values.Precio} onChange={v=>set("Precio",v)} type="number" required/><Input label="Kilometraje de referencia" value={values.Kilometraje} onChange={v=>set("Kilometraje",v)} type="number"/><Select label="Fuente" value={values.Fuente||"InfoAuto"} onChange={v=>set("Fuente",v)} options={["InfoAuto","Valumotor","Mercado Libre","DeAutos","Concesionaria","Contacto del rubro","Otro"]}/><Input label="Fecha de consulta" value={values["Fecha de consulta"]||new Date().toISOString().slice(0,10)} onChange={v=>set("Fecha de consulta",v)} type="date"/><Input label="URL de referencia" value={values.URL||(values.Fuente==="Valumotor"?"https://valumotor.com/":INFOAUTO_URL)} onChange={v=>set("URL",v)} wide/><Input label="Comparabilidad / diferencias" value={values["Comparabilidad / diferencias"]} onChange={v=>set("Comparabilidad / diferencias",v)} wide/><Input label="Observaciones" value={values.Observaciones} onChange={v=>set("Observaciones",v)} wide/></>}
    {isVehicle&&<><Input label="Marca" value={values.Marca} onChange={v=>set("Marca",v)}/><Input label="Modelo" value={values.Modelo} onChange={v=>set("Modelo",v)}/><Input label="Versión" value={values.Versión} onChange={v=>set("Versión",v)}/><Input label="Año" value={values.Año} onChange={v=>set("Año",v)} type="number"/><Input label="Kilometraje" value={values.Kilometraje} onChange={v=>set("Kilometraje",v)} type="number"/><Input label="Dominio" value={values.Patente} onChange={v=>set("Patente",v)}/><Input label="Titular" value={values["Propietario / contacto"]} onChange={v=>set("Propietario / contacto",v)}/><Input label="DNI / CUIT" value={values["DNI / CUIT"]} onChange={v=>set("DNI / CUIT",v)}/><Select label="¿Es titular registral?" value={values["¿Es titular registral?"]||"Pendiente"} onChange={v=>set("¿Es titular registral?",v)} options={["Sí","No","Pendiente"]}/><Input label="Teléfono" value={values.Teléfono} onChange={v=>set("Teléfono",v)}/><Input label="Email" value={values.Email} onChange={v=>set("Email",v)}/><Select label="Estado del proceso" value={values["Estado del proceso"]} onChange={v=>set("Estado del proceso",v)} options={statusOptions}/><Input label="Neto pretendido (ARS)" value={values["Neto pretendido"]} onChange={v=>set("Neto pretendido",v)} type="number"/><Input label="Precio estimado de mercado (ARS)" value={values["Precio estimado de mercado"]} onChange={v=>set("Precio estimado de mercado",v)} type="number"/><Input label="Precio de publicación propuesto (ARS)" value={values["Precio de publicación propuesto"]} onChange={v=>set("Precio de publicación propuesto",v)} type="number"/><Select label="Modalidad de honorarios" value={values["Modalidad de honorarios"]} onChange={v=>set("Modalidad de honorarios",v)} options={["Porcentaje sobre venta","Diferencia sobre neto","A definir"]}/><Input label="Honorarios Pitlane (%)" value={values["Honorarios Pitlane (%)"]} onChange={v=>set("Honorarios Pitlane (%)",v)} type="number"/><label className="dossier-auth-toggle"><input type="checkbox" checked={Boolean(values["Autorización de publicación"])} onChange={e=>set("Autorización de publicación",e.target.checked)}/><span>DOC-02 firmado: autorización expresa registrada.</span></label><Input label="Resumen de evaluación" value={values["Resumen de evaluación"]} onChange={v=>set("Resumen de evaluación",v)} wide/><Input label="Pendientes principales" value={values["Pendientes principales"]} onChange={v=>set("Pendientes principales",v)} wide/><Input label="Notas internas" value={values["Notas internas"]} onChange={v=>set("Notas internas",v)} wide/></>}
    {isGeneric&&genericFields.map(k=>{const optionsByTable={followup:{"Tipo":["Llamada","WhatsApp","Reunión","Inspección","Consulta","Tarea interna","Cambio de estado"],"Canal":["WhatsApp","Instagram","Messenger","Web","Otro"],"Estado de tarea":["Nuevo","En seguimiento","Esperando respuesta","Resuelto"]},leads:{"Origen":["Instagram","Facebook","WhatsApp","Mercado Libre","Web Pitlane","Referido","Otro"],"Estado comercial":["Nuevo","Contactado","Visita","Negociación","Vendido","Perdido"]},documents:{"Tipo":["DNI / identificación","Título / CAT","Cédula","Informe de dominio","Verificación física","Libre deuda / multas","Patentes","08 / transferencia","DOC-01","DOC-02","DOC-03","Otro"],"Estado":["Pendiente","Solicitado","Recibido","Verificado","Observado","No corresponde"]},operations:{"Estado del pago":["Pendiente","Parcial","Pagado","Observado"]},quotes:{"Estado":["Borrador","Enviado","Aceptado","Rechazado","Vencido"],"Modalidad de honorarios":["Porcentaje sobre venta","Diferencia sobre neto"]},channels:{"Estado":["Pendiente de configurar","Listo para conectar","Conectado manualmente"]}};const opts=optionsByTable[modal.table]?.[k];return k==="Vehículo"&&["quotes","leads"].includes(modal.table)?<Field key={k} label={k}><select value={Array.isArray(values[k])?values[k][0]||"":values[k]||""} onChange={e=>set(k,e.target.value)}><option value="">Seleccionar vehículo…</option>{(modal.vehicles||[]).map(v=><option key={v.id} value={v.id}>{[field(v,"Marca"),field(v,"Modelo"),field(v,"Año"),field(v,"Patente")].filter(Boolean).join(" · ")}</option>)}</select></Field>:opts?<Select key={k} label={k} value={values[k]} onChange={v=>set(k,v)} options={opts}/>:<Input key={k} label={k} value={values[k]} onChange={v=>set(k,v)} type={/Fecha y hora/i.test(k)?"datetime-local":/Fecha|Vigencia|Vencimiento|límite|ingreso|operación/i.test(k)?"date":/Precio|Importe|Honorarios|Gastos|Oferta|Neto/.test(k)?"number":"text"} wide={/Observaciones|Detalle|Resultado|Condiciones/.test(k)}/>;})}
    </div>{error&&<div className="inline-error">{error}</div>}<div className="modal-footer"><button type="button" className="button secondary" onClick={onClose}>Cancelar</button><button className="button primary" disabled={saving}>{saving?"Guardando…":"Guardar cambios"} <Check size={15}/></button></div>
  </form></div>;
}
export default App;
