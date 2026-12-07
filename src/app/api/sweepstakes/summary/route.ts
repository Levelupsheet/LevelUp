// No public legacy leaderboard or user identities; history remains in the database.
export async function GET(){return Response.json({ok:true,enabled:false,current:null,campaigns:[],user:null,destination:'https://www.sheethole.net/sweepstakes.html'});}
