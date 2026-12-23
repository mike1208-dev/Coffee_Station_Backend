// Creates the admin: npm run user:create -- <username>
// Asks for the phone and for the password twice, without showing the password.
import { AppError } from "../common/app-error.js";
import { prisma } from "../config/prisma.js";
import {
  createUserSchema,
  usernameSchema,
} from "../modules/users/users.schema.js";
import { adminExists, createAdmin } from "../modules/users/users.service.js";
import { ask, askHidden } from "./prompt.js";

const main = async () => {
  const username = process.argv[2];
  if (!username) {
    throw new AppError(1, "Usage: npm run user:create -- <username>");
  }
  if (await adminExists()) {
    throw new AppError(409, "An admin already exists");
  }
  // Check the username now, before the phone and password are typed.
  const checked = usernameSchema.safeParse(username);
  if (!checked.success) {
    throw new AppError(
      400,
      checked.error.issues.map((issue) => issue.message).join("\n"),
    );
  }

  const phone = await ask("Phone: ");
  const password = await askHidden("Password: ");
  const passwordAgain = await askHidden("Password again: ");
  if (password !== passwordAgain) {
    throw new AppError(1, "The passwords do not match");
  }

  const result = createUserSchema.safeParse({ username, phone, password });
  if (!result.success) {
    // Zod messages name the field, never the typed value.
    throw new AppError(
      400,
      result.error.issues.map((issue) => issue.message).join("\n"),
    );
  }

  const admin = await createAdmin(result.data);
  console.log(`Admin "${admin.username}" created.`);
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof AppError ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
