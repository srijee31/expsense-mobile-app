import { getApiBaseUrl } from "@/constants/oauth";
import type { BackupData } from "@/lib/backup-domain";
import { getGoogleIdentity } from "@/lib/google-sign-in";

export type { BackupData } from "@/lib/backup-domain";
export { hasUserData, mergeBackupData, normalizeBackupData } from "@/lib/backup-domain";

export type RemoteBackup = {
  data: BackupData;
  revision: number;
  updatedAt: string;
  email?: string | null;
};

type BackupReply = { backup: RemoteBackup | null };

function endpoint(): string {
  const base = getApiBaseUrl().replace(/\/$/, "");
  if (!base) throw new Error("Cloud backup server is not configured for this app build.");
  return `${base}/api/google/backup`;
}

async function request(token: string, init?: RequestInit): Promise<BackupReply> {
  const response = await fetch(endpoint(), {
    ...init,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 409) {
      const conflict = new Error("Your cloud backup changed on another device. Sign in again to merge the latest copy.");
      Object.assign(conflict, { backup: payload.backup, conflict: true });
      throw conflict;
    }
    throw new Error(typeof payload.error === "string" ? payload.error : "Could not reach cloud backup.");
  }
  return payload as BackupReply;
}

export async function fetchGoogleBackup(token: string): Promise<RemoteBackup | null> {
  const reply = await request(token);
  return reply.backup;
}

export async function saveGoogleBackup(
  token: string,
  data: BackupData,
  expectedRevision: number,
): Promise<RemoteBackup> {
  const reply = await request(token, {
    method: "PUT",
    body: JSON.stringify({ data, expectedRevision }),
  });
  if (!reply.backup) throw new Error("Cloud backup did not return a saved copy.");
  return reply.backup;
}

export async function googleIdentity(interactive: boolean) {
  return getGoogleIdentity(interactive);
}
