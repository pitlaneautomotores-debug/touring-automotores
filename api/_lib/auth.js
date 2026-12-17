const crypto = require("node:crypto");
const COOKIE = "pitlane_admin";
const MAX_AGE = 60 * 60 * 8;
function secret(){ return process.env.PITLANE_SSO_SECRET || process.env.SESSION_SECRET || ""; }
function sign(value){ return crypto.createHmac("sha256", secret()).update(value).digest("base64url"); }
function cookieValue(req){
  const raw = req.headers.cookie || "";
  const part = raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(COOKIE+"="));
  return part ? decodeURIComponent(part.slice(COOKIE.length+1)) : "";
}
function validSession(req){
  if(!secret()) return false;
  const token=cookieValue(req), parts=token.split(".");
  if(parts.length!==3) return false;
  const [exp,nonce,mac]=parts;
  if(!/^\d+$/.test(exp) || Number(exp)<Date.now() || Number(exp)>Date.now()+MAX_AGE*1000+60000) return false;
  const expected=sign(exp+"."+nonce);
  const a=Buffer.from(mac), b=Buffer.from(expected);
  return a.length===b.length && crypto.timingSafeEqual(a,b);
}
function issueSession(res){
  const exp=String(Date.now()+MAX_AGE*1000), nonce=crypto.randomBytes(24).toString("base64url");
  const payload=exp+"."+nonce, token=payload+"."+sign(payload);
  res.setHeader("Set-Cookie", COOKIE+"="+encodeURIComponent(token)+"; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age="+MAX_AGE);
}
function clearSession(res){res.setHeader("Set-Cookie",COOKIE+"=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0");}
function json(res,status,data){res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(data));}
module.exports={validSession,issueSession,clearSession,json};
