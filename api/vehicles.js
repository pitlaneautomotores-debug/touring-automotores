const {authorized}=require('./_lib/auth');
const BASE='appt97bCtxasLeG9S',TABLE='tbl9ml92R5QGQnebk';
async function airtable(path,options={}){const token=process.env.AIRTABLE_PAT;if(!token)throw new Error('Falta configurar la conexión privada con Airtable (AIRTABLE_PAT).');const r=await fetch('https://api.airtable.com/v0/'+BASE+'/'+TABLE+path,{...options,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(options.headers||{})}});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||'Error al consultar Airtable.');return d}
module.exports=async function(req,res){
 if(!authorized(req))return res.status(401).json({error:'Sesión no válida.'});
 try{
  if(req.method==='GET'){const d=await airtable('?pageSize=100&sort%5B0%5D%5Bfield%5D=Fecha%20de%20apertura&sort%5B0%5D%5Bdirection%5D=desc');return res.status(200).json({records:d.records||[]})}
  if(req.method==='POST'){const allowed=['Marca','Modelo','Versión','Año','Propietario / contacto','Teléfono','Email','Patente','Kilometraje','Color','Precio pretendido por propietario','¿Es titular registral?'];const input=req.body?.fields||{};const fields={};for(const k of allowed){if(input[k]!==undefined&&input[k]!==null&&input[k]!=='')fields[k]=input[k]}
   if(!fields.Marca||!fields.Modelo||!fields['Propietario / contacto'])return res.status(400).json({error:'Completá marca, modelo y propietario.'});
   fields['Estado del proceso']='Contacto inicial';fields['Fecha de apertura']=new Date().toISOString().slice(0,10);fields.Expediente='Contacto inicial · '+fields.Marca+' '+fields.Modelo+' · '+fields['Fecha de apertura'];
   const d=await airtable('',{method:'POST',body:JSON.stringify({records:[{fields}],typecast:false})});return res.status(201).json({record:d.records?.[0]});
  }
  res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Método no permitido.'});
 }catch(e){return res.status(500).json({error:e.message||'Error interno.'})}
};
