const batchSize = 100;

async function main() {
  const actorId = process.env.MIGRATION_ADMIN_USER_ID;
  if (!actorId) throw new Error("Set MIGRATION_ADMIN_USER_ID to an existing Super Admin user ID.");
  const [{ migrateBlobProofToR2 }, { prisma, withExplicitRlsTransaction }] = await Promise.all([
    import("../src/lib/storage.ts"),
    import("../src/lib/prisma.ts"),
  ]);

  let cursor: string | undefined;
  let copied = 0;
  let alreadyPresent = 0;
  let processed = 0;

  try {
    while (true) {
      const proofs = await withExplicitRlsTransaction({ actorId }, async tx => {
        const [authorization] = await tx.$queryRaw<Array<{ allowed: boolean }>>`
          SELECT tiket_security.is_super_admin() AS allowed
        `;
        if (!authorization?.allowed) throw new Error("The migration account must be a Super Admin.");
        return tx.paymentProof.findMany({
          ...(cursor ? { where: { id: { gt: cursor } } } : {}),
          select: { id: true, objectKey: true, contentType: true, sizeBytes: true, sha256: true },
          orderBy: { id: "asc" },
          take: batchSize,
        });
      });

      if (!proofs.length) break;
      for (const proof of proofs) {
        const result = await migrateBlobProofToR2(proof);
        if (result === "copied") copied += 1;
        else alreadyPresent += 1;
      }

      processed += proofs.length;
      cursor = proofs[proofs.length - 1]!.id;
      console.info(`Verified ${processed} payment proof objects (${copied} copied, ${alreadyPresent} already present).`);
    }

    console.info(`Migration complete: ${copied} copied, ${alreadyPresent} already present.`);
  } finally {
    await prisma.$disconnect();
  }
}

await main();

export {};
