import { PrismaClient } from '@prisma/client';
import { defaultScopedMemorySeed, memoryVault } from '../packages/mcp-server/src/memory-store';

export { defaultScopedMemorySeed };

export async function seedMemory(prismaClient?: any) {
  console.log('🌱 Seeding ScopedMemory with default Indian consumer preferences...');
  
  // Seed in-memory vault
  memoryVault.resetToDefaults();
  for (const record of defaultScopedMemorySeed) {
    memoryVault.set(record.key, record);
    console.log(`  - [${record.scope}] ${record.key} -> "${record.value}" (enabled: ${record.isEnabled})`);
  }

  // If PrismaClient is provided and database is reachable, seed Prisma
  if (prismaClient) {
    try {
      for (const record of defaultScopedMemorySeed) {
        await prismaClient.scopedMemory.upsert({
          where: { key: record.key },
          update: record,
          create: record,
        });
      }
      console.log('  -> Synced with Prisma PostgreSQL database successfully.');
    } catch (err: any) {
      console.log(`  -> Note: External PostgreSQL not connected (${err.message.split('\n')[0]}). In-memory Privacy Vault active.`);
    }
  }
  
  console.log('✅ Seeding complete.');
}

async function main() {
  let prisma: PrismaClient | null = null;
  try {
    prisma = new PrismaClient({ log: ['error'] });
  } catch {
    prisma = null;
  }

  try {
    await seedMemory(prisma);
  } catch (error) {
    console.error('Error during seeding:', error);
  } finally {
    if (prisma) {
      await prisma.$disconnect().catch(() => {});
    }
  }
}

if (process.argv[1]?.includes('seed.ts')) {
  main();
}
