// Creates the admin: npm run user:create -- <username>
// Asks for the phone and for the password twice, without showing the password.
import { createInterface } from "node:readline/promises";
import { AppError } from "../common/app-error.js";
import { prisma } from "../config/prisma.js";
import {
  createUserSchema,
  usernameSchema,
} from "../modules/users/users.schema.js";
import { adminExists, createAdmin } from "../modules/users/users.service.js";

const ENTER = ["\r", "\n"];
const CTRL_C = "\u0003";
const BACKSPACE = ["\u007f", "\b"];

const ask = async (question: string): Promise<string> => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
};

// Reads one line without showing what is typed.
const askHidden = (question: string): Promise<string> =>
  new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      reject(new AppError(1, "Run this script in a terminal"));
      return;
    }

    let chars: string[] = [];

    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (ENTER.includes(char)) {
          finish();
          resolve(chars.join(""));
          return;
        }
        if (char === CTRL_C) {
          finish();
          reject(new AppError(1, "Cancelled"));
          return;
        }
        if (BACKSPACE.includes(char)) {
          chars = chars.slice(0, -1);
        } else if (char >= " ") {
          chars.push(char);
        }
      }
    };

    stdout.write(question);
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });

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
