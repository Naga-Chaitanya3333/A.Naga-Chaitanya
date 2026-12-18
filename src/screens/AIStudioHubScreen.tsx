import React, { useCallback, useEffect, useRef, useState } from 'react';
import DOMPurify from 'dompurify';
import {
  Bot,
  Compass,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Layers,
  MapPin,
  Mic,
  MicOff,
  Palette,
  Radio,
  Scale,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Upload,
  Volume2,
  ArrowUp,
  ArrowDown,
  Languages,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  ChatModelOption,
  DecisionsTriageResponse,
  GroundedPlaceLink,
  analyzeUploadedDocument,
  evaluateRequestDecision,
  generateEditableSvgPoster,
  getLiveWsUrl,
  runSemanticMatch,
  sendGeminiChat,
  transcribeUploadedAudio,
} from '../services/geminiService';
import {
  listActiveBloodRequests,
  listVerifiedHospitals,
  searchConsentedDonors,
} from '../services/firestoreService';
import { BloodRequest, DonorProfile, HospitalProfile, ScreenRoute } from '../types/models';
import {
  decodeBase64Pcm24kToAudioBuffer,
  fileToBase64,
  float32ToInt16Base64,
} from '../utils/audioPcm';
import { MarkdownBlock } from '../components/MarkdownBlock';

export type AIStudioTab =
  | 'chat'
  | 'voice'
  | 'decisions'
  | 'semantic'
  | 'docs'
  | 'svg';

interface Props {
  onNavigate: (route: ScreenRoute) => void;
  onSelectDonor?: (donor: DonorProfile) => void;
  initialTab?: AIStudioTab;
}

interface ChatItem {
  role: 'user' | 'assistant';
  text: string;
  model?: string;
  places?: GroundedPlaceLink[];
  citations?: Array<{ title?: string; url: string }>;
  disclaimer?: string;
}

interface SvgLayerItem {
  id: string;
  label: string;
  visible: boolean;
  fill: string;
}

interface SvgTextNodeItem {
  index: number;
  text: string;
}

const CHAT_MODEL_OPTIONS: {
  id: ChatModelOption;
  label: string;
  tierNote: string;
}[] = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', tierNote: 'Fast responses' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', tierNote: 'Balanced reasoning' },
];

const LIVE_VOICE_OPTIONS = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'];

