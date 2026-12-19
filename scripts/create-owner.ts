/** First login for a fresh database: npm run create-owner -- "Rajesh Patil" 4821 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const [name, pin] = process.argv.slice(2);
if (!name || !/^\d{4,6}$/.test(pin ?? "")) {
  console.error('Usage: npm run create-owner -- "Owner name" 4821   (PIN of 4 to 6 digits)');
  process.exit(1);
}
prisma.user
  .create({ data: { name, role: "OWNER", pinHash: bcrypt.hashSync(pin, 10) } })
  .then((u) => console.log(`Owner login made for ${u.name}. Add everyone else in Settings.`))
  .finally(() => prisma.$disconnect());
