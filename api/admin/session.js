const {authorized}=require('../_lib/auth');
module.exports=async function(req,res){if(req.method!=='GET')return res.status(405).json({error:'Método no permitido.'});if(!authorized(req))return res.status(401).json({error:'Sesión no válida.'});return res.status(200).json({ok:true,email:process.env.PITLANE_ADMIN_EMAIL||'admin@pitlane.com.ar'});};
