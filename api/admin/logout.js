const {clearCookie}=require('../_lib/auth');
module.exports=async function(req,res){if(req.method!=='POST')return res.status(405).json({error:'Método no permitido.'});clearCookie(res);return res.status(200).json({ok:true});};
