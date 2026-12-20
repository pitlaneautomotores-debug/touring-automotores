import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, Check, CheckCircle2, ClipboardCheck, ImagePlus, Info, LockKeyhole, Plus, Trash2, Upload, X } from "lucide-react";

const today=()=>new Date().toISOString().slice(0,10);
const money=value=>value?new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",maximumFractionDigits:0}).format(Number(value)||0):"A definir";
const steps=[{id:"vehicle",number:"01",title:"Vehículo",subtitle:"Identificación y estado"},{id:"commercial",number:"02",title:"Comercial",subtitle:"Titular y condiciones"},{id:"photos",number:"03",title:"Fotografías",subtitle:"Material de publicación"}];
const vehicleTypes=["Hatchback","Sedán","SUV","Pickup","Utilitario","Van","Coupé","Otro"];
const conditions=["Usado","0 km"];
const fuels=["Nafta","Diésel","Híbrido","Eléctrico","GNC","Otro","Pendiente"];
const transmissions=["Manual","Automática","CVT","Otra","Pendiente"];

function TextField({label,value,onChange,placeholder="",type="text",required=false,wide=false,help,min,step}) {
  return <label className={"vs-field"+(wide?" wide":"")}><span>{label}{required&&<i> *</i>}</span><input type={type} value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder} required={required} min={min} step={step}/>{help&&<small>{help}</small>}</label>;
}
function ChoiceField({label,value,onChange,options,wide=false}) {
  return <label className={"vs-field"+(wide?" wide":"")}><span>{label}</span><select value={value||""} onChange={e=>onChange(e.target.value)}><option value="">Seleccionar…</option>{options.map(option=><option key={option}>{option}</option>)}</select></label>;
}
function SectionHeading({index,title,description}) {
  return <div className="vs-section-heading"><span>{index}</span><div><h3>{title}</h3><p>{description}</p></div></div>;
}

