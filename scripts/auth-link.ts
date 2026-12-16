// Prints a one-time sign-in link for an account, so its owner can choose a password.
// Used for HR's first sign-in (HR creates links for hires in the app):
//   npm run auth:link -- hr@example.com
// The link works once, for 7 days. Earlier unused links for that account stop working.
import "dotenv/config";
import { createPrismaClient } from "../src/lib/db";
import { createSetupToken, SETUP_LINK_DAYS } from "../src/lib/sessions";

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run auth:link -- <email>");
    process.exit(2);
  }
  const db = createPrismaClient();
  try {
    const user = await db.user.findUnique({ where: { email } });
    if (!user) {
      console.error(`No account with the email ${email}. (Run \`npm run db:seed\` for the demo HR account hr@example.com.)`);
      process.exit(1);
    }
    const { token } = await createSetupToken(db, user.id);
    const base = (process.env.APP_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
    console.log(`Sign-in link for ${user.name} <${user.email}> (${user.role}), valid ${SETUP_LINK_DAYS} days, works once:`);
    console.log(`${base}/welcome/${token}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
