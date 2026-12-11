import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Express, Request, Response } from "express";
import { and, eq, sql } from "drizzle-orm";

import { expenseBackups } from "../../drizzle/schema";
import type { BackupData } from "../../lib/backup-domain";
import { getDb } from "../db";
import { isBackupData } from "./googleBackupDomain";

const googleJwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

export type BackupRecord = {
  data: unknown;
  revision: number;
  updatedAt: Date | string;
  email: string | null;
};

export type BackupRepository = {
  read: (googleSub: string) => Promise<BackupRecord | null>;
  insert: (googleSub: string, email: string | null, data: BackupData) => Promise<void>;
  updateIfRevision: (googleSub: string, email: string | null, data: BackupData, expectedRevision: number) => Promise<boolean>;
};

export type VerifiedGoogleUser = { sub: string; email: string | null };
type GoogleAuthenticator = (req: Request) => Promise<VerifiedGoogleUser>;

function unavailable() {
  return Object.assign(new Error("Cloud backup is temporarily unavailable"), { status: 503 });
}

function createDrizzleBackupRepository(): BackupRepository {
  return {
    read: async (googleSub) => {
      const db = await getDb();
      if (!db) throw unavailable();
      const [row] = await db.select().from(expenseBackups).where(eq(expenseBackups.googleSub, googleSub)).limit(1);
      return row ? { data: row.data, revision: row.revision, updatedAt: row.updatedAt, email: row.email } : null;
    },
    insert: async (googleSub, email, data) => {
      const db = await getDb();
      if (!db) throw unavailable();
      await db.insert(expenseBackups).values({ googleSub, email, data, revision: 1 });
    },
    updateIfRevision: async (googleSub, email, data, expectedRevision) => {
      const db = await getDb();
      if (!db) throw unavailable();
      const result = await db.update(expenseBackups)
        .set({ email, data, revision: sql`${expenseBackups.revision} + 1` })
        .where(and(eq(expenseBackups.googleSub, googleSub), eq(expenseBackups.revision, expectedRevision)));
      return result[0]?.affectedRows === 1;
    },
  };
}

async function authenticateGoogle(req: Request): Promise<VerifiedGoogleUser> {
  const authorization = req.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) throw Object.assign(new Error("Google ID token is required"), { status: 401 });
  const clientId = process.env.GOOGLE_WEB_CLIENT_ID;
  if (!clientId) throw Object.assign(new Error("Google sign-in is not configured"), { status: 503 });
  try {
    const { payload } = await jwtVerify(match[1], googleJwks, {
      audience: clientId,
      issuer: ["accounts.google.com", "https://accounts.google.com"],
    });
    if (typeof payload.sub !== "string" || !payload.sub || payload.email_verified !== true) {
      throw new Error("Invalid Google identity claims");
    }
    return {
      sub: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
    };
  } catch {
    throw Object.assign(new Error("Google ID token is invalid or expired"), { status: 401 });
  }
}

function sendError(res: Response, error: unknown) {
  const status = error && typeof error === "object" && "status" in error
    ? Number((error as { status: unknown }).status)
    : 500;
  if (status >= 500) console.error("[Google backup] Request failed");
  res.status(status).json({ error: status === 500 ? "Cloud backup request failed" : (error as Error).message });
}

function conflict(res: Response, backup: BackupRecord | null) {
  res.status(409).json({ error: "revision_conflict", backup });
}

export function registerGoogleBackupRoutes(
  app: Express,
  authenticate: GoogleAuthenticator = authenticateGoogle,
  repository: BackupRepository = createDrizzleBackupRepository(),
) {
  app.get("/api/google/backup", async (req, res) => {
    try {
      const user = await authenticate(req);
      res.json({ backup: await repository.read(user.sub) });
    } catch (error) {
      sendError(res, error);
    }
  });

  app.put("/api/google/backup", async (req, res) => {
    try {
      const user = await authenticate(req);
      const { data, expectedRevision } = req.body ?? {};
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !isBackupData(data)) {
        throw Object.assign(new Error("Backup data is invalid"), { status: 400 });
      }
      if (Buffer.byteLength(JSON.stringify(data), "utf8") > MAX_BACKUP_BYTES) {
        throw Object.assign(new Error("Backup is too large"), { status: 413 });
      }

      const current = await repository.read(user.sub);
      if ((current?.revision ?? 0) !== expectedRevision) {
        conflict(res, current);
        return;
      }
      if (!current) {
        try {
          await repository.insert(user.sub, user.email, data);
        } catch (insertError) {
          const latest = await repository.read(user.sub);
          if (!latest) throw insertError;
          conflict(res, latest);
          return;
        }
      } else if (!await repository.updateIfRevision(user.sub, user.email, data, expectedRevision)) {
        conflict(res, await repository.read(user.sub));
        return;
      }
      res.json({ backup: await repository.read(user.sub) });
    } catch (error) {
      sendError(res, error);
    }
  });
}
