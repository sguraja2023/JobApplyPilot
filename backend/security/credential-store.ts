import crypto from "node:crypto";

import { prisma } from "@backend/db/prisma";

type CredentialPayload = {
  password: string;
  notes?: string;
};

function encryptionKey() {
  const raw = process.env.CREDENTIAL_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error("CREDENTIAL_ENCRYPTION_KEY is required before credentials can be saved");
  }

  const decoded = Buffer.from(raw, "base64");
  if (decoded.length === 32) {
    return decoded;
  }

  return crypto.createHash("sha256").update(raw).digest();
}

function encrypt(payload: CredentialPayload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString("base64");
}

function decrypt(encryptedPayload: string): CredentialPayload {
  const data = Buffer.from(encryptedPayload, "base64");
  const iv = data.subarray(0, 12);
  const authTag = data.subarray(12, 28);
  const encrypted = data.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8")) as CredentialPayload;
}

export async function saveCredentialReference(input: {
  domain: string;
  username: string;
  password: string;
  allowAccountCreation?: boolean;
}) {
  return prisma.credentialReference.upsert({
    where: {
      domain_username: {
        domain: input.domain.toLowerCase(),
        username: input.username
      }
    },
    create: {
      domain: input.domain.toLowerCase(),
      username: input.username,
      encryptedPayload: encrypt({ password: input.password }),
      allowedAccountCreation: input.allowAccountCreation ?? false
    },
    update: {
      encryptedPayload: encrypt({ password: input.password }),
      allowedAccountCreation: input.allowAccountCreation ?? false
    }
  });
}

export async function getCredentialForDomain(domain: string, username?: string) {
  const credential = await prisma.credentialReference.findFirst({
    where: {
      domain: domain.toLowerCase(),
      ...(username ? { username } : {})
    }
  });

  if (!credential?.encryptedPayload) {
    return undefined;
  }

  return {
    ...credential,
    payload: decrypt(credential.encryptedPayload)
  };
}
