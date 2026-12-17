const crypto=require("node:crypto");
const {issueSession,json}=require("./_lib/auth");
module.exports=async function(req,res){
  if(req.method!=="POST") return json(res,405,{error:"Método no permitido"});
  const configured=process.env.ADMIN_PASSWORD;
  if(!configured || !(process.env.PITLANE_SSO_SECRET || process.env.SESSION_SECRET)) return json(res,503,{error:"Falta configurar el acceso privado en el servidor."});
  let body={};try{body=typeof req.body==="object"&&req.body?req.body:JSON.parse(await new Promise((resolve,reject)=>{let s="";req.on("data",c=>s+=c);req.on("end",()=>resolve(s));req.on("error",reject)}));}catch{return json(res,400,{error:"Solicitud inválida"});}
  const password=String(body.password||"");
  const a=Buffer.from(password),b=Buffer.from(configured);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return json(res,401,{error:"Contraseña incorrecta."});
  issueSession(res);return json(res,200,{ok:true});
};
