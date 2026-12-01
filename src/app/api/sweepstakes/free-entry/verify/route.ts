import { requireAdminSession } from "@/lib/adminAuth";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { awardRaffleEntries } from "@/lib/raffle";

export async function GET(req: Request) {
  if (!(await requireAdminSession())) return Response.json({error:"Email delivery unavailable"},{status:403});
  const user = await getSessionUser();
  if (!user) return Response.json({error:"Sign-in required"},{status:401});
  const url = new URL(req.url);
  const token = String(url.searchParams.get("token") || "").trim();
  if (!token) {
    return Response.redirect(new URL("/sweepstakes?freeEntry=missing-token", req.url));
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.freeEntrySubmission.findUnique({ where: { verificationToken: token } });
      if (!submission || submission.userId !== user.id) throw new Error("Verification token not found");
      if (submission.verifiedAt) return { status: "already_verified" as const, awarded: 0 };
      if (submission.verificationExpiresAt < new Date()) throw new Error("Verification link expired");
      const awarded = await awardRaffleEntries(tx as any, {
        userId: user.id,
        source: "FREE_ENTRY",
        quantity: 1,
        campaignId: submission.campaignId,
        meta: { submissionId: submission.id, email: submission.normalizedEmail },
        sourceRefType: "FREE_ENTRY_SUBMISSION",
        sourceRefId: submission.id,
        auditKey: `free-entry:${submission.id}`,
      });

      await tx.freeEntrySubmission.update({
        where: { id: submission.id },
        data: { verifiedAt: new Date(), userId: user.id },
      });

      return { status: "verified" as const, awarded: awarded.awarded };
    }) as { status: "verified" | "already_verified"; awarded: number };

    return Response.redirect(new URL(`/sweepstakes?freeEntry=${result.status}&awarded=${result.awarded}`, req.url));
  } catch (error: any) {
    const message = encodeURIComponent(String(error?.message || error));
    return Response.redirect(new URL(`/sweepstakes?freeEntry=error&message=${message}`, req.url));
  }
}
