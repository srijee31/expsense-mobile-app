import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { registerGoogleBackupRoutes, type BackupRecord, type BackupRepository } from "../server/_core/googleBackup";

const suiteId = `vitest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const ownerToken = `owner-${suiteId}`;
const otherToken = `other-${suiteId}`;
let server: Server;
let baseUrl = "";

const sampleData = {
  expenses: [{ id: "record-1", date: "2026-12-12", category: "Food", amount: 125, createdAt: 1 }],
  incomes: { "2026-12": 5000 },
  categories: ["Food"],
};

const backups = new Map<string, BackupRecord>();
const repository: BackupRepository = {
  read: async (googleSub) => backups.get(googleSub) ?? null,
  insert: async (googleSub, email, data) => {
    if (backups.has(googleSub)) throw new Error("duplicate backup");
    backups.set(googleSub, { data, revision: 1, updatedAt: new Date(), email });
  },
  updateIfRevision: async (googleSub, email, data, expectedRevision) => {
    const current = backups.get(googleSub);
    if (!current || current.revision !== expectedRevision) return false;
    backups.set(googleSub, { data, revision: current.revision + 1, updatedAt: new Date(), email });
    return true;
  },
};

async function send(token: string, method = "GET", body?: unknown) {
  return fetch(`${baseUrl}/api/google/backup`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

describe("Google backup HTTP routes", () => {
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    registerGoogleBackupRoutes(app, async (req) => {
      const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
      if (!token?.startsWith("owner-") && !token?.startsWith("other-")) {
        throw Object.assign(new Error("Google ID token is required"), { status: 401 });
      }
      return { sub: `test-${token}`, email: `${token}@example.test` };
    }, repository);
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once("listening", resolve));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server?.listening) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });

  it("isolates records by verified identity and preserves data on a stale revision", async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/google/backup`);
    expect(unauthenticated.status).toBe(401);

    const before = await send(ownerToken);
    expect(before.status).toBe(200);
    expect((await before.json()).backup).toBeNull();

    const saved = await send(ownerToken, "PUT", { data: sampleData, expectedRevision: 0 });
    expect(saved.status).toBe(200);
    expect((await saved.json()).backup.revision).toBe(1);

    const other = await send(otherToken);
    expect(other.status).toBe(200);
    expect((await other.json()).backup).toBeNull();

    const stale = await send(ownerToken, "PUT", {
      data: { ...sampleData, expenses: [{ ...sampleData.expenses[0], amount: 999 }] },
      expectedRevision: 0,
    });
    expect(stale.status).toBe(409);
    expect((await stale.json()).backup.revision).toBe(1);

    const after = await send(ownerToken);
    expect((await after.json()).backup.data.expenses[0].amount).toBe(125);
  });

  it("rejects malformed records without writing a backup", async () => {
    const response = await send(ownerToken, "PUT", {
      data: { ...sampleData, expenses: [{ ...sampleData.expenses[0], amount: -1 }] },
      expectedRevision: 0,
    });
    expect(response.status).toBe(400);
  });
});