const LIVE_TRANSLATE_LANGUAGES = [
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'mr', label: 'Marathi (मराठी)' },
  { code: 'bn', label: 'Bengali (বাংলা)' },
  { code: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { code: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'ml', label: 'Malayalam (മലയാളം)' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
];

export const AIStudioHubScreen: React.FC<Props> = ({
  onNavigate,
  onSelectDonor,
  initialTab = 'chat',
}) => {
  const { firebaseUser, language } = useAuth();
  const [activeTab, setActiveTab] = useState<AIStudioTab>(initialTab);

  // ---------------- 1. CHAT + MAPS GROUNDING ----------------
  const [chatModel, setChatModel] = useState<ChatModelOption>('gemini-4-hydrogen');
  const [chatMode, setChatMode] = useState<'support' | 'request_guide' | 'hospital_ops'>('support');
  const [useMapsGrounding, setUseMapsGrounding] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [coordStatus, setCoordStatus] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [prevInteractionId, setPrevInteractionId] = useState<string | undefined>(undefined);
  const [chatMessages, setChatMessages] = useState<ChatItem[]>([
    {
      role: 'assistant',
      model: 'gemini-4-hydrogen',
      text: 'Welcome to the **LIFE LINK AI Command Chatbot**. Select a Gemini model depth above, or enable **Google Maps Grounding** to discover nearby licensed blood banks, hospitals, and emergency centers across India.',
      disclaimer: 'AI guidance only — verify clinical details with your treating hospital.',
    },
  ]);

  const requestUserLocation = () => {
    if (!navigator.geolocation) {
      setCoordStatus('Browser geolocation unavailable; ask with city/district name instead.');
      return;
    }
    setCoordStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(4)),
          lng: Number(pos.coords.longitude.toFixed(4)),
        });
        setCoordStatus(`Location ready (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`);
      },
      () => setCoordStatus('Location permission declined; specify city/state in your question.'),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading || !firebaseUser) return;
    const msg = chatInput.trim();
    setChatInput('');
    setChatError('');
    const nextHistory = [...chatMessages, { role: 'user' as const, text: msg }];
    setChatMessages(nextHistory);
    setChatLoading(true);
    try {
      const resp = await sendGeminiChat({
        message: msg,
        model: chatModel,
        language,
        mode: chatMode,
        useMapsGrounding,
        latitude: coords?.lat,
        longitude: coords?.lng,
        previousInteractionId: prevInteractionId,
        history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
      });
      if (resp.interactionId) {
        setPrevInteractionId(resp.interactionId);
      }
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          model: resp.model,
          text: resp.reply,
          places: resp.places,
          citations: resp.citations,
          disclaimer: resp.disclaimer,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setChatLoading(false);
    }
  };

  // ---------------- 2. LIVE VOICE, TRANSLATE & TRANSCRIBE ----------------
  const [liveMode, setLiveMode] = useState<'live' | 'translate' | 'transcribe'>('live');
  const [liveVoice, setLiveVoice] = useState('Zephyr');
  const [translateTargetLang, setTranslateTargetLang] = useState('hi');
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveConnecting, setLiveConnecting] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [liveInterim, setLiveInterim] = useState('');
  const [liveLogs, setLiveLogs] = useState<Array<{ speaker: string; text: string }>>([]);
  const [liveQuickText, setLiveQuickText] = useState('');

  // File / recorded audio transcription (gemini-3.5-transcribe)
  const [audioFileBusy, setAudioFileBusy] = useState(false);
  const [audioFileTranscript, setAudioFileTranscript] = useState('');
  const [audioFileError, setAudioFileError] = useState('');
  const [recordingClip, setRecordingClip] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Live WebSocket & PCM audio refs (avoid stale closures in onaudioprocess)
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const stopAllLiveAudio = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // ignore stopped source
      }
    });
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, []);

  const disconnectLiveSession = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => undefined);
      inputCtxRef.current = null;
    }
    stopAllLiveAudio();
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => undefined);
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setLiveConnected(false);
    setLiveConnecting(false);
    setLiveInterim('');
  }, [stopAllLiveAudio]);

  useEffect(() => {
    return () => {
      disconnectLiveSession();
    };
  }, [disconnectLiveSession]);

  const startLiveSession = async () => {
    if (!firebaseUser || liveConnected || liveConnecting) return;
    setLiveError('');
    setLiveConnecting(true);

    try {
      const endpoint =
        liveMode === 'translate'
          ? '/api/ws/translate'
          : liveMode === 'transcribe'
            ? '/api/ws/transcribe'
            : '/api/ws/live';

      const queryParams: Record<string, string> =
        liveMode === 'translate'
          ? { targetLang: translateTargetLang, voice: liveVoice }
          : liveMode === 'transcribe'
            ? { lang: 'auto' }
            : { voice: liveVoice, lang: language, thinking: 'minimal' };

      const wsUrl = await getLiveWsUrl(endpoint, queryParams);

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            audio?: string;
            interrupted?: boolean;
            inputTranscript?: string;
            outputTranscript?: string;
            interimTranscript?: string;
            transcript?: string;
            error?: string;
          };

          if (msg.error) {
            setLiveError(msg.error);
          }
          if (msg.ready) {
            setLiveConnecting(false);
            setLiveConnected(true);
          }
          if (msg.interrupted) {
            stopAllLiveAudio();
          }
          if (msg.audio && outputCtxRef.current) {
            const ctx = outputCtxRef.current;
            const buffer = decodeBase64Pcm24kToAudioBuffer(ctx, msg.audio);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            const startAt = Math.max(ctx.currentTime + 0.01, nextStartTimeRef.current);
            src.start(startAt);
            nextStartTimeRef.current = startAt + buffer.duration;
            activeSourcesRef.current.add(src);
            src.onended = () => activeSourcesRef.current.delete(src);
          }
          if (msg.inputTranscript) {
            setLiveLogs((prev) => [...prev, { speaker: 'You', text: msg.inputTranscript! }]);
          }
          if (msg.outputTranscript) {
            setLiveLogs((prev) => [
              ...prev,
              { speaker: liveMode === 'translate' ? 'Translated' : 'Gemini Live', text: msg.outputTranscript! },
            ]);
          }
          if (msg.interimTranscript !== undefined) {
            setLiveInterim(msg.interimTranscript);
          }
          if (msg.transcript) {
            setLiveInterim('');
            setLiveLogs((prev) => [...prev, { speaker: 'Transcript', text: msg.transcript! }]);
          }
        } catch {
          // ignore invalid frames
        }
      };

      ws.onerror = () => {
        setLiveError('Live WebSocket connection error.');
        disconnectLiveSession();
      };

      ws.onclose = () => {
        disconnectLiveSession();
      };

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (wsRef.current?.readyState !== WebSocket.OPEN) return;
        const b64 = float32ToInt16Base64(e.inputBuffer.getChannelData(0));
        wsRef.current.send(JSON.stringify({ audio: b64 }));
      };
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Microphone or Live WebSocket setup failed.');
      disconnectLiveSession();
    }
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFileError('');
    setAudioFileTranscript('');
    setAudioFileBusy(true);
    try {
      const b64 = await fileToBase64(file);
      const res = await transcribeUploadedAudio({
        audioData: b64,
        mimeType: file.type || 'audio/mp3',
      });
      setAudioFileTranscript(res.transcript || 'No speech detected in audio.');
    } catch (err) {
      setAudioFileError(err instanceof Error ? err.message : 'Failed to transcribe audio file.');
    } finally {
      setAudioFileBusy(false);
    }
  };

  const toggleVoiceNoteRecord = async () => {
    if (recordingClip) {
      mediaRecorderRef.current?.stop();
      setRecordingClip(false);
      return;
    }
    setAudioFileError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        setAudioFileBusy(true);
        try {
          const b64 = await fileToBase64(blob);
          const res = await transcribeUploadedAudio({
            audioData: b64,
            mimeType: blob.type || 'audio/webm',
          });
          setAudioFileTranscript(res.transcript || 'No speech detected.');
        } catch (err) {
          setAudioFileError(err instanceof Error ? err.message : 'Transcription failed.');
        } finally {
          setAudioFileBusy(false);
        }
      };
      mr.start();
      setRecordingClip(true);
    } catch {
      setAudioFileError('Microphone permission denied.');
    }
  };

  // ---------------- 3. DECISIONS API TRIAGE & SCORING ----------------
  const [requestsList, setRequestsList] = useState<BloodRequest[]>([]);
  const [selectedReqId, setSelectedReqId] = useState('');
  const [decisionScenario, setDecisionScenario] = useState(
    'Patient Ramesh Kumar requires 2 units of Platelet Concentrate (B+) urgently today at Apollo Hospitals Jubilee Hills, Hyderabad, Telangana due to acute dengue thrombocytopenia.'
  );
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const [decisionResult, setDecisionResult] = useState<DecisionsTriageResponse | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;
    listActiveBloodRequests()
      .then((list: BloodRequest[]) => setRequestsList(list.slice(0, 15)))
      .catch(() => undefined);
  }, [firebaseUser]);

  const handleRunDecision = async () => {
    if (decisionLoading) return;
    setDecisionLoading(true);
    setDecisionError('');
    try {
      const matchedReq = requestsList.find((r) => r.requestId === selectedReqId);
      const res = await evaluateRequestDecision({
        requestData: matchedReq
          ? {
              bloodGroup: matchedReq.bloodGroup,
              component: matchedReq.component,
              unitsRequired: matchedReq.unitsRequired,
              hospitalName: matchedReq.hospitalName,
              hospitalLocation: matchedReq.hospitalLocation,
              city: matchedReq.city,
              state: matchedReq.state,
              urgency: matchedReq.urgency,
              requiredDate: matchedReq.requiredDate,
              additionalInfo: matchedReq.additionalInfo,
            }
          : undefined,
        scenarioText: decisionScenario,
      });
      setDecisionResult(res);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Decisions evaluation failed.');
    } finally {
      setDecisionLoading(false);
    }
  };

  // ---------------- 4. SEMANTIC SEARCH & MATCH (gemini-embedding-2) ----------------
  const [semanticScope, setSemanticScope] = useState<'donors' | 'requests' | 'hospitals'>('donors');
  const [semanticQuery, setSemanticQuery] = useState('Available platelet donor in Hyderabad or Vijayawada screened by hospital');
  const [semanticFile, setSemanticFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [semanticLoading, setSemanticLoading] = useState(false);
  const [semanticError, setSemanticError] = useState('');
  const [semanticMatches, setSemanticMatches] = useState<
    Array<{
      id: string;
      title: string;
      subtitle: string;
      matchPercent: number;
      donor?: DonorProfile;
    }>
  >([]);

  const handleSemanticMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const base64 = await fileToBase64(file);
    setSemanticFile({ base64, mimeType: file.type || 'image/png', name: file.name });
  };

  const handleRunSemanticMatch = async () => {
    if ((!semanticQuery.trim() && !semanticFile) || semanticLoading) return;
    setSemanticLoading(true);
    setSemanticError('');
    try {
      let candidates: Array<{ id: string; text: string; title: string; subtitle: string; donor?: DonorProfile }> = [];
      if (semanticScope === 'donors') {
        const donors = await searchConsentedDonors({ onlyAvailable: false });
        candidates = donors.slice(0, 20).map((d) => ({
          id: d.uid,
          title: `${d.bloodGroup} · ${d.displayName}`,
          subtitle: `${d.city}, ${d.district}, ${d.state} · ${d.availabilityStatus} · ${d.medicalEligibilityStatus === 'hospital_screened' ? 'Hospital Screened' : 'Self-Reported'}`,
          text: `Blood Donor ${d.displayName}, group ${d.bloodGroup}, located in ${d.city}, ${d.district}, ${d.state}. Availability: ${d.availabilityStatus}. Eligibility: ${d.medicalEligibilityStatus}. Donations: ${d.totalDonations}.`,
          donor: d,
        }));
      } else if (semanticScope === 'requests') {
        const reqs = await listActiveBloodRequests();
        candidates = reqs.slice(0, 20).map((r: BloodRequest) => ({
          id: r.requestId,
          title: `${r.bloodGroup} (${r.unitsRequired}u ${r.component}) · ${r.urgency}`,
          subtitle: `${r.hospitalName}, ${r.city}, ${r.state} · Status: ${r.status}`,
          text: `Blood Request for ${r.bloodGroup} ${r.component}, ${r.unitsRequired} units, urgency ${r.urgency} at ${r.hospitalName}, ${r.city}, ${r.district}, ${r.state}. Notes: ${r.additionalInfo || ''}`,
        }));
      } else {
        const hospitals: HospitalProfile[] = await listVerifiedHospitals();
        candidates = hospitals.slice(0, 20).map((h) => ({
          id: h.hospitalId,
          title: h.name,
          subtitle: `${h.city}, ${h.district}, ${h.state} · Desk: ${h.deskPhone}`,
          text: `Verified ${h.type} named ${h.name} in ${h.city}, ${h.district}, ${h.state}. Address: ${h.address}. Components: ${(h.availableComponents || []).join(', ')}`,
        }));
      }

      if (candidates.length === 0) {
        setSemanticError(`No live ${semanticScope} records found in Firestore to match against.`);
        setSemanticMatches([]);
        return;
      }

      const res = await runSemanticMatch({
        queryText: semanticQuery,
        mediaBase64: semanticFile?.base64,
        mediaMimeType: semanticFile?.mimeType,
        candidates: candidates.map((c) => ({ id: c.id, text: c.text })),
      });

      const byId = new Map(candidates.map((c) => [c.id, c]));
      setSemanticMatches(
        res.ranked
          .map((r) => {
            const meta = byId.get(r.id);
            if (!meta) return null;
            return {
              id: r.id,
              title: meta.title,
              subtitle: meta.subtitle,
              matchPercent: r.matchPercent,
              donor: meta.donor,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      );
    } catch (err) {
      setSemanticError(err instanceof Error ? err.message : 'Semantic matching failed.');
    } finally {
      setSemanticLoading(false);
    }
  };

  // ---------------- 5. DOCUMENT & FILE ANALYZER ----------------
  const [docFile, setDocFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [docTask, setDocTask] = useState<'summarize' | 'extract' | 'qa'>('extract');
  const [docQuestion, setDocQuestion] = useState('');
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState('');
  const [docOutput, setDocOutput] = useState('');

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocError('');
    const ext = file.name.toLowerCase();
    let mime = file.type;
    if (!mime) {
      if (ext.endsWith('.pdf')) mime = 'application/pdf';
      else if (ext.endsWith('.docx')) mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      else if (ext.endsWith('.xlsx')) mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      else if (ext.endsWith('.pptx')) mime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    }
    const base64 = await fileToBase64(file);
    setDocFile({ base64, mimeType: mime, name: file.name });
  };

  const handleAnalyzeDoc = async () => {
    if (!docFile || docLoading) return;
    setDocLoading(true);
    setDocError('');
    try {
      const res = await analyzeUploadedDocument({
        fileData: docFile.base64,
        mimeType: docFile.mimeType,
        fileName: docFile.name,
        task: docTask,
        question: docQuestion,
      });
      setDocOutput(res.analysis);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Failed to analyze document.');
    } finally {
      setDocLoading(false);
    }
  };

  // ---------------- 6. EDITABLE SVG LAYER STUDIO (gemini-4-hydrogen) ----------------
  const [svgPrompt, setSvgPrompt] = useState(
    'Modern Indian Voluntary Blood Donation Camp poster card with a bold red blood drop emblem, Navy background, clean title "EVERY DROP CONNECTS INDIA", and hospital donor helpline callout'
  );
  const [svgLoading, setSvgLoading] = useState(false);
  const [svgError, setSvgError] = useState('');
  const [rawSvg, setRawSvg] = useState('');
  const [editedSvg, setEditedSvg] = useState('');
  const [svgLayers, setSvgLayers] = useState<SvgLayerItem[]>([]);
  const [svgTextNodes, setSvgTextNodes] = useState<SvgTextNodeItem[]>([]);

  const parseSanitizedSvgIntoControls = useCallback((svgString: string) => {
    const clean = DOMPurify.sanitize(svgString, { USE_PROFILES: { svg: true } });
    const parser = new DOMParser();
    const doc = parser.parseFromString(clean, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;

    const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === 'g');
    const parsedLayers: SvgLayerItem[] = groups.map((g, i) => {
      const id = g.getAttribute('id') || `layer-${i + 1}`;
      g.setAttribute('data-ll-layer', id);
      const firstFillEl = g.querySelector('[fill]') || g;
      const fillAttr = firstFillEl.getAttribute('fill') || '#EF4444';
      return {
        id,
        label: g.getAttribute('aria-label') || id,
        visible: g.getAttribute('display') !== 'none',
        fill: /^#[0-9a-fA-F]{6}$/.test(fillAttr) ? fillAttr : '#EF4444',
      };
    });

    const texts = Array.from(svgEl.querySelectorAll('text'));
    const parsedTexts: SvgTextNodeItem[] = texts.map((t, index) => ({
      index,
      text: (t.textContent || '').trim(),
    }));

    const serialized = DOMPurify.sanitize(new XMLSerializer().serializeToString(svgEl), {
      USE_PROFILES: { svg: true },
    });
    setRawSvg(serialized);
    setEditedSvg(serialized);
    setSvgLayers(parsedLayers);
    setSvgTextNodes(parsedTexts);
  }, []);

  const applySvgEdits = (nextLayers: SvgLayerItem[], nextTexts: SvgTextNodeItem[], reorder?: { idx: number; dir: -1 | 1 }) => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
    const svgEl = doc.querySelector('svg');
    if (!svgEl) return;

    if (reorder) {
      const targetIdx = reorder.idx + reorder.dir;
      if (targetIdx >= 0 && targetIdx < nextLayers.length) {
        const copy = [...nextLayers];
        const [moved] = copy.splice(reorder.idx, 1);
        copy.splice(targetIdx, 0, moved);
        nextLayers = copy;

        const groupMap = new Map<string, Element>();
        Array.from(svgEl.children)
          .filter((el) => el.tagName.toLowerCase() === 'g')
          .forEach((g) => {
            const lid = g.getAttribute('data-ll-layer') || g.getAttribute('id') || '';
            groupMap.set(lid, g);
          });
        nextLayers.forEach((layer) => {
          const g = groupMap.get(layer.id);
          if (g) svgEl.appendChild(g);
        });
      }
    }

    Array.from(svgEl.children)
      .filter((el) => el.tagName.toLowerCase() === 'g')
      .forEach((g) => {
        const lid = g.getAttribute('data-ll-layer') || g.getAttribute('id') || '';
        const meta = nextLayers.find((l) => l.id === lid);
        if (!meta) return;
        g.setAttribute('display', meta.visible ? 'inline' : 'none');
        const oldMeta = svgLayers.find((l) => l.id === lid);
        if (oldMeta && oldMeta.fill !== meta.fill) {
          g.querySelectorAll('[fill]').forEach((shape) => {
            const cur = shape.getAttribute('fill');
            if (cur && cur !== 'none') shape.setAttribute('fill', meta.fill);
          });
        }
      });

    const texts = Array.from(svgEl.querySelectorAll('text'));
    nextTexts.forEach((item) => {
      if (texts[item.index]) {
        texts[item.index].textContent = item.text;
      }
    });

    const serialized = DOMPurify.sanitize(new XMLSerializer().serializeToString(svgEl), {
      USE_PROFILES: { svg: true },
    });
    setSvgLayers(nextLayers);
    setSvgTextNodes(nextTexts);
    setRawSvg(serialized);
    setEditedSvg(serialized);
  };

  const handleGenerateSvg = async () => {
    if (!svgPrompt.trim() || svgLoading) return;
    setSvgLoading(true);
    setSvgError('');
    try {
      const res = await generateEditableSvgPoster({
        prompt: svgPrompt,
      });
      if (res.svgMarkup) {
        parseSanitizedSvgIntoControls(res.svgMarkup);
      }
    } catch (err) {
      setSvgError(err instanceof Error ? err.message : 'SVG generation failed.');
    } finally {
      setSvgLoading(false);
    }
  };

  const downloadSvgFile = () => {
    if (!editedSvg) return;
    const blob = new Blob([editedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lifelink-campaign-poster.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const TABS: { id: AIStudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'chat', label: 'Chatbot & Maps', icon: <Bot className="w-4 h-4" /> },
    { id: 'voice', label: 'Live Voice & Translate', icon: <Radio className="w-4 h-4" /> },
    { id: 'decisions', label: 'Decisions Triage', icon: <Scale className="w-4 h-4" /> },
    { id: 'semantic', label: 'Semantic Match', icon: <Sparkles className="w-4 h-4" /> },
    { id: 'docs', label: 'Doc Analyzer', icon: <FileText className="w-4 h-4" /> },
    { id: 'svg', label: 'Campaign SVG Studio', icon: <Layers className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">
            LIFE LINK AI Studio & Live Operations
          </h1>
          <p className="text-sm text-[#94A3B8] mt-1">
            Multi-model reasoning, Google Maps grounding, real-time speech translation, calibrated triage, semantic matching, document extraction, and editable campaign design.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2 text-xs font-medium text-white hover:border-[#8B5CF6] whitespace-nowrap self-start md:self-auto"
        >
          Back to Dashboard
        </button>
      </div>

      {/* Global Non-Medical Safety Notice */}
      <div className="rounded-xl border border-amber-800/40 bg-amber-950/20 p-3.5 flex items-start gap-2.5 text-xs text-amber-100">
        <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
        <span>
          AI tools assist donor discovery, language accessibility, document preparation, and hospital logistics across India. Never rely on AI for clinical crossmatching or donor medical eligibility—always verify with licensed doctors and blood bank staff (Emergency: 108 / 112).
        </span>
      </div>

      {/* Feature Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                active
                  ? 'bg-[#8B5CF6] text-white'
                  : 'border border-slate-800 bg-[#11182B] text-[#94A3B8] hover:text-white hover:border-slate-700'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ================= TAB 1: CHATBOT + MAPS GROUNDING ================= */}
      {activeTab === 'chat' && (
        <div className="rounded-2xl border border-slate-800 bg-[#11182B] overflow-hidden flex flex-col min-h-[580px]">
          <div className="p-4 border-b border-slate-800 bg-[#080B18]/60 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Gemini Model Depth</label>
              <select
                value={chatModel}
                onChange={(e) => setChatModel(e.target.value as ChatModelOption)}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
              >
                {CHAT_MODEL_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} · {opt.tierNote}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Assistant Role</label>
              <select
                value={chatMode}
                onChange={(e) => setChatMode(e.target.value as 'support' | 'request_guide' | 'hospital_ops')}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
              >
                <option value="support">Platform & Privacy Guide</option>
                <option value="request_guide">Emergency Request Coach</option>
                <option value="hospital_ops">Hospital / Blood Bank Ops</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-white cursor-pointer select-none border border-slate-700 rounded-lg px-3 py-2 bg-[#080B18] w-full">
                <input
                  type="checkbox"
                  checked={useMapsGrounding}
                  onChange={(e) => setUseMapsGrounding(e.target.checked)}
                  className="accent-[#3B82F6]"
                />
                <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span>Use Google Maps Data</span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={requestUserLocation}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-white hover:border-[#3B82F6] transition-colors flex items-center justify-center gap-1.5"
              >
                <Compass className="w-3.5 h-3.5 text-[#3B82F6]" />
                {coords ? 'GPS Attached' : 'Attach Approx Location'}
              </button>
            </div>
          </div>

          {coordStatus && (
            <div className="px-4 py-1.5 bg-[#080B18] border-b border-slate-800 text-[11px] text-[#94A3B8]">
              {coordStatus}
            </div>
          )}

          <div className="flex-1 p-4 md:p-6 space-y-4 overflow-y-auto max-h-[460px]">
            {chatMessages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-xl p-4 ${
                  m.role === 'user'
                    ? 'bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 ml-auto max-w-2xl text-white'
                    : 'bg-[#080B18] border border-slate-800 mr-auto max-w-3xl'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-[#94A3B8] mb-1.5">
                  <span>{m.role === 'user' ? 'You' : `LIFE LINK AI · ${m.model || chatModel}`}</span>
                </div>
                {m.role === 'user' ? (
                  <p className="text-sm text-white whitespace-pre-wrap">{m.text}</p>
                ) : (
                  <MarkdownBlock content={m.text} />
                )}

                {m.places && m.places.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-slate-800 space-y-1.5">
                    <div className="text-xs font-semibold text-[#3B82F6] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      Google Maps Verified Places
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {m.places.map((pl, pIdx) => (
                        <a
                          key={pIdx}
                          href={pl.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#11182B] px-3 py-2 text-xs text-slate-200 hover:border-[#3B82F6]"
                        >
                          <span className="truncate font-medium">{pl.name || pl.url}</span>
                          <ExternalLink className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {m.disclaimer && (
                  <div className="mt-2 pt-2 border-t border-slate-800/80 text-[11px] text-[#94A3B8]">
                    {m.disclaimer}
                  </div>
                )}
              </div>
            ))}
            {chatLoading && (
              <div className="rounded-xl p-4 bg-[#080B18] border border-slate-800 text-xs text-[#94A3B8] max-w-md">
                Synthesizing response with {chatModel}...
              </div>
            )}
            {chatError && (
              <div className="rounded-xl p-3 bg-red-950/40 border border-red-800/60 text-xs text-red-200">
                {chatError}
              </div>
            )}
          </div>

          <form onSubmit={handleChatSubmit} className="p-4 border-t border-slate-800 bg-[#080B18]/80 flex gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={
                useMapsGrounding
                  ? 'Ask: "Find licensed 24x7 blood banks and trauma hospitals in Vijayawada"'
                  : 'Ask about donor consent, platelet requests, hospital verification, or privacy...'
              }
              disabled={chatLoading}
              className="flex-1 rounded-lg border border-slate-700 bg-[#11182B] px-3.5 py-2.5 text-sm text-white placeholder:text-[#94A3B8]/60"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40 inline-flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          </form>
        </div>
      )}

      {/* ================= TAB 2: LIVE VOICE, TRANSLATION & TRANSCRIPTION ================= */}
      {activeTab === 'voice' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Real-Time Live Audio Suite</h2>
                <p className="text-xs text-[#94A3B8]">
                  Bidirectional 16kHz mic input and 24kHz PCM voice playback over authenticated WebSockets.
                </p>
              </div>
              <span className={`text-xs font-medium ${liveConnected ? 'text-emerald-400' : 'text-[#94A3B8]'}`}>
                {liveConnected ? 'Session Live' : liveConnecting ? 'Connecting...' : 'Idle'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-[#080B18] p-1 rounded-xl">
              {[
                { id: 'live' as const, label: 'Voice Conversation', model: 'gemini-4-live' },
                { id: 'translate' as const, label: 'Live Translation', model: 'gemini-4-live-translate' },
                { id: 'transcribe' as const, label: 'Live Captions', model: 'gemini-3.5-transcribe-live' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={liveConnected || liveConnecting}
                  onClick={() => setLiveMode(m.id)}
                  className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
                    liveMode === m.id ? 'bg-[#8B5CF6] text-white' : 'text-[#94A3B8] hover:text-white'
                  } disabled:opacity-60`}
                >
                  <div>{m.label}</div>
                  <div className="text-[10px] opacity-80 font-mono">{m.model}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {liveMode !== 'transcribe' && (
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1">Preset Voice</label>
                  <select
                    value={liveVoice}
                    disabled={liveConnected}
                    onChange={(e) => setLiveVoice(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
                  >
                    {LIVE_VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {liveMode === 'translate' && (
                <div>
                  <label className="block text-xs text-[#94A3B8] mb-1 flex items-center gap-1">
                    <Languages className="w-3.5 h-3.5 text-[#3B82F6]" />
                    Translate Spoken Audio Into
                  </label>
                  <select
                    value={translateTargetLang}
                    disabled={liveConnected}
                    onChange={(e) => setTranslateTargetLang(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
                  >
                    {LIVE_TRANSLATE_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!liveConnected ? (
                <button
                  type="button"
                  onClick={startLiveSession}
                  disabled={liveConnecting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] hover:bg-red-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  <Mic className="w-4 h-4" />
                  {liveConnecting ? 'Opening Live Session...' : 'Start Microphone Session'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={disconnectLiveSession}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-500/60 bg-red-950/40 px-5 py-2.5 text-sm font-semibold text-red-200 hover:bg-red-900/50"
                >
                  <MicOff className="w-4 h-4" />
                  End Live Session
                </button>
              )}
              <button
                type="button"
                onClick={() => setLiveLogs([])}
                className="rounded-lg border border-slate-700 px-3.5 py-2.5 text-xs text-[#94A3B8] hover:text-white"
              >
                Clear Transcript
              </button>
            </div>

            {liveMode === 'live' && liveConnected && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={liveQuickText}
                  onChange={(e) => setLiveQuickText(e.target.value)}
                  placeholder="Optional: inject typed text prompt mid-conversation..."
                  className="flex-1 rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (liveQuickText.trim() && wsRef.current?.readyState === WebSocket.OPEN) {
                      wsRef.current.send(JSON.stringify({ text: liveQuickText.trim() }));
                      setLiveLogs((prev) => [...prev, { speaker: 'You (Text)', text: liveQuickText.trim() }]);
                      setLiveQuickText('');
                    }
                  }}
                  className="rounded-lg bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white"
                >
                  Send Text
                </button>
              </div>
            )}

            {liveError && (
              <div className="rounded-lg bg-red-950/40 border border-red-800/60 p-3 text-xs text-red-200">
                {liveError}
              </div>
            )}

            <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 h-64 overflow-y-auto space-y-2.5">
              {liveLogs.length === 0 && !liveInterim ? (
                <div className="text-xs text-[#94A3B8]">
                  Start a live microphone session to converse with Gemini Live, interpret across Indian languages, or capture live transcripts.
                </div>
              ) : (
                <>
                  {liveLogs.map((entry, idx) => (
                    <div key={idx} className="text-xs leading-relaxed">
                      <span className="font-semibold text-[#8B5CF6]">{entry.speaker}: </span>
                      <span className="text-slate-200">{entry.text}</span>
                    </div>
                  ))}
                  {liveInterim && (
                    <div className="text-xs text-slate-400 italic">Listening: {liveInterim}</div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Recorded Audio / Uploaded Audio File Transcription (gemini-3.5-transcribe) */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Volume2 className="w-5 h-5 text-[#3B82F6]" />
              <div>
                <h2 className="font-display text-lg font-bold text-white">Pre-Recorded Audio Transcription</h2>
                <p className="text-xs text-[#94A3B8]">gemini-3.5-transcribe · Upload voicemail or record voice note</p>
              </div>
            </div>

            <div className="space-y-3">
              <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#080B18] p-5 cursor-pointer hover:border-[#3B82F6] transition-colors">
                <Upload className="w-6 h-6 text-[#3B82F6] mb-2" />
                <span className="text-xs font-medium text-white">Upload Audio File (.mp3, .wav, .webm, .ogg, .m4a)</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={toggleVoiceNoteRecord}
                disabled={audioFileBusy}
                className={`w-full rounded-lg px-4 py-2.5 text-xs font-semibold flex items-center justify-center gap-2 ${
                  recordingClip
                    ? 'bg-[#EF4444] text-white'
                    : 'border border-slate-700 bg-[#080B18] text-white hover:border-[#8B5CF6]'
                }`}
              >
                {recordingClip ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {recordingClip ? 'Stop Recording & Transcribe' : 'Record Voice Note Clip'}
              </button>
            </div>

            {audioFileBusy && <div className="text-xs text-[#94A3B8]">Transcribing audio via Gemini 3.5 Transcribe...</div>}
            {audioFileError && (
              <div className="rounded-lg bg-red-950/40 border border-red-800/60 p-3 text-xs text-red-200">
                {audioFileError}
              </div>
            )}
            {audioFileTranscript && (
              <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 space-y-2">
                <div className="text-xs font-semibold text-[#3B82F6]">Audio Transcript</div>
                <p className="text-sm text-slate-200 whitespace-pre-wrap">{audioFileTranscript}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 3: DECISIONS TRIAGE & SCORING (gemini-decision-2) ================= */}
      {activeTab === 'decisions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Calibrated Triage & Scoring</h2>
              <p className="text-xs text-[#94A3B8]">
                Evaluates request completeness, emergency signals, coordination routing, and urgency score using gemini-decision-2.
              </p>
            </div>

            {requestsList.length > 0 && (
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Load Live Blood Request (Optional)</label>
                <select
                  value={selectedReqId}
                  onChange={(e) => setSelectedReqId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
                >
                  <option value="">Use Custom Scenario Below</option>
                  {requestsList.map((r) => (
                    <option key={r.requestId} value={r.requestId}>
                      {r.bloodGroup} · {r.unitsRequired}u · {r.hospitalName} ({r.city}) [{r.urgency}]
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Request Scenario / Attendant Details</label>
              <textarea
                rows={5}
                value={decisionScenario}
                onChange={(e) => setDecisionScenario(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-white"
              />
            </div>

            <button
              type="button"
              onClick={handleRunDecision}
              disabled={decisionLoading}
              className="w-full rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {decisionLoading ? 'Scoring with gemini-decision-2...' : 'Run Calibrated Evaluation'}
            </button>

            {decisionError && (
              <div className="rounded-lg bg-red-950/40 border border-red-800/60 p-3 text-xs text-red-200">
                {decisionError}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-5">
            {!decisionResult ? (
              <div className="text-sm text-[#94A3B8] py-12 text-center">
                Run an evaluation on a live request or custom scenario to view calibrated probabilities and rubric scores.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {decisionResult.answers.has_hospital_and_units && (
                    <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 space-y-2">
                      <div className="text-xs text-[#94A3B8]">Hospital & Location Completeness</div>
                      <div className="text-2xl font-bold text-white font-mono-tabular">
                        {Math.round(decisionResult.answers.has_hospital_and_units.noul * 100)}%
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-[#3B82F6]"
                          style={{ width: `${Math.round(decisionResult.answers.has_hospital_and_units.noul * 100)}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        Confidence: {Math.round(decisionResult.answers.has_hospital_and_units.confidence * 100)}%
                      </div>
                    </div>
                  )}

                  {decisionResult.answers.immediate_emergency_signal && (
                    <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 space-y-2">
                      <div className="text-xs text-[#94A3B8]">Immediate Emergency Signal</div>
                      <div className="text-2xl font-bold text-[#EF4444] font-mono-tabular">
                        {Math.round(decisionResult.answers.immediate_emergency_signal.noul * 100)}%
                      </div>
                      <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-[#EF4444]"
                          style={{ width: `${Math.round(decisionResult.answers.immediate_emergency_signal.noul * 100)}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-[#94A3B8]">
                        Confidence: {Math.round(decisionResult.answers.immediate_emergency_signal.confidence * 100)}%
                      </div>
                    </div>
                  )}
                </div>

                {decisionResult.answers.coordination_route && (
                  <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Recommended Coordination Workflow</span>
                      <span className="text-xs font-mono-tabular text-[#8B5CF6]">
                        {decisionResult.answers.coordination_route.choice} ({Math.round(decisionResult.answers.coordination_route.confidence * 100)}%)
                      </span>
                    </div>
                    <div className="space-y-2">
                      {Object.entries(decisionResult.answers.coordination_route.probabilities).map(([k, p]) => (
                        <div key={k} className="space-y-1">
                          <div className="flex justify-between text-xs text-[#94A3B8]">
                            <span>{k}</span>
                            <span className="font-mono-tabular">{Math.round(p * 100)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div className="h-full bg-[#8B5CF6]" style={{ width: `${Math.round(p * 100)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {decisionResult.answers.triage_priority_score && (
                  <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">Ordered Urgency Rubric Score (0–4 Scale)</span>
                      <span className="text-lg font-bold text-[#EF4444] font-mono-tabular">
                        {decisionResult.answers.triage_priority_score.score.toFixed(2)} / 4.00
                      </span>
                    </div>
                    <div className="text-xs text-[#94A3B8] space-y-1 pt-1">
                      {Object.entries(decisionResult.answers.triage_priority_score.legend || {}).map(([idx, label]) => (
                        <div key={idx} className="flex justify-between gap-2">
                          <span className="truncate">
                            Level {idx}: {label}
                          </span>
                          <span className="font-mono-tabular text-slate-300 shrink-0">
                            {Math.round((decisionResult.answers.triage_priority_score?.probabilities?.[idx] ?? 0) * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="text-xs text-[#94A3B8]">{decisionResult.disclaimer}</div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 4: SEMANTIC SEARCH & MATCH (gemini-embedding-2) ================= */}
      {activeTab === 'semantic' && (
        <div className="rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Multimodal Semantic Search & Match</h2>
            <p className="text-xs text-[#94A3B8]">
              Ranks live donors, active requests, or verified Indian hospitals by cosine similarity using gemini-embedding-2.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label className="block text-xs text-[#94A3B8] mb-1">Target Records</label>
              <select
                value={semanticScope}
                onChange={(e) => setSemanticScope(e.target.value as 'donors' | 'requests' | 'hospitals')}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-xs text-white"
              >
                <option value="donors">Consented Donors</option>
                <option value="requests">Blood Requests</option>
                <option value="hospitals">Verified Hospitals</option>
              </select>
            </div>
            <div className="md:col-span-6">
              <label className="block text-xs text-[#94A3B8] mb-1">Semantic Query</label>
              <input
                type="text"
                value={semanticQuery}
                onChange={(e) => setSemanticQuery(e.target.value)}
                placeholder="Describe ideal donor zone, hospital screening need, or blood component..."
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div className="md:col-span-3 flex items-end gap-2">
              <label className="flex-1 rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-xs text-[#94A3B8] hover:text-white cursor-pointer text-center truncate">
                {semanticFile ? semanticFile.name : '+ Image / Audio'}
                <input type="file" accept="image/*,audio/*" onChange={handleSemanticMedia} className="hidden" />
              </label>
              <button
                type="button"
                onClick={handleRunSemanticMatch}
                disabled={semanticLoading}
                className="rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap disabled:opacity-50"
              >
                <Search className="w-4 h-4 inline mr-1" />
                {semanticLoading ? 'Ranking...' : 'Rank'}
              </button>
            </div>
          </div>

          {semanticError && (
            <div className="rounded-lg bg-red-950/40 border border-red-800/60 p-3 text-xs text-red-200">
              {semanticError}
            </div>
          )}

          {semanticMatches.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {semanticMatches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-slate-800 bg-[#080B18] p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{m.title}</div>
                    <div className="text-xs text-[#94A3B8] mt-0.5 truncate">{m.subtitle}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-sm font-bold text-[#8B5CF6] font-mono-tabular">{m.matchPercent}%</div>
                      <div className="text-[10px] text-[#94A3B8]">Similarity</div>
                    </div>
                    {m.donor && onSelectDonor && (
                      <button
                        type="button"
                        onClick={() => onSelectDonor(m.donor!)}
                        className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-white hover:border-[#8B5CF6]"
                      >
                        View
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 5: DOCUMENT & FILE ANALYZER ================= */}
      {activeTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Document & Report Analyzer</h2>
              <p className="text-xs text-[#94A3B8]">
                Upload blood requisition slips, hospital stock spreadsheets, donor drive decks, or license PDFs (.pdf, .docx, .xlsx, .pptx).
              </p>
            </div>

            <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#080B18] p-6 cursor-pointer hover:border-[#8B5CF6] transition-colors text-center">
              <Upload className="w-6 h-6 text-[#8B5CF6] mb-2" />
              <span className="text-xs font-medium text-white">
                {docFile ? `Selected: ${docFile.name}` : 'Select .pdf, .docx, .xlsx, or .pptx'}
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                onChange={handleDocUpload}
                className="hidden"
              />
            </label>

            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Analysis Mode</label>
              <select
                value={docTask}
                onChange={(e) => setDocTask(e.target.value as 'summarize' | 'extract' | 'qa')}
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-xs text-white"
              >
                <option value="extract">Extract Structured Blood Bank / Request Fields</option>
                <option value="summarize">Summarize Key Points & Obligations</option>
                <option value="qa">Answer Grounded Question About Document</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#94A3B8] mb-1">Question / Custom Focus</label>
              <input
                type="text"
                value={docQuestion}
                onChange={(e) => setDocQuestion(e.target.value)}
                placeholder="e.g., How many PRBC and Platelet units are listed?"
                className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
              />
            </div>

            <button
              type="button"
              onClick={handleAnalyzeDoc}
              disabled={!docFile || docLoading}
              className="w-full rounded-lg bg-[#3B82F6] hover:bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {docLoading ? 'Analyzing Document...' : 'Analyze with Gemini 4 Hydrogen'}
            </button>

            {docError && (
              <div className="rounded-lg bg-red-950/40 border border-red-800/60 p-3 text-xs text-red-200">
                {docError}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#11182B] p-5">
            {!docOutput ? (
              <div className="text-sm text-[#94A3B8] py-12 text-center">
                Upload a hospital requisition, inventory sheet, or compliance document to inspect extracted fields and grounded answers.
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#3B82F6]">Document Extraction · {docFile?.name}</div>
                <div className="rounded-xl border border-slate-800 bg-[#080B18] p-4 max-h-[480px] overflow-y-auto">
                  <MarkdownBlock content={docOutput} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 6: EDITABLE SVG LAYER STUDIO ================= */}
      {activeTab === 'svg' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Editable SVG Campaign Poster Studio</h2>
              <p className="text-xs text-[#94A3B8]">
                Generate blood drive posters and awareness cards with inspectable, recolorable vector SVG layers (free-tier Gemini 4 Hydrogen).
              </p>
            </div>

            <textarea
              rows={3}
              value={svgPrompt}
              onChange={(e) => setSvgPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2 text-sm text-white"
            />

            <button
              type="button"
              onClick={handleGenerateSvg}
              disabled={svgLoading}
              className="w-full rounded-lg bg-[#8B5CF6] hover:bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {svgLoading ? 'Generating Vector SVG...' : 'Generate Layered SVG'}
            </button>

            {svgError && (
              <div className="rounded-lg bg-red-950/40 border border-red-800/60 p-3 text-xs text-red-200">
                {svgError}
              </div>
            )}

            {/* Layer Controls */}
            {svgLayers.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[#8B5CF6]" />
                  SVG Layer Stack ({svgLayers.length})
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {svgLayers.map((layer, idx) => (
                    <div
                      key={layer.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#080B18] px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate text-slate-200 flex-1">{layer.label}</span>
                      <input
                        type="color"
                        value={layer.fill}
                        onChange={(e) => {
                          const next = svgLayers.map((l) =>
                            l.id === layer.id ? { ...l, fill: e.target.value } : l
                          );
                          applySvgEdits(next, svgTextNodes);
                        }}
                        aria-label={`Color ${layer.label}`}
                        className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = svgLayers.map((l) =>
                            l.id === layer.id ? { ...l, visible: !l.visible } : l
                          );
                          applySvgEdits(next, svgTextNodes);
                        }}
                        className="p-1 text-[#94A3B8] hover:text-white"
                      >
                        {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => applySvgEdits(svgLayers, svgTextNodes, { idx, dir: -1 })}
                        className="p-1 text-[#94A3B8] hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === svgLayers.length - 1}
                        onClick={() => applySvgEdits(svgLayers, svgTextNodes, { idx, dir: 1 })}
                        className="p-1 text-[#94A3B8] hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Text Node Editor */}
            {svgTextNodes.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="text-xs font-semibold text-white">Live SVG Text Copy</div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {svgTextNodes.map((tn) => (
                    <input
                      key={tn.index}
                      type="text"
                      value={tn.text}
                      onChange={(e) => {
                        const next = svgTextNodes.map((x) =>
                          x.index === tn.index ? { ...x, text: e.target.value } : x
                        );
                        applySvgEdits(svgLayers, next);
                      }}
                      className="w-full rounded-lg border border-slate-800 bg-[#080B18] px-2.5 py-1.5 text-xs text-white"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-[#11182B] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Interactive Canvas Preview</span>
              {editedSvg && (
                <button
                  type="button"
                  onClick={downloadSvgFile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3B82F6] hover:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export .SVG
                </button>
              )}
            </div>

            {editedSvg ? (
              <div
                className="rounded-xl border border-slate-800 bg-[#080B18] p-4 flex items-center justify-center overflow-auto [&>svg]:max-w-full [&>svg]:max-h-[460px]"
                dangerouslySetInnerHTML={{
                  __html: DOMPurify.sanitize(editedSvg, { USE_PROFILES: { svg: true } }),
                }}
              />
            ) : (
              <div className="rounded-xl border border-slate-800 bg-[#080B18] p-12 text-center text-sm text-[#94A3B8]">
                Generate a blood donation camp poster or emblem to inspect, toggle, recolor, reorder SVG layers, and edit text live.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
