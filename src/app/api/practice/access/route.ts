import { NextResponse } from 'next/server';
import { getActiveContentPools } from '@/lib/activePools';
import { prisma } from '@/lib/prisma';
import { fullTestPoints } from '@/lib/sharedPoints';
import { practiceOwner, purchaseOwnerFilter, hasPracticeAccess, verifiedPracticeCapture } from '@/lib/practiceAccess';
import { getPayPalAccessToken, paypalBaseUrl, appBaseUrl } from '@/lib/paypal';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  try {
    const bankKey=new URL(req.url).searchParams.get('bankKey') || '';
    const bank=(await getActiveContentPools()).find(b=>b.key===bankKey && ['TRAINING','CERTIFICATIONS','TEST_NOW'].includes(b.lane));
    if (!bank) return NextResponse.json({error:'Published bank not found'},{status:404});
    const points=await fullTestPoints(bankKey);
    return NextResponse.json({...points,unlocked:await hasPracticeAccess(bankKey),checkoutEnabled:points.enabled});
  } catch { return NextResponse.json({error:'Could not check full-test access'},{status:500}); }
}
export async function POST(req: Request): Promise<Response> {
  // Checkout is a same-origin operation; ownership never comes from request JSON.
  const origin=req.headers.get('origin');
  if (origin && origin!==new URL(appBaseUrl(req)).origin) return NextResponse.json({error:'Invalid origin'},{status:403});
  try {
    const body=await req.json(); const owner=await practiceOwner(true);
    if (body.action==='capture') {
      const purchase=await prisma.practicePurchase.findFirst({where:{orderId:String(body.orderId || ''),...purchaseOwnerFilter(owner)}});
      if (!purchase) return NextResponse.json({error:'Purchase not found'},{status:404});
      if (purchase.status==='REVOKED') return NextResponse.json({error:'This purchase was refunded or reversed'},{status:409});
      if (purchase.status==='PAID') return NextResponse.json({unlocked:true,bankKey:purchase.bankKey});
      return await prisma.$transaction<Response>(async tx => {
      for (const identity of [...new Set([purchase.ownerHash, owner.userId].filter(Boolean))].sort()) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`practice:${identity}:${purchase.bankKey}`}))`;
      }
      const paid=await tx.practicePurchase.findFirst({where:{bankKey:purchase.bankKey,status:'PAID',...purchaseOwnerFilter(owner)}});
      if (paid) return NextResponse.json({unlocked:true,bankKey:purchase.bankKey});
      const latest=await tx.practicePurchase.findUnique({where:{id:purchase.id}});
      if (latest?.status==='REVOKED') return NextResponse.json({error:'Purchase was refunded or reversed'},{status:409});
      const token=await getPayPalAccessToken();
      const response=await fetch(`${paypalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(purchase.orderId!)}/capture`,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',Prefer:'return=representation','PayPal-Request-Id':`practice-capture-${purchase.id}`}});
      let order=await response.json();
      if (!response.ok) {
        const lookup=await fetch(`${paypalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(purchase.orderId!)}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
        if (!lookup.ok) throw Error('Payment confirmation failed');
        order=await lookup.json();
      }
      if (!verifiedPracticeCapture(order,purchase)) return NextResponse.json({error:'Payment is not completed or does not match this purchase'},{status:409});
      await tx.practicePurchase.updateMany({where:{id:purchase.id,status:'CREATED'},data:{status:'PAID',paidAt:new Date(),captureId:order.purchase_units[0].payments.captures[0].id}});
      const settled=await tx.practicePurchase.findUnique({where:{id:purchase.id}});
      if (settled?.status!=='PAID') return NextResponse.json({error:'Payment access could not be confirmed'},{status:409});
      return NextResponse.json({unlocked:true,bankKey:purchase.bankKey});
      },{timeout:30000});
    }
    if(body.action==='create')return NextResponse.json({error:'Cash checkout is retired. Use SheeT Points instead.'},{status:410});
    if(body.action!=='unlock-sp')return NextResponse.json({error:'Invalid checkout action'},{status:400});
    if(!origin)return NextResponse.json({error:'Same-origin request required'},{status:403});
    const bank=(await getActiveContentPools()).find(b=>b.key===body.bankKey && ['TRAINING','CERTIFICATIONS','TEST_NOW'].includes(b.lane));
    if(!bank)return NextResponse.json({error:'Published bank not found'},{status:404});
    if(await hasPracticeAccess(bank.key))return NextResponse.json({unlocked:true});
    const points=await fullTestPoints(bank.key,true);
    if(!points.signedIn)return NextResponse.json({error:'Sign in to use SheeT Points'},{status:401});
    if(!points.enabled)return NextResponse.json({error:'Shared SP wallet is not available yet'},{status:503});
    if(!points.unlocked)return NextResponse.json({error:'Not enough SP',...points},{status:402});
    return NextResponse.json(points);
  } catch (error) { console.error('Practice checkout failed',error); return NextResponse.json({error:'Could not complete checkout. Please retry; access is granted only after confirmed payment.'},{status:500}); }
}
