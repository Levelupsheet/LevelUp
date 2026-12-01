import { prisma } from "./prisma";
import { getSessionUser, type SessionUser } from "@/lib/auth/session";

export async function getRequestUserId(_req: Request) {
  const user = await getSessionUser();
  return user?.id ?? null;
}

export async function upsertGoogleUser(sessionUser: SessionUser) {
  const user = await prisma.user.upsert({
    where: { id: sessionUser.id },
    update: {
      email: sessionUser.email,
      displayName: sessionUser.name,
      avatarUrl: sessionUser.picture ?? null,
      authProvider: "GOOGLE",
      authProviderId: sessionUser.id.replace(/^google:/, ""),
      lastActiveAt: new Date(),
    },
    create: {
      id: sessionUser.id,
      email: sessionUser.email,
      displayName: sessionUser.name,
      avatarUrl: sessionUser.picture ?? null,
      authProvider: "GOOGLE",
      authProviderId: sessionUser.id.replace(/^google:/, ""),
      xp: 0,
      lootGrantedUpToLevel: 0,
      rank: "STUDENT",
      lastActiveAt: new Date(),
    },
  });

  await prisma.wallet.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id, tokenBalance: 0 },
  });

  return user;
}
