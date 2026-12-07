import { requireAdminRequest } from '@/app/api/_lib/adminGuard';
import { prisma } from '@/lib/prisma';
import { campaignView } from '@/lib/sweepstakesView';
import { mergeCampaignMeta, upsertSweepstakesCampaignMeta, getSweepstakesCampaignMetaMap } from '@/lib/sweepstakesCampaignMeta';
import { listSweepstakesCampaigns, insertSweepstakesCampaign, updateSweepstakesCampaign } from '@/lib/sweepstakesSql';
import crypto from 'crypto';

function parseDate(v: any, fallback?: Date | null) {
  if (!v) return fallback ?? null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? fallback ?? null : d;
}

function slugify(title: string) {
  const base = String(title || 'sweepstakes').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return `${base || 'sweepstakes'}-${Date.now().toString().slice(-6)}`;
}

function newId() {
  return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `sw_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function GET() {
  const guard = await requireAdminRequest();
  if (!guard.ok) return guard.response;
  try {
    const rows = await listSweepstakesCampaigns(prisma).catch(() => []);
    const metaMap = await getSweepstakesCampaignMetaMap();
    const campaigns = await Promise.all((rows || []).map((row: any) => campaignView(mergeCampaignMeta(row, metaMap.get(String(row.id))))));
    const current = campaigns.find((c: any) => c?.isLive && c?.status === 'ACTIVE') || campaigns[0] || null;
    return Response.json({ ok: true, campaign: current, campaigns });
  } catch (error: any) {
    return Response.json({ ok: false, error: 'Failed to load campaign', detail: String(error?.message || error) }, { status: 500 });
  }
}

export async function POST(){const guard=await requireAdminRequest();if(!guard.ok)return guard.response;return Response.json({ok:false,error:'Legacy campaigns are read-only; use the shared Universe administration.'},{status:410});}
