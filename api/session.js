const {validSession,json}=require("./_lib/auth");
module.exports=function(req,res){if(req.method!=="GET")return json(res,405,{error:"Método no permitido"});return json(res,200,{authenticated:validSession(req),configured:Boolean(process.env.ADMIN_PASSWORD&&(process.env.PITLANE_SSO_SECRET||process.env.SESSION_SECRET))});};
