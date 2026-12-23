// Questions in the terminal for the admin scripts.
import { createInterface } from "node:readline/promises";
import { AppError } from "../common/app-error.js";

const ENTER = ["\r", "\n"];
const CTRL_C = "\u0003";
const BACKSPACE = ["\u007f", "\b"];

export const ask = async (question: string): Promise<string> => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
};

// Reads one line without showing what is typed.
export const askHidden = (question: string): Promise<string> =>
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
