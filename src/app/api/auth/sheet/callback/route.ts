import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {sheetConfig,SHEET_FLOW,sheetFlowOptions,sheetToken} from '@/lib/auth/sheet';
import {AUTH_COOKIE,createSessionCookie,makeSessionCookieOptions,type SessionUser} from '@/lib/auth/session';
import {upsertGoogleUser} from '@/app/api/_lib/authUser';

export async function GET(req:Request){
  const config=sheetConfig();
  if(!config)return Response.json({error:'SheeT ID unavailable'},{status:503});
  const fail=()=>{const res=NextResponse.redirect(config.origin+'/dashboard?authError=sheet_login_failed');res.cookies.set(SHEET_FLOW,'',{...sheetFlowOptions,maxAge:0});res.headers.set('Cache-Control','no-store');res.headers.set('Referrer-Policy','no-referrer');return res;};
  const store=await cookies(), [state,verifier]=(store.get(SHEET_FLOW)?.value||'').split('.');
  const url=new URL(req.url), code=url.searchParams.get('code');
  if(!sheetToken(state)||!sheetToken(verifier)||!sheetToken(code)||url.searchParams.get('state')!==state)return fail();
  try{
    const upstream=await fetch(config.internal+'/api/auth/sheet/exchange',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({app:'cheat',code,verifier}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(6000)});
    if(!upstream.ok)return fail();
    const identity=await upstream.json();
    if(typeof identity.id!=='string'||!/^google:[A-Za-z0-9_-]{1,255}$/.test(identity.id)||typeof identity.email!=='string'||!identity.email||identity.email.length>320||typeof identity.name!=='string')return fail();
    const user:SessionUser={id:identity.id,email:identity.email,name:identity.name,picture:typeof identity.picture==='string'&&identity.picture.startsWith('https://')?identity.picture:null};
    await upsertGoogleUser(user);
    const response=NextResponse.redirect(config.origin+'/dashboard');
    response.cookies.set(SHEET_FLOW,'',{...sheetFlowOptions,maxAge:0});
    response.cookies.set(AUTH_COOKIE,createSessionCookie(user),makeSessionCookieOptions());
    response.headers.set('Cache-Control','no-store');response.headers.set('Referrer-Policy','no-referrer');
    return response;
  }catch{return fail();}
}
