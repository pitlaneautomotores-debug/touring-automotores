const {clearSession,json}=require("./_lib/auth");
module.exports=function(req,res){if(req.method!=="POST")return json(res,405,{error:"Método no permitido"});clearSession(res);return json(res,200,{ok:true});};
