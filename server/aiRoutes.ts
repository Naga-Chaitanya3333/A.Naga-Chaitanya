import express from 'express';
import type { Response } from 'express';
import {
  type AuthenticatedRequest,
  MEDICAL_SAFETY_SYSTEM_INSTRUCTION,
  claimInteraction,
  getGeminiClients,
  isVerifiedServerAdmin,
  mapGeminiError,
  ownsInteraction,
  rateLimit,
  requireFirebaseAuth,
} from './geminiClients.ts';

export const aiRouter = express.Router();

const largePayloadParser = express.json({ limit: '28mb' });

const ALLOWED_CHAT_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

const ALLOWED_THINKING_BY_MODEL: Record<string, Set<string>> = {
  'gemini-3.5-flash-lite': new Set(['minimal', 'low', 'medium']),
  'gemini-4-hydrogen': new Set(['low', 'medium', 'high', 'xhigh']),
};

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
]);

function extractCombinedOutputAndCitations(interaction: {
  output_text?: string;
  steps?: Array<{
    type?: string;
    summary?: Array<{ type?: string; text?: string }>;
    content?: Array<{
      type?: string;
      text?: string;
      data?: string;
      mime_type?: string;
      annotations?: Array<{
        type?: string;
        url?: string;
        title?: string;
        name?: string;
        review_snippets?: unknown[];
      }>;
    }>;
    result?: Array<{
      places?: Array<{
        name?: string;
        url?: string;
        review_snippets?: unknown[];
      }>;
    }>;
  }>;
}) {
  let fullText = '';
  const thoughts: string[] = [];
  const images: Array<{ data: string; mimeType: string }> = [];
  const citationsByUrl = new Map<string, { title?: string; url: string }>();
  const placesByUrl = new Map<string, { name?: string; url: string; reviewSnippets?: unknown[] }>();

  for (const step of interaction.steps ?? []) {
    if (step.type === 'thought') {
      const thoughtText = (step.summary ?? [])
        .filter((c) => c.type === 'text' && c.text)
        .map((c) => c.text)
        .join('\n')
        .trim();
      if (thoughtText) thoughts.push(thoughtText);
    } else if (step.type === 'google_maps_result') {
      for (const res of step.result ?? []) {
        for (const place of res.places ?? []) {
          if (place.url) {
            placesByUrl.set(place.url, {
              name: place.name,
              url: place.url,
              reviewSnippets: place.review_snippets,
            });
          }
        }
      }
    } else if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text' && block.text) {
          fullText += block.text;
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'place_citation' && ann.url && !placesByUrl.has(ann.url)) {
              placesByUrl.set(ann.url, {
                name: ann.name,
                url: ann.url,
                reviewSnippets: ann.review_snippets,
              });
            } else if (ann.type === 'url_citation' && ann.url) {
              if (!citationsByUrl.has(ann.url)) {
                citationsByUrl.set(ann.url, { title: ann.title, url: ann.url });
              }
              if (!placesByUrl.has(ann.url)) {
                placesByUrl.set(ann.url, { name: ann.title, url: ann.url });
              }
            }
          }
        } else if (block.type === 'image' && block.data) {
          images.push({
            data: block.data,
            mimeType: block.mime_type || 'image/png',
          });
        }
      }
    }
  }

  return {
    text: fullText.trim() || interaction.output_text?.trim() || '',
    thoughts,
    images,
    citations: Array.from(citationsByUrl.values()),
    places: Array.from(placesByUrl.values()),
  };
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

