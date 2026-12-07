// Historical records are retained. All new entries/draws are managed by the shared Universe engine.
export async function POST(){return Response.json({ok:false,error:'Legacy sweepstakes is closed to new actions pending historical review.',destination:'https://www.sheethole.net/sweepstakes.html'},{status:410});}
