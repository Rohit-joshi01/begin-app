import { eq, getTableColumns } from "drizzle-orm";
import { getDb } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { profiles, users, type NewProfile, type NewUser, type User } from "../../database/schema/index.ts";
import { generateId } from "../../shared/utils/id.utils.ts";
import { sanitizeEmail } from "../../shared/utils/string.utils.ts";

/**
 * Auth repository providing data-access methods for accounts.
 */

const EMAIL_TAKEN = "An account with this email already exists. Please log in.";

// The password hash stays out of every result except findByEmailWithPassword
const { passwordHash: _passwordHash, ...accountColumns } = getTableColumns(users);

export type Account = Omit<User, "passwordHash">;

/**
 * Find an account by its id.
 */
export async function findById(id: string): Promise<Account | null> {
  const [account] = await runQuery(
    getDb().select(accountColumns).from(users).where(eq(users._id, id))
  );
  return account || null;
}

/**
 * Find an account by email address.
 */
export async function findByEmail(email: string): Promise<Account | null> {
  const [account] = await runQuery(
    getDb().select(accountColumns).from(users).where(eq(users.email, sanitizeEmail(email)))
  );
  return account || null;
}

/**
 * Find an account by email, including its password hash. Only for logging in.
 */
export async function findByEmailWithPassword(email: string): Promise<User | null> {
  const [user] = await runQuery(
    getDb().select().from(users).where(eq(users.email, sanitizeEmail(email)))
  );
  return user || null;
}

/**
 * Find the account for a Google sign-in. The Google id is checked first, so a
 * changed email address can't lead to someone else's account.
 */
export async function findByGoogleIdOrEmail(googleId: string, email: string): Promise<Account | null> {
  const [account] = await runQuery(
    getDb().select(accountColumns).from(users).where(eq(users.googleId, googleId))
  );
  return account || findByEmail(email);
}

/**
 * Insert a new account.
 */
export async function create(data: NewUser): Promise<Account> {
  const [account] = await runQuery(
    getDb()
      .insert(users)
      .values({ ...data, email: sanitizeEmail(data.email) })
      .returning(accountColumns),
    EMAIL_TAKEN
  );
  return account;
}

/**
 * Insert a new account together with its profile. Both are saved or neither is,
 * so a failed signup can simply be tried again.
 */
export async function createWithProfile(
  data: NewUser,
  profile: Omit<NewProfile, "userId">
): Promise<Account> {
  const _id = generateId();
  const [[account]] = await runQuery(
    getDb().batch([
      getDb()
        .insert(users)
        .values({ ...data, _id, email: sanitizeEmail(data.email) })
        .returning(accountColumns),
      getDb().insert(profiles).values({ ...profile, userId: _id }),
    ]),
    EMAIL_TAKEN
  );
  return account;
}

/**
 * Update some fields of an account and return the result.
 */
export async function updateById(
  id: string,
  data: Partial<Omit<NewUser, "_id">>
): Promise<Account | null> {
  const updates = data.email === undefined ? data : { ...data, email: sanitizeEmail(data.email) };
  const [account] = await runQuery(
    getDb().update(users).set(updates).where(eq(users._id, id)).returning(accountColumns),
    EMAIL_TAKEN
  );
  return account || null;
}

const authRepository = {
  findById,
  findByEmail,
  findByEmailWithPassword,
  findByGoogleIdOrEmail,
  create,
  createWithProfile,
  updateById,
};

export default authRepository;
