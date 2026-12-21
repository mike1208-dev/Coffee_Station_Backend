import argon2 from "argon2";

// Hashes a password with argon2id. Only the hash is saved, never the password.
export const hashPassword = (password: string): Promise<string> =>
  argon2.hash(password, { type: argon2.argon2id });

// True when the password matches the saved hash.
export const verifyPassword = (
  hash: string,
  password: string,
): Promise<boolean> => argon2.verify(hash, password);
