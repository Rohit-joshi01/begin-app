import { randomBytes, randomInt } from "node:crypto";

/**
 * Generates 24-character hex ids in the same format as MongoDB ObjectIds:
 * creation time, a random part for this process, then a counter.
 *
 * Existing ids, links and login tokens keep working, and sorting by id still
 * puts records in the order they were created, which People paging relies on.
 */

const processPart = randomBytes(5).toString("hex");
let counter = randomInt(0x800000);

const toHex = (value: number, length: number): string => value.toString(16).padStart(length, "0");

export const generateId = (): string => {
  const seconds = Math.floor(Date.now() / 1000);
  counter = (counter + 1) % 0x1000000;
  return toHex(seconds, 8) + processPart + toHex(counter, 6);
};

export const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{24}$/i.test(value);
