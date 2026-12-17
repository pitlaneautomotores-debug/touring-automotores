const { validSession, json } = require("./_lib/auth");
const BASE = process.env.AIRTABLE_BASE_ID || "appROdNHdlsQ1b7Sh";
const ATTACHMENT_FIELD = "fldqPT68GyxWnVK0i";
const MAX_BYTES = 3 * 1024 * 1024;

module.exports = async function(req,res) {
  if (!validSession(req)) return json(res,401,{error:"Sesión vencida. Volvé a ingresar."});
  if (req.method !== "POST") return json(res,405,{error:"Método no permitido."});
  try {
    const body = typeof req.body === "object" && req.body ? req.body : {};
    const recordId = String(body.documentRecordId || "");
    const filename = String(body.filename || "documento-pitlane.pdf").replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,180);
    const contentType = String(body.contentType || "");
    const file = String(body.file || "").replace(/^data:[^;]+;base64,/,"").replace(/\s/g,"");
    if (!/^rec[A-Za-z0-9]{14}$/.test(recordId)) return json(res,400,{error:"Registro documental inválido."});
    if (!/^(application\/pdf|image\/(jpeg|png|webp|heic|heif))$/i.test(contentType)) return json(res,415,{error:"Formato no admitido. Usá PDF, JPG, PNG, WebP o HEIC."});
    if (!file || !/^[A-Za-z0-9+/]+={0,2}$/.test(file)) return json(res,400,{error:"Archivo inválido."});
    const bytes = Buffer.from(file,"base64");
    if (!bytes.length || bytes.length > MAX_BYTES) return json(res,413,{error:"El archivo debe pesar hasta 3 MB."});
    const token = String(process.env.AIRTABLE_PAT || "").trim().replace(/^Bearer\s+/i,"");
    if (!token) return json(res,503,{error:"Falta AIRTABLE_PAT en Vercel."});
    const response = await fetch("https://content.airtable.com/v0/"+BASE+"/"+recordId+"/"+ATTACHMENT_FIELD+"/uploadAttachment",{
      method:"POST",
      headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},
      body:JSON.stringify({contentType,filename,file:bytes.toString("base64")})
    });
    const result = await response.json();
    if (!response.ok) {
      console.error("[PITLANE_DOCUMENT_UPLOAD]",response.status,result);
      return json(res,response.status>=500?502:response.status,{error:result.error?.message||result.error||"Airtable no pudo adjuntar el documento."});
    }
    const attachments=result.fields?.["Archivo"]||[];
    return json(res,200,{uploaded:true,attachments:attachments.map(({id,url,filename})=>({id,url,filename})),recordId});
  } catch(error) {
    console.error("[PITLANE_DOCUMENT_UPLOAD]",error?.stack||error);
    return json(res,500,{error:"No se pudo cargar el documento. "+(error.message||"Error interno")});
  }
};
