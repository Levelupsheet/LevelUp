import { PrismaClient } from '@prisma/client';
import { getSessionUser } from '@/lib/auth/session';
type Access = { enabled: boolean; unlocked: boolean; cost: number; balance: number | null; signedIn: boolean };
let ledger: PrismaClient | undefined;
function client() {
  const url=process.env.UNIVERSE_CHEAT_SP_DATABASE_URL;
  if(process.env.CHEAT_SP_ENABLED!=='1'||!url)return null;
  return ledger ??= new PrismaClient({datasources:{db:{url}}});
}
async function identity() {
  const user=await getSessionUser();
  return user?.id?.startsWith('google:')&&user.id.length>7?user.id.slice(7):null;
}
export async function fullTestPoints(bankKey:string, unlock=false):Promise<Access> {
  const subject=await identity(), db=client();
  if(!subject||!db)return {enabled:false,unlocked:false,cost:3000,balance:null,signedIn:!!subject};
  try {
    const [result]=await db.$queryRaw<Array<{data:Access}>>`SELECT universe.cheat_full_test_access(${subject},${bankKey},${unlock}) AS data`;
    return {...result.data,signedIn:true};
  } catch (error) {
    if(unlock)throw new Error('SP wallet is temporarily unavailable; no new unlock is confirmed.');
    return {enabled:false,unlocked:false,cost:3000,balance:null,signedIn:true};
  }
}

