import { auth } from '../firebase';
import { AppLanguage } from '../types/models';

async function getAuthHeader(isJson = true): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to use AI assistance.');
  }
  const token = await user.getIdToken();
  return {
    ...(isJson ? { 'Content-Type': 'application/json' } : {}),
    Authorization: `Bearer ${token}`,
  };
}

export async function getLiveWsUrl(
  endpoint: '/api/ws/live' | '/api/ws/translate' | '/api/ws/transcribe',
  queryParams: Record<string, string> = {}
): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to connect a live voice session.');
  }
  const token = await user.getIdToken();
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const params = new URLSearchParams({ ...queryParams, token });
  return `${proto}//${window.location.host}${endpoint}?${params.toString()}`;
}

export interface AISearchParseResult {
  filters: {
    bloodGroup: string;
    state: string;
    district: string;
    city: string;
    urgency: string;
  };
  guidance: string;
  disclaimer: string;
}

export async function parseNaturalLanguageSearch(
  query: string,
  language: AppLanguage
): Promise<AISearchParseResult> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/search-parse', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, language }),
  });
  const data = (await resp.json()) as AISearchParseResult & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'AI search parsing failed.');
  }
  return data;
}

export async function askGeminiAssistant(params: {
  prompt: string;
  mode: 'request_guide' | 'support' | 'translate';
  language: AppLanguage | string;
  context?: string;
}): Promise<{ reply: string; disclaimer: string }> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/assistant', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as { reply?: string; disclaimer?: string; error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'AI assistant request failed.');
  }
  return {
    reply: data.reply || '',
    disclaimer: data.disclaimer || '',
  };
}

export type ChatModelOption =
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen';

export interface GroundedPlaceLink {
  name?: string;
  url: string;
  reviewSnippets?: unknown[];
}

export interface ChatTurnResponse {
  interactionId?: string;
  model: string;
  reply: string;
  thoughts: string[];
  places: GroundedPlaceLink[];
  citations: Array<{ title?: string; url: string }>;
  disclaimer: string;
}

export async function sendGeminiChat(params: {
  message: string;
  model: ChatModelOption;
  language: string;
  mode?: 'support' | 'request_guide' | 'hospital_ops';
  useMapsGrounding?: boolean;
  latitude?: number;
  longitude?: number;
  thinkingLevel?: '' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh';
  previousInteractionId?: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<ChatTurnResponse> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as ChatTurnResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to get Gemini chat response.');
  }
  return data;
}

export interface DecisionsTriageResponse {
  answers: {
    has_hospital_and_units?: { type: 'noul'; noul: number; confidence: number };
    immediate_emergency_signal?: { type: 'noul'; noul: number; confidence: number };
    coordination_route?: {
      type: 'choice';
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    };
    triage_priority_score?: {
      type: 'score';
      score: number;
      confidence: number;
      probabilities: Record<string, number>;
      legend: Record<string, string>;
    };
  };
  rubricCriteria: string[];
  disclaimer: string;
}

export async function evaluateRequestDecision(params: {
  scenarioText?: string;
  requestData?: Record<string, unknown>;
}): Promise<DecisionsTriageResponse> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/decide', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as DecisionsTriageResponse & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Decisions API triage failed.');
  }
  return data;
}

export interface SemanticMatchResult {
  model: string;
  ranked: Array<{
    id: string;
    similarity: number;
    matchPercent: number;
  }>;
}

export async function runSemanticMatch(params: {
  queryText?: string;
  mediaBase64?: string;
  mediaMimeType?: string;
  candidates: Array<{ id: string; text: string }>;
}): Promise<SemanticMatchResult> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/semantic-match', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as SemanticMatchResult & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Semantic matching failed.');
  }
  return data;
}

export async function analyzeUploadedDocument(params: {
  fileData: string;
  mimeType: string;
  fileName: string;
  task: 'summarize' | 'extract' | 'qa';
  question?: string;
}): Promise<{
  analysis: string;
  fileName: string;
  mimeType: string;
  disclaimer: string;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/analyze-doc', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as {
    analysis?: string;
    fileName?: string;
    mimeType?: string;
    disclaimer?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Document analysis failed.');
  }
  return {
    analysis: data.analysis || '',
    fileName: data.fileName || params.fileName,
    mimeType: data.mimeType || params.mimeType,
    disclaimer: data.disclaimer || '',
  };
}

export async function transcribeUploadedAudio(params: {
  audioData: string;
  mimeType: string;
  prompt?: string;
}): Promise<{ transcript: string; model: string }> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/transcribe', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as { transcript?: string; model?: string; error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Audio transcription failed.');
  }
  return {
    transcript: data.transcript || '',
    model: data.model || 'gemini-3.5-transcribe',
  };
}

export async function generateEditableSvgPoster(params: {
  prompt: string;
}): Promise<{
  mode: 'svg_layers';
  svgMarkup?: string;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/svg-studio', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as {
    mode?: 'svg_layers';
    svgMarkup?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'SVG studio generation failed.');
  }
  return {
    mode: data.mode || 'svg_layers',
    svgMarkup: data.svgMarkup,
  };
}

export async function generateAdminInsights(metrics: Record<string, unknown>): Promise<{
  summary: string;
  generatedAt: string;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/admin-insights', {
    method: 'POST',
    headers,
    body: JSON.stringify({ metrics }),
  });
  const data = (await resp.json()) as { summary?: string; generatedAt?: string; error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to generate AI operational insights.');
  }
  return {
    summary: data.summary || '',
    generatedAt: data.generatedAt || new Date().toISOString(),
  };
}

export async function askDonorProfileAssistant(params: {
  question: string;
  language: AppLanguage;
  snapshot: Record<string, unknown>;
}): Promise<{
  reply: string;
  language: string;
  disclaimer: string;
  generatedAt: string;
}> {
  const headers = await getAuthHeader();
  const resp = await fetch('/api/gemini/donor-profile-assistant', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as {
    reply?: string;
    language?: string;
    disclaimer?: string;
    generatedAt?: string;
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'AI Donor Profile Assistant request failed.');
  }
  return {
    reply: data.reply || '',
    language: data.language || params.language,
    disclaimer: data.disclaimer || 'Human review required before modifying any donor records.',
    generatedAt: data.generatedAt || new Date().toISOString(),
  };
}

