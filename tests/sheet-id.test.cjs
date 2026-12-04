const test=require('node:test'),assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs'),Module=require('node:module'),crypto=require('node:crypto');
function load(file,deps={}){
 const name=require.resolve(file),unit=new Module(name);
 unit.require=id=>deps[id]||require(id);
 unit._compile(ts.transpileModule(fs.readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,name);
 return unit.exports;
}
test('SheeT ID exchanges verified subject for the existing CheaTSheeT session',async()=>{
 const old=process.env.GOOGLE_REDIRECT_URI,oldFetch=global.fetch;
 try{
  process.env.GOOGLE_REDIRECT_URI='https://cheat.sheethole.net/api/auth/google/callback';
  const sheet=load('../src/lib/auth/sheet.ts');
  let flow,upserted,calls=0;
  const cookies=new Map();
  const next={NextResponse:{redirect(url){const r=new Response(null,{status:307,headers:{Location:url}});r.cookies={set(name,value){cookies.set(name,value);if(name===sheet.SHEET_FLOW&&value)flow=value;}};return r;}}};
  const start=load('../src/app/api/auth/sheet/start/route.ts',{'next/server':next,'@/lib/auth/sheet':sheet});
  const started=await start.GET(new Request('http://localhost:4322/api/auth/sheet/start'));
  const authorize=new URL(started.headers.get('location')),[state,verifier]=flow.split('.');
  assert.equal(authorize.origin,'https://onda.sheethole.net');
  assert.equal(authorize.searchParams.get('challenge'),crypto.createHash('sha256').update(verifier).digest('base64url'));
  const identity={id:'google:123',email:'test@example.test',name:'Test',picture:null};
  global.fetch=async(url,options)=>{calls++;assert.equal(url,'http://127.0.0.1:4321/api/auth/sheet/exchange');assert.equal(JSON.parse(options.body).verifier,verifier);return Response.json(identity);};
  const callback=load('../src/app/api/auth/sheet/callback/route.ts',{'next/server':next,'next/headers':{cookies:async()=>({get:()=>({value:flow})})},'@/lib/auth/sheet':sheet,'@/lib/auth/session':{AUTH_COOKIE:'levelup_session',createSessionCookie:u=>u.id,makeSessionCookieOptions:()=>({})},'@/app/api/_lib/authUser':{upsertGoogleUser:async u=>{upserted=u;}}});
  const code=crypto.randomBytes(32).toString('base64url');
  await callback.GET(new Request('http://localhost:4322/api/auth/sheet/callback?code='+code+'&state=bad'));
  assert.equal(calls,0);
  const success=await callback.GET(new Request('http://localhost:4322/api/auth/sheet/callback?code='+code+'&state='+state));
  assert.equal(success.headers.get('location'),'https://cheat.sheethole.net/dashboard');
  assert.deepEqual(upserted,identity);
  assert.equal(cookies.get('levelup_session'),'google:123');
 }finally{global.fetch=oldFetch;if(old===undefined)delete process.env.GOOGLE_REDIRECT_URI;else process.env.GOOGLE_REDIRECT_URI=old;}
});
