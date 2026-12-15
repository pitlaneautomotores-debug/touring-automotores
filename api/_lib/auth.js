const crypto = require('node:crypto');
const COOKIE='pitlane_admin';
const ttl=8*60*60;
function secret(){return process.env.PITLANE_SESSION_SECRET||''}
function sign(payload){return crypto.createHmac('sha256',secret()).update(payload).digest('base64url')}
function cookieOpts(){return 'Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+ttl}
function issue(){const payload=Buffer.from(JSON.stringify({sub:'admin',exp:Math.floor(Date.now()/1000)+ttl})).toString('base64url');return payload+'.'+sign(payload)}
function valid(token){if(!token||!secret())return false;const [p,s]=token.split('.');if(!p||!s)return false;const expected=sign(p);const a=Buffer.from(s),b=Buffer.from(expected);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return false;try{const d=JSON.parse(Buffer.from(p,'base64url').toString());return d.sub==='admin'&&d.exp>Date.now()/1000}catch{return false}}
function getToken(req){const raw=req.headers.cookie||'';const part=raw.split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='));return part?decodeURIComponent(part.slice(COOKIE.length+1)):''}
function setCookie(res,token){res.setHeader('Set-Cookie',COOKIE+'='+encodeURIComponent(token)+'; '+cookieOpts())}
function clearCookie(res){res.setHeader('Set-Cookie',COOKIE+'=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0')}
function authorized(req){return valid(getToken(req))}
module.exports={issue,setCookie,clearCookie,authorized};
