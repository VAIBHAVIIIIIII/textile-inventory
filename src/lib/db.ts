import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

// Hosted recruiter/feedback demos share a fictional database. Do not let a
// visitor change the sample records, users, or the network printer settings.
// The real shop and local installations leave this flag unset.
const portfolioDemo = process.env.ROLLCALL_FEEDBACK_MODE === "1";
const readOperations = new Set([
  "findUnique", "findUniqueOrThrow", "findFirst", "findFirstOrThrow",
  "findMany", "count", "aggregate", "groupBy", "$queryRaw",
]);

function createClient(): PrismaClient {
  const client = new PrismaClient();
  if (!portfolioDemo) return client;
  // The existing app uses the same Prisma model/transaction interfaces. A query
  // extension preserves them and intercepts writes, including in transactions.
  return client.$extends({
    query: {
      async $allOperations({ model, operation, args, query }) {
        // The login's PIN-attempt bookkeeping is the only permitted write.
        // Do not persist lockouts in a shared public demo account.
        if (model === "User" && operation === "update") {
          const data = (args as { data?: Record<string, unknown> }).data ?? {};
          if (Object.keys(data).length && Object.keys(data).every((k) => k === "failedTries" || k === "lockedUntil")) {
            return client.user.findUniqueOrThrow({ where: (args as { where: { id: number } }).where });
          }
        }
        if (!readOperations.has(operation)) {
          throw new Error("This is a read-only portfolio demo. Changes to sample records are disabled.");
        }
        return query(args);
      },
    },
  }) as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type Tx = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends"
>;
