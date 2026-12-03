const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const Module = require('node:module');
const crypto = require('node:crypto');
function load(file, deps) {
 const name=require.resolve(file), unit=new Module(name);
 unit.require=id=>deps[id] || require(id);
 unit._compile(ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,name);
 return unit.exports;
}
test('Google auth uses canonical HTTPS callback and PKCE behind proxy', async()=>{
 const previous={...process.env};
 try {
  Object.assign(process.env,{NODE_ENV:'production',GOOGLE_CLIENT_ID:'fixture',GOOGLE_CLIENT_SECRET:'fixture',GOOGLE_REDIRECT_URI:'https://cheat.sheethole.net/api/auth/google/callback'});
  const google=load('../src/lib/auth/google.ts',{});
  let saved;
  const next={NextResponse:{redirect:(url)=>new Response(null,{status:307,headers:{Location:url}})}};
  const start=load('../src/app/api/auth/google/start/route.ts',{'next/server':next,'@/lib/auth/google':google,'@/lib/auth/session':{setOauthStateCookie:async v=>{saved=v}}});
  const response=await start.GET(new Request('http://localhost:4322/api/auth/google/start'));
  const url=new URL(response.headers.get('location')), [state,verifier]=saved.split('.');
  assert.equal(url.searchParams.get('redirect_uri'),process.env.GOOGLE_REDIRECT_URI);
  assert.equal(url.searchParams.get('state'),state);
  assert.equal(url.searchParams.get('code_challenge'),crypto.createHash('sha256').update(verifier).digest('base64url'));
  assert.equal(url.searchParams.get('code_challenge_method'),'S256');
  assert.equal(url.searchParams.get('access_type'),'online');
  let calls=0, cleared=0;
  const callback=load('../src/app/api/auth/google/callback/route.ts',{'next/server':next,'@/lib/auth/google':{...google,exchangeCodeForTokens:async()=>{calls++;throw Error()}},'@/lib/auth/session':{readOauthStateCookie:async()=>saved,clearOauthStateCookie:async()=>{cleared++}},'@/app/api/_lib/authUser':{}});
  const rejected=await callback.GET(new Request('http://localhost:4322/api/auth/google/callback?code=fixture&state=wrong'));
  assert.equal(calls,0);assert.equal(cleared,1);assert.equal(new URL(rejected.headers.get('location')).origin,'https://cheat.sheethole.net');
  delete process.env.GOOGLE_REDIRECT_URI;
  assert.equal((await start.GET(new Request('http://localhost:4322/api/auth/google/start'))).status,503);
 } finally {for(const key of Object.keys(process.env))if(!(key in previous))delete process.env[key];Object.assign(process.env,previous);}
});
