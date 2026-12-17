import type { DecodedIdToken } from 'firebase-admin/auth';

const DEFAULT_OWNER_EMAIL = 'araj26828@gmail.com';

function getConfiguredAdminEmails(): string[] {
  const raw = process.env['ADMIN_OWNER_EMAIL'] || DEFAULT_OWNER_EMAIL;
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function getConfiguredAdminUids(): string[] {
  const raw = process.env['ADMIN_OWNER_UID'] || '';
  return raw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
}

export function isOwnerAdminToken(decoded: DecodedIdToken | undefined): boolean {
  if (!decoded) return false;

  const allowedUids = getConfiguredAdminUids();
  if (allowedUids.length > 0 && allowedUids.includes(decoded.uid)) {
    return true;
  }

  const email = (decoded.email || '').trim().toLowerCase();
  if (!email) return false;

  const allowedEmails = getConfiguredAdminEmails();
  return allowedEmails.includes(email);
}

export function isOwnerAdminUserRecord(user: {
  uid: string;
  email: string;
}): boolean {
  const allowedUids = getConfiguredAdminUids();
  if (allowedUids.length > 0 && allowedUids.includes(user.uid)) {
    return true;
  }
  const email = (user.email || '').trim().toLowerCase();
  return Boolean(email) && getConfiguredAdminEmails().includes(email);
}