// 1. Natural-language Donor Search Parser (existing feature)
aiRouter.post(
  '/search-parse',
  requireFirebaseAuth,
  rateLimit(20, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const queryText = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 400) : '';
    const language = typeof req.body?.language === 'string' ? req.body.language.slice(0, 16) : 'en';

    if (queryText.length < 3) {
      return res.status(400).json({ error: 'Please provide a search query of at least 3 characters.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({
        error: 'Gemini AI service is currently unavailable. Please use the structured search filters below.',
      });
    }

    try {
      const interaction = await clients.ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: `Extract structured Indian blood donor search filters from the user's natural language query.
Supported blood groups: A+, A-, B+, B-, AB+, AB-, O+, O-. If not specified, return "".
Normalize Indian state, district, and city names cleanly in English (e.g., "Vijayawada", "Andhra Pradesh", "NTR").
Never invent donor records or phone numbers. Provide a brief guidance note in language code "${language}" reminding the user that clinical compatibility must be confirmed by the treating hospital.`,
        input: queryText,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              bloodGroup: { type: 'string', description: 'One of A+, A-, B+, B-, AB+, AB-, O+, O-, or empty string' },
              state: { type: 'string', description: 'Indian state or union territory name, or empty string' },
              district: { type: 'string', description: 'Indian district name, or empty string' },
              city: { type: 'string', description: 'Indian city or town name, or empty string' },
              urgency: { type: 'string', description: 'critical, urgent, scheduled, or empty string' },
              guidance: { type: 'string', description: 'Short non-medical platform guidance message' },
            },
            required: ['bloodGroup', 'state', 'district', 'city', 'urgency', 'guidance'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson) as Record<string, string>;
      return res.json({
        filters: {
          bloodGroup: parsed.bloodGroup || '',
          state: parsed.state || '',
          district: parsed.district || '',
          city: parsed.city || '',
          urgency: parsed.urgency || '',
        },
        guidance: parsed.guidance || 'Showing matching registered donors who consented to discovery.',
        disclaimer: 'AI-generated search interpretation. Compatibility and eligibility must be confirmed by your treating hospital.',
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Unable to parse search with AI right now.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 2. Classic single-turn drawer assistant (preserved for existing drawer callers)
aiRouter.post(
  '/assistant',
  requireFirebaseAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1200) : '';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'support';
    const language = typeof req.body?.language === 'string' ? req.body.language : 'en';
    const contextSummary = typeof req.body?.context === 'string' ? req.body.context.slice(0, 600) : '';

    if (prompt.length < 2) {
      return res.status(400).json({ error: 'Please enter a message for the assistant.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({
        error: 'Gemini AI assistant is temporarily unavailable. Please refer to your treating hospital or the Help & Support guide.',
      });
    }

    const langLabel =
      language === 'hi' ? 'Hindi (हिन्दी)' : language === 'te' ? 'Telugu (తెలుగు)' : language === 'en' ? 'English' : language;

    const modeContext =
      mode === 'request_guide'
        ? 'Focus on guiding the user through creating a blood request (required hospital details, component specified by treating hospital, urgency, and contacting consenting donors safely).'
        : mode === 'translate'
          ? `Translate and explain the non-medical platform instructions clearly in ${langLabel}.`
          : 'Help the user understand LIFE LINK AI features, donor registration, request tracking statuses, and privacy/location consent settings.';

    try {
      const interaction = await clients.ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: `${MEDICAL_SAFETY_SYSTEM_INSTRUCTION}\n\nRespond in ${langLabel}.\nMode guidance: ${modeContext}`,
        input: contextSummary ? `User context: ${contextSummary}\n\nQuestion: ${prompt}` : prompt,
      });

      const text = interaction.output_text?.trim();
      if (!text) {
        return res.status(502).json({ error: 'Assistant returned an empty response. Please try again.' });
      }

      return res.json({
        reply: text,
        disclaimer: 'AI-generated platform guidance — not medical advice. Always consult your treating hospital and licensed blood bank.',
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'AI assistant is temporarily unavailable.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 3. Multi-turn Gemini Chatbot + Model Selector + Optional Google Maps Grounding
aiRouter.post(
  '/chat',
  requireFirebaseAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const uid = req.authUser?.uid || '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 3000) : '';
    const requestedModel = typeof req.body?.model === 'string' ? req.body.model : 'gemini-4-hydrogen';
    const model = ALLOWED_CHAT_MODELS.has(requestedModel) ? requestedModel : 'gemini-4-hydrogen';
    const language = typeof req.body?.language === 'string' ? req.body.language.slice(0, 24) : 'en';
    const mode = typeof req.body?.mode === 'string' ? req.body.mode : 'support';
    const useMapsGrounding = Boolean(req.body?.useMapsGrounding);
    const rawLat = typeof req.body?.latitude === 'number' && Number.isFinite(req.body.latitude) ? req.body.latitude : undefined;
    const rawLng = typeof req.body?.longitude === 'number' && Number.isFinite(req.body.longitude) ? req.body.longitude : undefined;
    const latitude = rawLat !== undefined && rawLat >= -90 && rawLat <= 90 ? rawLat : undefined;
    const longitude = rawLng !== undefined && rawLng >= -180 && rawLng <= 180 ? rawLng : undefined;
    const thinkingLevel = typeof req.body?.thinkingLevel === 'string' ? req.body.thinkingLevel : '';
    const prevIdRaw = typeof req.body?.previousInteractionId === 'string' ? req.body.previousInteractionId.trim() : '';
    const history = Array.isArray(req.body?.history)
      ? (req.body.history as Array<{ role: 'user' | 'assistant'; text: string }>).slice(-12)
      : [];

    if (message.length < 2) {
      return res.status(400).json({ error: 'Please enter a message of at least 2 characters.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini AI service is currently unavailable.' });
    }

    const langMap: Record<string, string> = {
      en: 'English',
      hi: 'Hindi (हिन्दी)',
      te: 'Telugu (తెలుగు)',
      ta: 'Tamil (தமிழ்)',
      kn: 'Kannada (ಕನ್ನಡ)',
      mr: 'Marathi (मराठी)',
      bn: 'Bengali (বাংলা)',
    };
    const langLabel = langMap[language] || language;

    const mapsRule = useMapsGrounding
      ? '\nWhen finding nearby blood banks, hospitals, or trauma centers via Google Maps, format results clearly in Markdown and cite exact place names.'
      : '';
    const modeRule =
      mode === 'request_guide'
        ? '\nFocus on emergency blood request preparation, hospital coordination checklists, and donor outreach etiquette.'
        : mode === 'hospital_ops'
          ? '\nFocus on Indian hospital blood bank workflow coordination, SBTC/NBTC compliance paperwork reminders, and donor camp readiness.'
          : '';

    const systemInstruction = `${MEDICAL_SAFETY_SYSTEM_INSTRUCTION}\nRespond clearly in ${langLabel}.${modeRule}${mapsRule}`;

    const effectiveModel = model;

    const generationConfig: Record<string, unknown> = {};
    if (thinkingLevel && ALLOWED_THINKING_BY_MODEL[effectiveModel]?.has(thinkingLevel)) {
      generationConfig.thinking_level = thinkingLevel;
    }

    const tools = useMapsGrounding
      ? [
          {
            type: 'google_maps' as const,
            ...(typeof latitude === 'number' && typeof longitude === 'number'
              ? { latitude, longitude }
              : {}),
          },
        ]
      : undefined;

    const verifiedPrevId = prevIdRaw && ownsInteraction(uid, prevIdRaw) ? prevIdRaw : undefined;

    const callCreate = async (inputPayload: unknown, usePrevId?: string) => {
      return clients.ai.interactions.create({
        model: effectiveModel,
        input: inputPayload as string,
        system_instruction: systemInstruction,
        ...(usePrevId ? { previous_interaction_id: usePrevId } : {}),
        ...(tools ? { tools } : {}),
        ...(Object.keys(generationConfig).length > 0 ? { generation_config: generationConfig } : {}),
      });
    };

    try {
      let interaction;
      try {
        interaction = await callCreate(message, verifiedPrevId);
      } catch (err) {
        // Fallback cleanly to stateless transcript replay if stateful ID expired after TTL
        const errMsg = err instanceof Error ? err.message : '';
        if (verifiedPrevId && (errMsg.includes('404') || errMsg.includes('400')) && history.length > 0) {
          const transcript = history
            .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${String(h.text).slice(0, 1200)}`)
            .join('\n\n');
          interaction = await callCreate(`${transcript}\n\nUser: ${message}`);
        } else {
          throw err;
        }
      }

      if (interaction.id) {
        claimInteraction(uid, interaction.id);
      }

      const extracted = extractCombinedOutputAndCitations(interaction as never);
      return res.json({
        interactionId: interaction.id,
        model: effectiveModel,
        reply: extracted.text,
        thoughts: extracted.thoughts,
        places: extracted.places,
        citations: extracted.citations,
        disclaimer:
          'AI-generated platform guidance — not medical advice. Always verify compatibility, components, and hospital availability with licensed staff.',
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Failed to generate chat response.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 4. Calibrated Decisions API (gemini-decision-2 on v1beta)
aiRouter.post(
  '/decide',
  requireFirebaseAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const scenarioText = typeof req.body?.scenarioText === 'string' ? req.body.scenarioText.trim().slice(0, 3500) : '';
    const structured = req.body?.requestData && typeof req.body.requestData === 'object' ? req.body.requestData : null;

    if (!scenarioText && !structured) {
      return res.status(400).json({ error: 'Provide either requestData or scenarioText for Decisions triage evaluation.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini Decisions API service is unavailable.' });
    }

    const rubricCriteria = [
      'Routine / Scheduled preparation (>72h lead time, stable planning)',
      'Standard hospital follow-up needed (24-72h window, verify component stock)',
      'High priority urgent fulfillment (same-day need, coordinate local donors & bank)',
      'Acute hospital-critical request (ICU/surgery/trauma within hours, priority escalation)',
      'Immediate life-critical emergency (multiple units/rare group/urgent trauma dispatch)',
    ];

    const inputText = structured
      ? `${JSON.stringify(structured)}\n${scenarioText ? `Additional context: ${scenarioText}` : ''}`
      : scenarioText;

    try {
      const result = await clients.decisionsAi.decisions.create({
        model: 'gemini-decision-2',
        input: [{ type: 'text', text: inputText }],
        questions: {
          has_hospital_and_units: {
            type: 'noul',
            instructions:
              'Does the input specify both a named treating hospital or licensed blood bank AND concrete location/units details?',
            criteria: {
              true_description: 'Includes a hospital or blood bank name, location (city/state), and blood group or unit need.',
              false_description: 'Missing hospital details, location, or unit information.',
            },
          },
          immediate_emergency_signal: {
            type: 'noul',
            instructions:
              'Does the request indicate acute emergency urgency (critical surgery, trauma, hemorrhage, ICU, or immediate hours-away need)?',
            criteria: {
              true_description: 'Explicit critical/emergency urgency, ICU, surgery today, severe platelet drop, or acute bleeding.',
              false_description: 'Scheduled elective procedure, routine check, or non-urgent inquiry.',
            },
          },
          coordination_route: {
            type: 'choice',
            instructions: 'Which platform coordination workflow is most appropriate based on completeness and urgency?',
            criteria: {
              hospital_bank_priority: 'Hospital details clear and acute emergency: alert nearby hospital banks + urgent donor ping.',
              clarification_needed: 'Missing hospital name, city/state, or blood group details: prompt requester to complete details.',
              local_donor_outreach: 'Urgent or standard need with clear location: broadcast to consented matching donors in city/district.',
              scheduled_coordination: 'Planned date >=3 days away: schedule orderly donor coordination.',
            },
          },
          triage_priority_score: {
            type: 'score',
            instructions: 'Rate logistical coordination urgency on this ordered rubric (logistics priority only, not medical diagnosis).',
            criteria: rubricCriteria,
          },
        },
      });

      if (!result.answers) {
        return res.status(400).json({
          error: 'Input could not be scored by Decisions API safety filters.',
          promptFeedback: result.prompt_feedback,
        });
      }

      return res.json({
        answers: result.answers,
        rubricCriteria,
        disclaimer:
          'Calibrated logistical triage via gemini-decision-2 (logistics & completeness only — never a clinical or transfusion decision).',
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Decisions API evaluation failed.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 5. Semantic Search & Multimodal Match (gemini-embedding-2)
aiRouter.post(
  '/semantic-match',
  largePayloadParser,
  requireFirebaseAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const queryText = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 1000) : '';
    const mediaBase64 = typeof req.body?.mediaBase64 === 'string' ? req.body.mediaBase64.slice(0, 14_000_000) : '';
    const mediaMimeType = typeof req.body?.mediaMimeType === 'string' ? req.body.mediaMimeType.trim().toLowerCase() : '';
    const candidates = Array.isArray(req.body?.candidates)
      ? (req.body.candidates as Array<{ id?: unknown; text?: unknown }>)
          .filter((c) => c && typeof c.id === 'string' && typeof c.text === 'string')
          .slice(0, 25)
          .map((c) => ({ id: String(c.id).slice(0, 128), text: String(c.text).slice(0, 800) }))
      : [];

    if (!queryText && !mediaBase64) {
      return res.status(400).json({ error: 'Provide a text query or optional image/audio attachment for semantic matching.' });
    }
    if (mediaBase64 && !/^(image\/(png|jpeg|jpg|webp)|audio\/(wav|mp3|mpeg|webm|ogg))$/.test(mediaMimeType)) {
      return res.status(400).json({ error: 'Unsupported attachment MIME type for semantic matching.' });
    }
    if (candidates.length === 0) {
      return res.status(400).json({ error: 'At least one candidate record is required to rank.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini Embeddings service is unavailable.' });
    }

    try {
      const queryParts: Array<string | { inlineData: { data: string; mimeType: string } }> = [];
      if (queryText) queryParts.push(queryText);
      if (mediaBase64 && mediaMimeType) {
        queryParts.push({ inlineData: { data: mediaBase64, mimeType: mediaMimeType } });
      }

      const [queryEmbed, candEmbeds] = await Promise.all([
        clients.ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: queryParts.length === 1 ? queryParts[0] : queryParts,
        }),
        clients.ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: candidates.map((c) => String(c.text || '').slice(0, 800)),
        }),
      ]);

      const queryVector = queryEmbed.embeddings?.[0]?.values ?? [];
      const candidateEmbeddings = candEmbeds.embeddings ?? [];

      const ranked = candidates
        .map((cand, idx) => {
          const vec = candidateEmbeddings[idx]?.values ?? [];
          const score = cosineSimilarity(queryVector, vec);
          return {
            id: cand.id,
            similarity: Number(score.toFixed(4)),
            matchPercent: Math.max(0, Math.min(100, Math.round(score * 100))),
          };
        })
        .sort((a, b) => b.similarity - a.similarity);

      return res.json({
        model: 'gemini-embedding-2',
        ranked,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Semantic matching failed.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 6. Document & File Analyzer (.pdf, .docx, .xlsx, .pptx via gemini-4-hydrogen)
aiRouter.post(
  '/analyze-doc',
  largePayloadParser,
  requireFirebaseAuth,
  rateLimit(15, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const fileDataBase64 = typeof req.body?.fileData === 'string' ? req.body.fileData.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 140) : 'document';
    const task = typeof req.body?.task === 'string' ? req.body.task : 'summarize';
    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 1000) : '';

    if (!fileDataBase64 || !mimeType) {
      return res.status(400).json({ error: 'Uploaded file data and MIME type are required.' });
    }
    if (!ALLOWED_DOC_MIMES.has(mimeType)) {
      return res.status(400).json({
        error: 'Unsupported document format. Allowed formats: .pdf, .docx, .xlsx, .pptx.',
      });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini Document Analyzer is unavailable.' });
    }

    const taskPrompt =
      task === 'extract'
        ? `Extract structured blood bank / requisition / camp roster fields from "${fileName}" into clean Markdown tables and bullet points (e.g., hospital name, blood groups mentioned, unit counts, cities/states, license identifiers, dates). Do not invent values not present in the file.`
        : task === 'qa' && question
          ? `Answer the following question strictly based on "${fileName}": ${question}`
          : `Provide an executive summary of key points, operational obligations, and notable figures from "${fileName}".`;

    try {
      const fileBuffer = Buffer.from(fileDataBase64, 'base64');
      let docBlock: { type: 'document'; data?: string; uri?: string; mime_type: string };

      if (fileBuffer.byteLength > 8 * 1024 * 1024) {
        const uploaded = await clients.ai.files.upload({
          file: new Blob([new Uint8Array(fileBuffer)], { type: mimeType }),
          config: { mimeType, displayName: fileName },
        });
        if (!uploaded.uri) {
          return res.status(502).json({ error: 'File upload to Gemini Files API did not return a URI.' });
        }
        docBlock = { type: 'document', uri: uploaded.uri, mime_type: mimeType };
      } else {
        docBlock = { type: 'document', data: fileDataBase64, mime_type: mimeType };
      }

      const interaction = await clients.ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: `${MEDICAL_SAFETY_SYSTEM_INSTRUCTION}\nAnalyze the attached document accurately without inventing figures not present in the file.`,
        input: [
          docBlock as never,
          {
            type: 'text',
            text: question && task !== 'qa' ? `${taskPrompt}\n\nAlso address: ${question}` : taskPrompt,
          },
        ],
      });

      const extracted = extractCombinedOutputAndCitations(interaction as never);
      return res.json({
        analysis: extracted.text,
        fileName,
        mimeType,
        disclaimer: 'Document extraction is AI-assisted. Licensed hospital/blood bank staff must verify official records.',
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Failed to analyze the uploaded document.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 7. Pre-recorded Audio Transcription (gemini-3.5-transcribe on audioAi v1beta)
aiRouter.post(
  '/transcribe',
  largePayloadParser,
  requireFirebaseAuth,
  rateLimit(20, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const audioBase64 = typeof req.body?.audioData === 'string' ? req.body.audioData.trim() : '';
    const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'audio/webm';
    const baseMime = rawMime.split(';')[0];
    const prompt =
      typeof req.body?.prompt === 'string' && req.body.prompt.trim()
        ? req.body.prompt.trim().slice(0, 300)
        : 'Transcribe this audio accurately. Preserve any mentioned blood groups, hospital names, cities, or phone digits faithfully.';

    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio data is required for transcription.' });
    }
    if (!ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return res.status(400).json({ error: `Unsupported audio MIME type: ${baseMime}` });
    }

    const normalizedMime =
      baseMime === 'audio/mp3'
        ? 'audio/mp3'
        : baseMime === 'audio/x-wav' || baseMime === 'audio/wave'
          ? 'audio/wav'
          : baseMime;

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini Audio Transcription service is unavailable.' });
    }

    try {
      const interaction = await clients.audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        store: false,
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: normalizedMime,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
      });

      return res.json({
        transcript: interaction.output_text?.trim() || '',
        model: 'gemini-3.5-transcribe',
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Audio transcription failed.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 8. Editable SVG Layer Studio (free-tier vector SVG generation via gemini-4-hydrogen)
aiRouter.post(
  '/svg-studio',
  requireFirebaseAuth,
  rateLimit(12, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 1200) : '';

    if (prompt.length < 4) {
      return res.status(400).json({ error: 'Please describe the blood drive poster, campaign card, or emblem to generate.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini SVG studio service is unavailable.' });
    }

    try {
      const interaction = await clients.ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: `Generate ONLY clean, self-contained valid SVG XML markup (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">...</svg>) with no Markdown fences or explanations.
Organize shapes cleanly into distinct named <g id="..."> layers (e.g. background, accent-grid, blood-drop-emblem, header, callout-card, footer) and include crisp editable <text> elements using LIFE LINK AI India Navy (#080B18, #11182B), Purple (#8B5CF6), Blue (#3B82F6), Red (#EF4444), and White (#F8FAFC).`,
        input: `Create a layered editable vector graphic for: ${prompt}`,
      });

      const raw = interaction.output_text?.trim() || '';
      const match = raw.match(/<svg[\s\S]*<\/svg>/i);
      const svgMarkup = match
        ? match[0]
            .replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
            .replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, '')
        : '';

      if (!svgMarkup) {
        return res.status(502).json({ error: 'Model did not return valid SVG markup. Try refining the prompt.' });
      }

      return res.json({
        mode: 'svg_layers',
        svgMarkup,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Editable SVG studio generation failed.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 10. Super Admin Operational Insights (existing feature)
aiRouter.post(
  '/admin-insights',
  requireFirebaseAuth,
  rateLimit(10, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const callerEmail = req.authUser?.email || '';
    const callerUid = req.authUser?.uid || '';
    const idToken = (req.headers.authorization || '').slice('Bearer '.length).trim();
    const isAdmin = await isVerifiedServerAdmin(callerUid, callerEmail, idToken);
    if (!isAdmin) {
      return res.status(403).json({ error: 'Super Admin authorization required for AI insights.' });
    }

    const metrics = req.body?.metrics;
    if (!metrics || typeof metrics !== 'object') {
      return res.status(400).json({ error: 'Anonymized aggregate metrics object is required.' });
    }

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({ error: 'Gemini AI insights service is unavailable right now.' });
    }

    try {
      const interaction = await clients.ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: `${MEDICAL_SAFETY_SYSTEM_INSTRUCTION}
You are summarizing strictly anonymized, aggregate operational metrics for a LIFE LINK AI Super Admin in India.
Identify:
1. Key demand patterns by state and blood group.
2. Donor response rate & hospital coordination bottlenecks.
3. Unusual patterns or high open abuse reports requiring human review.
Never reference personal medical data or invent figures not in the supplied aggregate JSON.`,
        input: `Aggregate Metrics JSON:\n${JSON.stringify(metrics).slice(0, 4000)}`,
      });

      return res.json({
        summary: interaction.output_text?.trim() || 'No operational summary generated.',
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'Unable to generate AI operational insights at this moment.');
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

// 11. Admin-Only AI Donor Profile Assistant (summarize profiles, incomplete data, duplicate candidates; EN/TE/HI)
aiRouter.post(
  '/donor-profile-assistant',
  requireFirebaseAuth,
  rateLimit(15, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    const callerEmail = req.authUser?.email || '';
    const callerUid = req.authUser?.uid || '';
    const idToken = (req.headers.authorization || '').slice('Bearer '.length).trim();
    const isAdmin = await isVerifiedServerAdmin(callerUid, callerEmail, idToken);
    if (!isAdmin) {
      return res.status(403).json({
        error: 'Authorized Super Admin privileges are required to use the AI Donor Profile Assistant.',
      });
    }

    const question =
      typeof req.body?.question === 'string' && req.body.question.trim()
        ? req.body.question.trim().slice(0, 600)
        : 'Summarize registered donor quality, incomplete profiles, and duplicate record alerts with recommended human review steps.';
    const rawLang = typeof req.body?.language === 'string' ? req.body.language.toLowerCase() : 'en';
    const langLabel = rawLang === 'te' ? 'Telugu (తెలుగు)' : rawLang === 'hi' ? 'Hindi (हिन्दी)' : 'English';

    const snapshot = req.body?.snapshot;
    if (!snapshot || typeof snapshot !== 'object') {
      return res.status(400).json({ error: 'Donor quality summary snapshot is required.' });
    }

    // Never forward phone numbers, emails, or street addresses to the LLM
    const scrubText = (v: unknown, max = 120) =>
      String(v ?? '')
        .replace(/(\+91[\s-]?)?[6-9]\d{9}/g, '[redacted-phone]')
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
        .trim()
        .slice(0, max);

    const safeIncomplete = Array.isArray(snapshot.incompleteProfiles)
      ? snapshot.incompleteProfiles.slice(0, 25).map((item: Record<string, unknown>) => ({
          id: scrubText(item?.uid, 24),
          name: scrubText(item?.displayName, 40),
          bloodGroup: scrubText(item?.bloodGroup, 6),
          city: scrubText(item?.city, 40),
          missing: Array.isArray(item?.missingFields) ? item.missingFields.slice(0, 8).map((x) => scrubText(x, 40)) : [],
          invalid: Array.isArray(item?.invalidFields) ? item.invalidFields.slice(0, 8).map((x) => scrubText(x, 50)) : [],
          isStale: Boolean(item?.isStale),
        }))
      : [];

    const safeDuplicates = Array.isArray(snapshot.duplicateAlerts)
      ? snapshot.duplicateAlerts.slice(0, 20).map((item: Record<string, unknown>) => ({
          id: scrubText(item?.id, 48),
          reasons: Array.isArray(item?.reasons) ? item.reasons.slice(0, 4).map((x) => scrubText(x, 80)) : [],
          donorCount: Array.isArray(item?.donors) ? item.donors.length : 0,
        }))
      : [];

    const safeSnapshot = {
      totalDonors: Number(snapshot.totalDonors) || 0,
      verifiedDonors: Number(snapshot.verifiedDonors) || 0,
      unverifiedDonors: Number(snapshot.unverifiedDonors) || 0,
      consentedDonors: Number(snapshot.consentedDonors) || 0,
      availableDonors: Number(snapshot.availableDonors) || 0,
      pausedDonors: Number(snapshot.pausedDonors) || 0,
      unavailableDonors: Number(snapshot.unavailableDonors) || 0,
      suspendedDonors: Number(snapshot.suspendedDonors) || 0,
      emergencyRequestsCount: Number(snapshot.emergencyRequestsCount) || 0,
      pendingVerificationsCount: Number(snapshot.pendingVerificationsCount) || 0,
      bloodGroupCounts: snapshot.bloodGroupCounts && typeof snapshot.bloodGroupCounts === 'object' ? snapshot.bloodGroupCounts : {},
      incompleteCount: Array.isArray(snapshot.incompleteProfiles) ? snapshot.incompleteProfiles.length : 0,
      duplicateCount: Array.isArray(snapshot.duplicateAlerts) ? snapshot.duplicateAlerts.length : 0,
      incompleteSample: safeIncomplete,
      duplicateSample: safeDuplicates,
    };

    const clients = getGeminiClients();
    if (!clients) {
      return res.status(503).json({
        error: 'Gemini AI Donor Profile Assistant is currently unavailable because the server AI key is not configured.',
      });
    }

    try {
      const interaction = await clients.ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction: `${MEDICAL_SAFETY_SYSTEM_INSTRUCTION}
You are the LIFE LINK AI Donor Profile Assistant for authorized Super Administrators in India.
Respond clearly and concisely in ${langLabel}.
Strict rules:
- Only use the supplied JSON snapshot. NEVER invent donors, counts, contact info, or availability.
- Do NOT make medical eligibility, diagnosis, or transfusion compatibility decisions.
- Clearly distinguish hospital-screened records from self-reported unverified records.
- Suggest corrections for incomplete profiles and review steps for potential duplicates, explicitly stating that NO records are changed or deleted automatically and human verification is required.
- Never assume a donor is currently available without recent confirmation.`,
        input: `Admin Question: ${scrubText(question, 600)}\n\nAnonymized Donor Quality Snapshot:\n${JSON.stringify(safeSnapshot).slice(0, 6000)}`,
      });

      return res.json({
        reply: interaction.output_text?.trim() || 'No donor profile summary generated.',
        language: rawLang,
        disclaimer:
          'Human review required. AI never modifies or deletes donor records and never determines medical eligibility or transfusion compatibility.',
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const mapped = mapGeminiError(
        err,
        'Unable to reach Gemini AI Donor Profile Assistant right now. Please retry shortly.'
      );
      return res.status(mapped.status).json({ error: mapped.error });
    }
  }
);

