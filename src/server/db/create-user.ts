import { randomBytes } from "node:crypto";
import { hashPassword } from "../auth/password";
import { getHandle } from "./client";
import { type Role, users } from "./schema";

/* npm run user:create -- aigul@example.com "Айгүл С." editor */

const ROLES: Role[] = ["admin", "editor", "author"];
const [email, name, role = "author"] = process.argv.slice(2);

if (!email?.includes("@") || !name || !ROLES.includes(role as Role)) {
  console.error('Пример: npm run user:create -- почта "Имя" author|editor|admin');
  process.exit(1);
}

const password = randomBytes(9).toString("base64url");
const { db, close } = await getHandle();
try {
  const created = await db
    .insert(users)
    .values({
      email: email.trim().toLowerCase(),
      name: name.trim(),
      role: role as Role,
      passwordHash: await hashPassword(password),
    })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (created.length) console.log(`Готово. Пароль (показан один раз): ${password}`);
  else console.log("Сотрудник с такой почтой уже есть.");
} finally {
  await close();
}
