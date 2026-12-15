const crypto=require('node:crypto');
const {issue,setCookie}=require('../_lib/auth');
module.exports=async function(req,res){
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Método no permitido.'})}
 const email=String(req.body?.email||'').trim().toLowerCase(),password=String(req.body?.password||'');
 const expectedEmail=(process.env.PITLANE_ADMIN_EMAIL||'admin@pitlane.com.ar').toLowerCase();
 const expectedPassword=process.env.PITLANE_ADMIN_PASSWORD||'';
 const a=Buffer.from(password),b=Buffer.from(expectedPassword);
 const match=a.length===b.length&&a.length>0&&crypto.timingSafeEqual(a,b);
 if(!expectedPassword||!process.env.PITLANE_SESSION_SECRET)return res.status(503).json({error:'El acceso todavía no está configurado en el servidor.'});
 if(email!==expectedEmail||!match)return res.status(401).json({error:'Correo o contraseña incorrectos.'});
 setCookie(res,issue());return res.status(200).json({ok:true});
};
