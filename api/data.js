const { validSession, json } = require("./_lib/auth");
const BASE = process.env.AIRTABLE_BASE_ID || "appROdNHdlsQ1b7Sh";
const TABLES = {
  vehicles:{id:"tblKZwc34RJUuwaDu",fields:["Cliente","Expediente","Estado del proceso","Código PL definitivo","Fecha de apertura","Responsable Pitlane","Origen del contacto","Motivo de venta","Propietario / contacto","DNI / CUIT","Teléfono","Email","¿Es titular registral?","Marca","Modelo","Versión","Año","Fecha de patentamiento","Patente","Número de chasis","Número de motor","Kilometraje","Combustible","Transmisión","Tracción","Color","Equipamiento","Precio pretendido por propietario","Precio estimado de mercado","Modalidad de honorarios","Honorarios Pitlane (%)","Neto pretendido","Precio de publicación propuesto","Fecha de publicación","Canales de publicación","Enlaces a publicaciones","Condiciones / margen autorizado","Resumen de evaluación","Pendientes principales","Notas internas"]},
  inspections:{id:"tblpER7INrFAzRmW6",fields:["Registro de inspección","Fecha","Área","Elemento revisado","Estado","Origen del dato","Detalle / observación","Foto / evidencia","Responsable","Vehículo"]},
  documents:{id:"tblGIQi8LbCoQwQFv",fields:["Documento / consulta","Tipo","Estado","Fecha de solicitud","Fecha de recepción","Vencimiento","Archivo","Observaciones","Vehículo"]},
  followup:{id:"tblROCxYnV8SkArrN",fields:["Actividad","Fecha y hora","Tipo","Canal","Resultado / detalle","Próxima acción","Fecha límite","Estado de tarea","Responsable","Vehículo"]},
  leads:{id:"tblJtOaQ7AxvHHw72",fields:["Interesado","Teléfono","Email","Fecha de ingreso","Origen","Estado comercial","Oferta","Forma de pago","Observaciones","Próximo seguimiento","Vehículo"]},
  market:{id:"tblvqJRj7UZJF5KGv",fields:["Referencia","Fuente","URL","Precio publicado","Año","Kilometraje","Fecha de consulta","Comparabilidad / diferencias","Observaciones","Vehículo"]},
  proposals:{id:"tbl4AjFf3hsyBPUoY",fields:["Propuesta","Fecha","Vehículo","Precio de publicación propuesto","Neto pretendido por propietario","Modalidad de honorarios","Honorarios Pitlane (%)","Vigencia","Condiciones","Estado","Observaciones"]},
  clients:{id:"tblBVqIzMeaMqJRA6",fields:["Cliente","DNI / CUIT","Teléfono","Email","Domicilio","Localidad","Condición frente al vehículo","Observaciones del cliente","Fecha de alta","Expedientes"]},
  operations:{id:"tbla5xJdTZHUgTmxG",fields:["Operación","Vehículo","Comprador","Teléfono comprador","Fecha de operación","Precio final de venta","Importe al propietario","Honorarios Pitlane","Gastos asociados","Modalidad de pago","Estado del pago","Documentación de cierre","Observaciones"]},
  history:{id:"tblgDV0VcwEmbYgtM",fields:["Evento","Vehículo","Fecha y hora","Etapa","Detalle","Responsable"]}
};
async function airtable(path, options={}) {
  const token=String(process.env.AIRTABLE_PAT||"").trim().replace(/^["']|["']$/g,"").replace(/^Bearer\s+/i,"").trim();
  if(!token) throw new Error("Falta AIRTABLE_PAT en Vercel.");
  const response=await fetch("https://api.airtable.com/v0/"+BASE+"/"+path,{...options,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",...(options.headers||{})}});
  const data=await response.json();
  if(!response.ok){const e=new Error(data.error?.message||"Error de Airtable");e.status=response.status;throw e;}
  return data;
}
function cleanFields(table, input) {
  const allowed=new Set(TABLES[table].fields), out={};
  for(const [key,value] of Object.entries(input||{})){
    if(!allowed.has(key)||value===undefined||value===null||value==="") continue;
    out[key]=value;
  }
  return out;
}
module.exports=async function(req,res){
  if(!validSession(req)) return json(res,401,{error:"Sesión vencida. Volvé a ingresar."});
  if(!["GET","POST","PATCH","DELETE"].includes(req.method)) return json(res,405,{error:"Método no permitido"});
  try {
    const table=String(req.query?.table||"");
    if(!TABLES[table]) return json(res,400,{error:"Módulo no válido."});
    const config=TABLES[table];
    if(req.method==="GET"){
      let all=[],offset;
      do{
        const suffix=offset?"?pageSize=100&offset="+encodeURIComponent(offset):"?pageSize=100";
        const page=await airtable(config.id+suffix);
        all=all.concat(page.records||[]);offset=page.offset;
      }while(offset&&all.length<1000);
      return json(res,200,{records:all});
    }
    const body=typeof req.body==="object"&&req.body?req.body:{};
    if(req.method==="DELETE"){
      if(table!=="vehicles") return json(res,400,{error:"Solo se pueden eliminar carpetas desde este módulo."});
      const recordId=String(req.query?.recordId||body.recordId||"");
      if(!/^rec[A-Za-z0-9]{14}$/.test(recordId)) return json(res,400,{error:"Identificador de carpeta inválido."});
      const vehicle=await airtable(config.id+"/"+recordId);
      const linkedTables=[["inspections","Vehículo"],["documents","Vehículo"],["followup","Vehículo"],["leads","Vehículo"],["market","Vehículo"],["proposals","Vehículo"],["operations","Vehículo"],["history","Vehículo"]];
      const linked=[];
      for(const [key,field] of linkedTables){const child=TABLES[key];let offset;do{const suffix=offset?"?pageSize=100&offset="+encodeURIComponent(offset):"?pageSize=100";const page=await airtable(child.id+suffix);for(const rec of page.records||[]){const vals=rec.fields?.[field]||[];if(Array.isArray(vals)?vals.includes(recordId):vals===recordId)linked.push([child.id,rec.id])}offset=page.offset}while(offset)}
      for(const [tableId,id] of linked) await airtable(tableId+"/"+id,{method:"DELETE"});
      await airtable(config.id+"/"+recordId,{method:"DELETE"});
      const clientId=(vehicle.fields?.Cliente||[])[0];
      if(clientId){const remaining=await airtable(config.id+"?pageSize=100");const stillUsed=(remaining.records||[]).some(r=>(r.fields?.Cliente||[]).includes(clientId));if(!stillUsed)await airtable(TABLES.clients.id+"/"+clientId,{method:"DELETE"})}
      return json(res,200,{deleted:true,relatedRecords:linked.length});
    }
    const body=typeof req.body==="object"&&req.body?req.body:{};
    const fields=cleanFields(table,body.fields);
    if(!Object.keys(fields).length) return json(res,400,{error:"Completá al menos un campo."});
    if(table==="vehicles"){
      const status=fields["Estado del proceso"]||"Contacto inicial";
      if(fields["Código PL definitivo"]&&!["Captación aprobada","Publicado","En negociación","Reservado","Transferencia en curso","Entregado / cerrado"].includes(status))
        return json(res,400,{error:"El código PL definitivo solo se asigna después de aprobar la captación."});
      if(req.method==="POST"&&!fields["Expediente"]) return json(res,400,{error:"El expediente es obligatorio."});
      if(req.method==="POST"&&(!fields["Marca"]||!fields["Modelo"])) return json(res,400,{error:"Marca y modelo son obligatorios."});
      if(req.method==="POST"&&fields["Expediente"]){
        const existing=await airtable(config.id+"?pageSize=100");
        if((existing.records||[]).some(r=>String(r.fields?.Expediente||"").toLowerCase()===String(fields["Expediente"]).toLowerCase()))
          return json(res,409,{error:"Ese número de expediente ya existe."});
      }
    }
    if(req.method==="POST"){
      if(table==="vehicles"&&!fields["Estado del proceso"]) fields["Estado del proceso"]="Contacto inicial";
      const result=await airtable(config.id,{method:"POST",body:JSON.stringify({records:[{fields}]})});
      return json(res,201,{record:result.records?.[0]||null});
    }
    const recordId=String(body.recordId||"");
    if(!/^rec[A-Za-z0-9]{14}$/.test(recordId)) return json(res,400,{error:"Identificador de registro inválido."});
    if(table==="vehicles"&&fields["Código PL definitivo"]&&!fields["Estado del proceso"]){
      const current=await airtable(config.id+"/"+recordId);
      const currentStatus=current.fields?.["Estado del proceso"];
      if(!["Captación aprobada","Publicado","En negociación","Reservado","Transferencia en curso","Entregado / cerrado"].includes(currentStatus))
        return json(res,400,{error:"Primero aprobá la captación; recién entonces se asigna el código PL."});
    }
    const result=await airtable(config.id+"/"+recordId,{method:"PATCH",body:JSON.stringify({fields})});
    return json(res,200,{record:result});
  }catch(error){
    console.error("[PITLANE_API_DATA_ERROR]", error && (error.stack || error.message || String(error)));
    return json(res,error.status===401||error.status===403?503:500,{error:"Airtable: "+(error.message||"Error interno del servidor")});
  }
};