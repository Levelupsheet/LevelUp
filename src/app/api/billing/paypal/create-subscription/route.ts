import { NextResponse } from 'next/server';
export async function POST() {
 return NextResponse.json({error:'Subscriptions are retired. CheaTSheeT is free to use.'},{status:410});
}
