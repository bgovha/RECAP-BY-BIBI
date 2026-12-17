// Generates an unambiguous high-entropy student access code like "RB-7K4M-9P2X"
// Alphabet excludes confusing characters (0, O, 1, I, L)
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateAccessCode(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `RB-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export function normalizeAccessCode(input: string): string {
  return input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function makeAccessCodeHint(code: string): string {
  const clean = normalizeAccessCode(code);
  if (clean.length < 4) return 'Active';
  return `RB-••••-${clean.slice(-4)}`;
}

export async function hashAccessCode(code: string): Promise<string> {
  const normalized = normalizeAccessCode(code);
  const data = new TextEncoder().encode(`recap-by-bibi:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function deriveForumBadgeId(codeHash: string): Promise<string> {
  const data = new TextEncoder().encode(`forum-badge:${codeHash.trim().toLowerCase()}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
