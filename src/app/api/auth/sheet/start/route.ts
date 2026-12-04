import {createHash,randomBytes} from 'node:crypto';
import {NextResponse} from 'next/server';
import {sheetConfig,SHEET_FLOW,sheetFlowOptions} from '@/lib/auth/sheet';

export async function GET(req:Request){
  const config=sheetConfig();
  if(!config)return NextResponse.redirect(new URL('/api/auth/google/start',req.url));
  // Re-establish from the central identity even if a local session exists:
  // the browser may have switched the Google account in SheeT ID.
  const state=randomBytes(32).toString('base64url'), verifier=randomBytes(32).toString('base64url');
  const challenge=createHash('sha256').update(verifier).digest('base64url');
  const url=config.broker+'/api/auth/sheet/authorize?'+new URLSearchParams({app:'cheat',state,challenge});
  const response=NextResponse.redirect(url);
  response.cookies.set(SHEET_FLOW,state+'.'+verifier,sheetFlowOptions);
  response.headers.set('Cache-Control','no-store');
  response.headers.set('Referrer-Policy','no-referrer');
  return response;
}
