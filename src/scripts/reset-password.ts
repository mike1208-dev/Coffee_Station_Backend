// Sets a new password for a user: npm run user:reset-password -- <username>
// Asks for the new password twice, without showing it. Every old login of
// that user ends.
import { AppError } from "../common/app-error.js";
import { prisma } from "../config/prisma.js";
import {
  passwordSchema,
  usernameSchema,
} from "../modules/users/users.schema.js";
import { resetPassword } from "../modules/users/users.service.js";
import { askHidden } from "./prompt.js";

const messagesOf = (issues: { message: string }[]) =>
  issues.map((issue) => issue.message).join("\n");

const main = async () => {
  const input = process.argv[2];
  if (!input) {
    throw new AppError(1, "Usage: npm run user:reset-password -- <username>");
  }
  const checked = usernameSchema.safeParse(input);
  if (!checked.success) {
    throw new AppError(400, messagesOf(checked.error.issues));
  }
  const username = checked.data;
  // Check the user now, before the password is typed.
  if (!(await prisma.user.findUnique({ where: { username } }))) {
    throw new AppError(404, "No user with this username");
  }

  const password = await askHidden("New password: ");
  const passwordAgain = await askHidden("New password again: ");
  if (password !== passwordAgain) {
    throw new AppError(1, "The passwords do not match");
  }
  const newPassword = passwordSchema.safeParse(password);
  if (!newPassword.success) {
    // Zod messages name the field, never the typed value.
    throw new AppError(400, messagesOf(newPassword.error.issues));
  }

  const user = await resetPassword(username, newPassword.data);
  console.log(`New password set for "${user.username}". Old logins ended.`);
};

main()
  .catch((error: unknown) => {
    console.error(error instanceof AppError ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
