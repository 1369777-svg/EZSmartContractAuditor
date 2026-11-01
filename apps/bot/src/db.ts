import postgres from "postgres";

const DATABASE_URL = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/postgres";

const sql = postgres(DATABASE_URL, { ssl: "require", max: 5 });

export type User = {
  id: string;
  telegram_id: number;
  username: string | null;
  credits: number;
  plan: "free" | "starter" | "pro";
  daily_count: number;
  daily_reset_at: string;
};

export async function getOrCreateUser(
  telegramId: number,
  username: string | null,
): Promise<User> {
  const existing = await sql<User[]>`
    SELECT * FROM users WHERE telegram_id = ${telegramId} LIMIT 1
  `;
  if (existing.length > 0) return existing[0];

  const created = await sql<User[]>`
    INSERT INTO users (telegram_id, username, credits)
    VALUES (${telegramId}, ${username}, 1)
    RETURNING *
  `;
  return created[0];
}

export async function consumeCredit(userId: string): Promise<void> {
  await sql`SELECT consume_credit(${userId}::uuid)`;
}

export async function refundCredit(userId: string, amount: number): Promise<void> {
  await sql`SELECT refund_credit(${userId}::uuid, ${amount}::int)`;
}

export async function addCredits(
  userId: string,
  amount: number,
  plan?: "starter" | "pro",
): Promise<void> {
  await sql`SELECT add_credits(${userId}::uuid, ${amount}::int, ${plan ?? null}::text)`;
}
