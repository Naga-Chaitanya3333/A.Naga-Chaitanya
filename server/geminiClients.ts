import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response, NextFunction } from 'express';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BOOTSTRAP_ADMIN_EMAIL = 'akhilnag87@gmail.com';

let firebaseProjectId = '';
let firebaseDbId = '(default)';
try {
  const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    firebaseProjectId = raw.projectId || '';
    if (raw.firestoreDatabaseId) {
      firebaseDbId = raw.firestoreDatabaseId;
    }
  }
} catch {
  firebaseProjectId = '';
  firebaseDbId = '(default)';
}

export const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

export function isFirebaseConfigured(): boolean {
  return Boolean(adminApp && firebaseProjectId);
}

export function isAiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export async function isVerifiedServerAdmin(uid: string, email: string, idToken: string): Promise<boolean> {
  if (email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  if (!firebaseProjectId) return false;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}/databases/${encodeURIComponent(firebaseDbId)}/documents/admins/${encodeURIComponent(uid)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

export async function verifyFirebaseTokenString(token: string): Promise<AuthenticatedUser> {
  if (!adminApp) {
    throw new Error('Authentication service is not initialized.');
  }
  if (!token || token.length > 4096) {
    throw new Error('Invalid authentication token.');
  }
  const decoded = await getAuth(adminApp).verifyIdToken(token);
  if (!decoded.email_verified) {
    throw new Error('Verified email address required.');
  }
  return {
    uid: decoded.uid,
    email: decoded.email || '',
    emailVerified: Boolean(decoded.email_verified),
  };
}

export async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!adminApp) {
    return res.status(503).json({ error: 'Authentication service is not initialized.' });
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing Bearer authentication token.' });
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    req.authUser = await verifyFirebaseTokenString(token);
    return next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Authentication token verification failed.';
    const status = msg.includes('Verified email') ? 403 : 401;
    return res.status(status).json({ error: msg });
  }
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const uid = (req as AuthenticatedRequest).authUser?.uid || req.ip || 'anon';
    const key = `${req.path}:${uid}`;
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (now > v.resetAt) rateBuckets.delete(k);
      }
    }
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Please wait briefly before making another AI request.',
      });
    }
    bucket.count += 1;
    return next();
  };
}

// Per-user server-side interaction ownership tracking for stateful chaining & Deep Research polling
const ownedInteractions = new Map<string, Set<string>>();

export function claimInteraction(uid: string, interactionId?: string) {
  if (!uid || !interactionId) return;
  let set = ownedInteractions.get(uid);
  if (!set) {
    set = new Set<string>();
    ownedInteractions.set(uid, set);
  }
  set.add(interactionId);
  if (set.size > 200) {
    const first = set.values().next().value;
    if (first) set.delete(first);
  }
}

export function ownsInteraction(uid: string, interactionId: string): boolean {
  const set = ownedInteractions.get(uid);
  return Boolean(set && set.has(interactionId));
}

export interface GeminiClients {
  ai: GoogleGenAI;
  decisionsAi: GoogleGenAI;
  liveAi: GoogleGenAI;
  audioAi: GoogleGenAI;
}

let cachedApiKey = '';
let sharedAi: GoogleGenAI | null = null;
let sharedDecisionsAi: GoogleGenAI | null = null;
let sharedLiveAi: GoogleGenAI | null = null;
let sharedAudioAi: GoogleGenAI | null = null;

export function getGeminiClients(): GeminiClients | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (
    apiKey !== cachedApiKey ||
    !sharedAi ||
    !sharedDecisionsAi ||
    !sharedLiveAi ||
    !sharedAudioAi
  ) {
    cachedApiKey = apiKey;
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    sharedDecisionsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    sharedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    sharedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return {
    ai: sharedAi,
    decisionsAi: sharedDecisionsAi,
    liveAi: sharedLiveAi,
    audioAi: sharedAudioAi,
  };
}

export const MEDICAL_SAFETY_SYSTEM_INSTRUCTION = `You are the LIFE LINK AI Platform Assistant for India.
STRICT SAFETY AND ACCURACY RULES:
1. You are NOT a doctor or medical professional. Never diagnose medical conditions, never prescribe treatments, and never recommend clinical transfusion decisions.
2. Never determine blood transfusion compatibility or clinical crossmatching—always state that compatibility, blood components, and donor eligibility must be verified by qualified doctors and licensed blood bank staff.
3. Never invent, fabricate, or claim knowledge of real-time donor availability, phone numbers, or hospital blood stock unless explicitly provided in the verified context.
4. Clearly distinguish AI-generated platform guidance from verified hospital/blood bank facts.
5. For medical emergencies, direct the user immediately to their treating hospital, licensed blood bank, or Indian emergency services (108 / 112).
6. Keep responses clear, empathetic, concise, and helpful for patients, families, donors, and hospital coordinators in India.`;

export function mapGeminiError(err: unknown, fallbackMessage: string): { status: number; error: string } {
  const raw = err instanceof Error ? err.message : fallbackMessage;
  if (raw.includes('API_KEY_INVALID') || raw.includes('400')) {
    if (raw.includes('API_KEY_INVALID')) {
      return { status: 400, error: 'Gemini API key is invalid or unauthorized. Please verify the key in Settings > Secrets.' };
    }
    return { status: 400, error: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return { status: 403, error: 'Permission denied for this Gemini model. Please check your configured API key permissions.' };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, error: 'Gemini rate or quota limit reached. Please wait briefly before retrying.' };
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return { status: 404, error: `Requested Gemini model or session was not found (${raw}).` };
  }
  return { status: 502, error: raw || fallbackMessage };
}