export default function VehicleStudio({onClose,onSave,onUpload,saving=false,uploading=false}) {
  const [step,setStep]=useState(0);
  const [values,setValues]=useState({"Fecha de apertura":today(),"Estado físico general":"Usado","Tipo":"Pickup","Combustible":"Diésel","Transmisión":"Manual","Modalidad de honorarios":"A definir"});
  const [files,setFiles]=useState([]);
  const [error,setError]=useState("");
  const [dragging,setDragging]=useState(false);
  const [saved,setSaved]=useState(false);
  const update=(key,value)=>setValues(current=>({...current,[key]:value}));
  const previews=useMemo(()=>files.map(file=>({file,url:URL.createObjectURL(file)})),[files]);
  useEffect(()=>()=>previews.forEach(item=>URL.revokeObjectURL(item.url)),[previews]);
  const ready=Boolean(values.Marca?.trim()&&values.Modelo?.trim()&&values.Año&&values.Kilometraje!==undefined&&values.Kilometraje!==""&&values["Estado físico general"]);
  const complete=ready&&files.length>0;
  const addFiles=incoming=>{
    const valid=Array.from(incoming||[]).filter(file=>file.type.startsWith("image/"));
    if(!valid.length)return;
    const next=[...files];
    for(const file of valid){
      if(next.length>=3)break;
      if(file.size>12*1024*1024){setError(file.name+" supera 12 MB.");continue;}
      if(!next.some(existing=>existing.name===file.name&&existing.size===file.size))next.push(file);
    }
    setFiles(next.slice(0,3));setError("");
  };
  const removeFile=index=>setFiles(current=>current.filter((_,i)=>i!==index));
  const validate=target=>{
    if(target===0&&(!values.Marca?.trim()||!values.Modelo?.trim()||!values.Año||values.Kilometraje===""||values.Kilometraje==null||!values["Estado físico general"])){
      setError("Completá marca, modelo, año, kilometraje y condición para continuar.");return false;
    }
    if(target===1&&!values["Propietario / contacto"]?.trim()&&!values.Teléfono?.trim()){
      setError("Ingresá al menos el nombre o el teléfono del titular.");return false;
    }
    setError("");return true;
  };
  const goTo=target=>{if(target>step&&!validate(step))return;setStep(target);setError("");};
  const submit=async()=>{
    if(!validate(0)||!validate(1)){setStep(!values.Marca||!values.Modelo||!values.Año||values.Kilometraje===""?0:1);return;}
    setError("");
    const fields={
      "Expediente":"CAP-"+Date.now().toString().slice(-8),
      "Estado del proceso":"En evaluación",
      "Fecha de apertura":values["Fecha de apertura"]||today(),
      "Marca":values.Marca.trim(),"Modelo":values.Modelo.trim(),
      "Versión":values.Versión||"","Año":Number(values.Año),
      "Kilometraje":Number(values.Kilometraje),"Estado físico general":values["Estado físico general"],
      "Tipo":values.Tipo||"","Combustible":values.Combustible||"","Transmisión":values.Transmisión||"",
      "Tracción":values.Tracción||"","Color":values.Color||"","Patente":values.Patente?.toUpperCase()||"",
      "Número de chasis":values["Número de chasis"]||"","Número de motor":values["Número de motor"]||"",
      "Equipamiento":values.Equipamiento||"","Propietario / contacto":values["Propietario / contacto"]||"",
      "DNI / CUIT":values["DNI / CUIT"]||"","Teléfono":values.Teléfono||"","Email":values.Email||"",
      "¿Es titular registral?":values["¿Es titular registral?"]||"Pendiente",
      "Origen del contacto":values["Origen del contacto"]||"","Motivo de venta":values["Motivo de venta"]||"",
      "Neto pretendido":values["Neto pretendido"]?Number(values["Neto pretendido"]):undefined,
      "Precio estimado de mercado":values["Precio estimado de mercado"]?Number(values["Precio estimado de mercado"]):undefined,
      "Precio de publicación propuesto":values["Precio de publicación propuesto"]?Number(values["Precio de publicación propuesto"]):undefined,
      "Modalidad de honorarios":values["Modalidad de honorarios"]||"A definir",
      "Resumen de evaluación":values["Descripción comercial"]||"",
      "Notas internas":values["Notas internas"]||""
    };
    Object.keys(fields).forEach(key=>fields[key]===undefined||fields[key]===""?delete fields[key]:null);
    const result=await onSave(fields,files);
    if(result)setSaved(true);
  };
  const summaryName=[values.Marca,values.Modelo,values.Versión].filter(Boolean).join(" ")||"Nueva unidad";
  return <div className="vs-overlay" role="presentation" onMouseDown={event=>event.target===event.currentTarget&&!saving&&!uploading&&onClose()}>
    <section className="vs-modal" role="dialog" aria-modal="true" aria-labelledby="vs-title">
      <header className="vs-topbar"><div className="vs-brand"><span className="vs-mark">P</span><span><b>PITLANE</b><small>· VEHICLE STUDIO</small></span></div><div className="vs-top-meta"><span><LockKeyhole size={13}/> Expediente privado</span><button type="button" onClick={onClose} disabled={saving||uploading} aria-label="Cerrar"><X size={18}/></button></div></header>
      <div className="vs-main">
        <div className="vs-heading"><div><div className="vs-eyebrow">INVENTARIO / NUEVA UNIDAD</div><h1 id="vs-title">Nueva ficha</h1><p>Una ficha completa, clara y lista para pasar por el proceso de aprobación de Pitlane.</p></div><span className="vs-draft-pill"><i/> En evaluación</span></div>
        <nav className="vs-stepper" aria-label="Pasos de la ficha">{steps.map((item,index)=><button type="button" key={item.id} className={(step===index?"active ":"")+(step>index?"done":"")} onClick={()=>goTo(index)}><span className="vs-step-number">{step>index?<Check size={14}/>:item.number}</span><span><b>{item.title}</b><small>{item.subtitle}</small></span></button>)}</nav>
        <div className="vs-layout">
          <div className="vs-form-column">
            {step===0&&<div className="vs-card"><SectionHeading index="01" title="Datos del vehículo" description="Los datos obligatorios identifican la unidad dentro del inventario."/><div className="vs-grid">
              <TextField label="Marca" value={values.Marca} onChange={v=>update("Marca",v)} placeholder="Ej. Ford" required/>
              <TextField label="Modelo" value={values.Modelo} onChange={v=>update("Modelo",v)} placeholder="Ej. Ranger" required/>
              <TextField label="Versión" value={values.Versión} onChange={v=>update("Versión",v)} placeholder="Ej. XLT 4x4"/>
              <TextField label="Año" value={values.Año} onChange={v=>update("Año",v)} type="number" min="1900" required/>
              <TextField label="Kilómetros" value={values.Kilometraje} onChange={v=>update("Kilometraje",v)} type="number" min="0" required/>
              <ChoiceField label="Condición" value={values["Estado físico general"]} onChange={v=>update("Estado físico general",v)} options={conditions}/>
              <ChoiceField label="Tipo de vehículo" value={values.Tipo} onChange={v=>update("Tipo",v)} options={vehicleTypes}/>
              <ChoiceField label="Transmisión" value={values.Transmisión} onChange={v=>update("Transmisión",v)} options={transmissions}/>
              <ChoiceField label="Combustible" value={values.Combustible} onChange={v=>update("Combustible",v)} options={fuels}/>
              <TextField label="Tracción" value={values.Tracción} onChange={v=>update("Tracción",v)} placeholder="4x2 / 4x4"/>
              <TextField label="Dominio" value={values.Patente} onChange={v=>update("Patente",v)} placeholder="AA 123 BB"/>
              <TextField label="Color" value={values.Color} onChange={v=>update("Color",v)} placeholder="Color exterior"/>
              <TextField label="Número de chasis" value={values["Número de chasis"]} onChange={v=>update("Número de chasis",v)} />
              <TextField label="Número de motor" value={values["Número de motor"]} onChange={v=>update("Número de motor",v)} />
              <TextField label="Fecha de ingreso" value={values["Fecha de apertura"]} onChange={v=>update("Fecha de apertura",v)} type="date"/>
              <TextField label="Equipamiento" value={values.Equipamiento} onChange={v=>update("Equipamiento",v)} wide placeholder="Accesorios, paquete, elementos destacados…"/>
            </div></div>}
            {step===1&&<div className="vs-card"><SectionHeading index="02" title="Titular y condiciones comerciales" description="La información del propietario y los valores quedan vinculados al expediente."/><div className="vs-subheading">DATOS DEL TITULAR</div><div className="vs-grid">
              <TextField label="Nombre y apellido" value={values["Propietario / contacto"]} onChange={v=>update("Propietario / contacto",v)} placeholder="Nombre del titular"/>
              <TextField label="DNI / CUIT" value={values["DNI / CUIT"]} onChange={v=>update("DNI / CUIT",v)}/>
              <TextField label="Teléfono" value={values.Teléfono} onChange={v=>update("Teléfono",v)} type="tel" placeholder="+54 9 …"/>
              <TextField label="Email" value={values.Email} onChange={v=>update("Email",v)} type="email"/>
              <ChoiceField label="¿Es titular registral?" value={values["¿Es titular registral?"]} onChange={v=>update("¿Es titular registral?",v)} options={["Sí","No","Pendiente"]}/>
              <ChoiceField label="Origen del contacto" value={values["Origen del contacto"]} onChange={v=>update("Origen del contacto",v)} options={["WhatsApp","Instagram","Facebook","Marketplace","Referido","Web","Otro"]}/>
            </div><div className="vs-divider"/><div className="vs-subheading">PRECIO Y HONORARIOS</div><div className="vs-grid">
              <TextField label="Neto pretendido por el titular" value={values["Neto pretendido"]} onChange={v=>update("Neto pretendido",v)} type="number" min="0" help="Importe que espera recibir el propietario."/>
              <TextField label="Valor estimado de mercado" value={values["Precio estimado de mercado"]} onChange={v=>update("Precio estimado de mercado",v)} type="number" min="0"/>
              <TextField label="Precio de publicación propuesto" value={values["Precio de publicación propuesto"]} onChange={v=>update("Precio de publicación propuesto",v)} type="number" min="0"/>
              <ChoiceField label="Modalidad de honorarios" value={values["Modalidad de honorarios"]} onChange={v=>update("Modalidad de honorarios",v)} options={["A definir","Porcentaje sobre venta","Diferencia sobre neto"]}/>
              <TextField label="Motivo de venta" value={values["Motivo de venta"]} onChange={v=>update("Motivo de venta",v)} wide/>
              <TextField label="Descripción comercial" value={values["Descripción comercial"]} onChange={v=>update("Descripción comercial",v)} wide placeholder="Descripción factual de la unidad, sin afirmaciones no verificadas."/>
              <TextField label="Notas internas" value={values["Notas internas"]} onChange={v=>update("Notas internas",v)} wide placeholder="Pendientes, observaciones y datos por verificar…"/>
            </div></div>}
            {step===2&&<div className="vs-card"><SectionHeading index="03" title="Fotografías de la unidad" description="Subí hasta tres imágenes para completar el primer registro. Podés sumar más desde el expediente."/><div className={"vs-dropzone"+(dragging?" is-dragging":"")} onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={e=>{e.preventDefault();setDragging(false);addFiles(e.dataTransfer.files);}}><input type="file" accept="image/*" multiple onChange={e=>{addFiles(e.target.files);e.target.value="";}}/><span className="vs-drop-icon"><ImagePlus size={22}/></span><b>Arrastrá las fotos o seleccioná archivos</b><small>JPG, PNG, WebP o HEIC · máximo 12 MB por imagen</small><span className="vs-drop-button"><Upload size={14}/> Seleccionar fotografías</span></div>
              <div className="vs-photo-head"><b>Fotos seleccionadas</b><span>{files.length} / 3</span></div>{previews.length?<div className="vs-photo-grid">{previews.map((item,index)=><div className="vs-photo" key={item.url}><img src={item.url} alt={"Vista previa "+(index+1)}/><span>Foto {index+1}{index===0?" · Principal":""}</span><button type="button" onClick={()=>removeFile(index)} aria-label="Eliminar fotografía"><Trash2 size={14}/></button></div>)}</div>:<div className="vs-photo-empty"><Camera size={19}/><span>Las fotografías todavía no se agregaron.</span></div>}
            </div>}
            {error&&<div className="vs-error" role="alert">{error}</div>}
            <div className="vs-footer"><span><LockKeyhole size={13}/> Los cambios se guardan en el expediente operativo.</span><div>{step>0&&<button className="vs-secondary" type="button" onClick={()=>goTo(step-1)} disabled={saving||uploading}><ArrowLeft size={15}/> Anterior</button>}{step<2?<button className="vs-primary" type="button" onClick={()=>goTo(step+1)}>Continuar <ArrowRight size={15}/></button>:<button className="vs-primary" type="button" onClick={submit} disabled={saving||uploading||saved}>{saving?"Guardando ficha…":uploading?"Subiendo fotografías…":saved?"Ficha guardada":"Guardar ficha"} <Check size={15}/></button>}</div></div>
          </div>
          <aside className="vs-aside">
            <div className="vs-preview-card"><div className="vs-preview-top"><span>VISTA PREVIA</span><span className="vs-status">EN EVALUACIÓN</span></div><div className="vs-preview-art">{previews[0]?<img src={previews[0].url} alt="Foto principal"/>:<div className="vs-placeholder"><Camera size={26}/><span>Imagen principal pendiente</span></div>}</div><div className="vs-preview-body"><small>FICHA DE VEHÍCULO</small><h3>{summaryName}</h3><p>{[values.Año,values.Versión,values.Kilometraje?Number(values.Kilometraje).toLocaleString("es-AR")+" km":""].filter(Boolean).join(" · ")||"Completá los datos principales"}</p><strong>{money(values["Precio de publicación propuesto"])}</strong></div></div>
            <div className="vs-check-card"><h3>Requisitos de publicación</h3>{[["Marca, modelo, año y km",ready],["Titular identificado",Boolean(values["Propietario / contacto"]||values.Teléfono)],["Al menos una fotografía",files.length>0],["Autorización DOC-02",false],["Captación aprobada",false]].map(([label,done])=><div key={label}><span className={done?"is-done":""}>{done?<CheckCircle2 size={15}/>:<i/>}</span><p>{label}</p><b>{done?"Listo":"Pendiente"}</b></div>)}<p className="vs-check-note"><Info size={14}/> Guardar la ficha no publica la unidad. La publicación requiere aprobación y autorización expresa.</p></div>
            <div className="vs-help-card"><ClipboardCheck size={17}/><p><b>Un expediente, una fuente.</b><span>La ficha queda guardada en Notion y se vincula al circuito documental de Pitlane.</span></p></div>
          </aside>
        </div>
      </div>
    </section>
  </div>;
}
