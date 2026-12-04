// Fixed managed origins; never trust proxy Host or a caller-provided return URL.
export function sheetConfig() {
  const callback=process.env.GOOGLE_REDIRECT_URI;
  if(callback==='https://cheat.sheethole.net/api/auth/google/callback')return {origin:'https://cheat.sheethole.net',broker:'https://onda.sheethole.net',internal:'http://127.0.0.1:4321'};
  if(callback==='https://cheat-staging.sheethole.net/api/auth/google/callback')return {origin:'https://cheat-staging.sheethole.net',broker:'https://onda-staging.sheethole.net',internal:'http://127.0.0.1:4311'};
  return null;
}
export const SHEET_FLOW='__Host-cheat-sheet-flow';
export const sheetToken=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
export const sheetFlowOptions={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/',maxAge:600};
