import type http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { type LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import {
  MEDICAL_SAFETY_SYSTEM_INSTRUCTION,
  getGeminiClients,
  verifyFirebaseTokenString,
} from './geminiClients.ts';

const LIVE_WS_PATHS = new Set(['/api/ws/live', '/api/ws/translate', '/api/ws/transcribe']);

export function attachLiveWebSockets(httpServer: http.Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });

  httpServer.on('upgrade', async (req, socket, head) => {
    let pathname = '';
    let searchParams = new URLSearchParams();
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      pathname = parsed.pathname;
      searchParams = parsed.searchParams;
    } catch {
      return;
    }

    if (!LIVE_WS_PATHS.has(pathname)) {
      return;
    }

    const token = searchParams.get('token') || '';
    try {
      await verifyFirebaseTokenString(token);
    } catch {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (clientWs) => {
      void handleLiveClient(clientWs, pathname, searchParams);
    });
  });
}

async function handleLiveClient(clientWs: WebSocket, pathname: string, params: URLSearchParams) {
  const clients = getGeminiClients();
  if (!clients) {
    clientWs.send(JSON.stringify({ error: 'Gemini API key is not configured on the server.' }));
    clientWs.close(1011, 'Gemini not configured');
    return;
  }

  let closedByClient = false;
  let session: Awaited<ReturnType<typeof clients.liveAi.live.connect>> | null = null;

  const safeSend = (payload: Record<string, unknown>) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  try {
    if (pathname === '/api/ws/live') {
      const rawVoice = params.get('voice') || 'Zephyr';
      const voiceName = /^[a-zA-Z]{2,24}$/.test(rawVoice) ? rawVoice : 'Zephyr';
      const rawLang = params.get('lang') || 'en';
      const language = /^[a-zA-Z-]{2,12}$/.test(rawLang) ? rawLang : 'en';
      const thinking = params.get('thinking') || 'minimal';

      session = await clients.liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          ...(thinking === 'low' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          systemInstruction: `${MEDICAL_SAFETY_SYSTEM_INSTRUCTION}\nSpeak clearly and concisely for voice conversations. Preferred language code: ${language}.`,
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true, mode: 'live', model: 'gemini-4-live' });
          },
          onmessage: (message: LiveServerMessage) => {
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              safeSend({ inputTranscript: sc.inputTranscription.text });
            }
            if (sc?.outputTranscription?.text) {
              safeSend({ outputTranscript: sc.outputTranscription.text });
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (sc?.interrupted) {
              safeSend({ interrupted: true });
            }
            if (sc?.turnComplete) {
              safeSend({ turnComplete: true });
            }
          },
          onerror: (err) => {
            safeSend({ error: err.message || 'Live voice session error.' });
          },
          onclose: () => {
            if (!closedByClient && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } else if (pathname === '/api/ws/translate') {
      const targetLanguageCode = params.get('targetLang') || 'hi';
      const presetVoice = params.get('voice') || '';

      // gemini-4-live-translate: dedicated interpreter pipeline — NO tools, NO thinkingConfig, NO text/video inputs
      session = await clients.liveAi.live.connect({
        model: 'gemini-4-live-translate',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
          ...(presetVoice
            ? {
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: presetVoice } },
                },
              }
            : {}),
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true, mode: 'translate', model: 'gemini-4-live-translate', targetLanguageCode });
          },
          onmessage: (message: LiveServerMessage) => {
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              safeSend({ inputTranscript: sc.inputTranscription.text });
            }
            if (sc?.outputTranscription?.text) {
              safeSend({ outputTranscript: sc.outputTranscription.text });
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({ audio: part.inlineData.data });
              }
            }
            if (sc?.interrupted) {
              safeSend({ interrupted: true });
            }
          },
          onerror: (err) => {
            safeSend({ error: err.message || 'Live translation session error.' });
          },
          onclose: () => {
            if (!closedByClient && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    } else if (pathname === '/api/ws/transcribe') {
      const langParam = params.get('lang') || '';
      const languageCodes = langParam && langParam !== 'auto' ? [langParam] : [];

      session = await clients.liveAi.live.connect({
        model: 'gemini-3.5-transcribe-live',
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes,
          },
        },
        callbacks: {
          onopen: () => {
            safeSend({ ready: true, mode: 'transcribe', model: 'gemini-3.5-transcribe-live' });
          },
          onmessage: (message: LiveServerMessage) => {
            const sc = message.serverContent;
            if (sc?.interimInputTranscription?.text) {
              safeSend({ interimTranscript: sc.interimInputTranscription.text });
            }
            if (sc?.inputTranscription?.text) {
              safeSend({ transcript: sc.inputTranscription.text });
            }
          },
          onerror: (err) => {
            safeSend({ error: err.message || 'Live transcription session error.' });
          },
          onclose: () => {
            if (!closedByClient && clientWs.readyState === WebSocket.OPEN) {
              clientWs.close();
            }
          },
        },
      });
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to start Gemini Live session.';
    safeSend({ error: msg });
    clientWs.close(1011, 'Upstream Live connection failed');
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session) return;
    try {
      const msg = JSON.parse(raw.toString()) as { audio?: unknown; text?: unknown };
      if (typeof msg.audio === 'string' && msg.audio.length > 0 && msg.audio.length <= 256_000) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (typeof msg.text === 'string' && msg.text.trim().length > 0 && msg.text.length <= 2000 && pathname === '/api/ws/live') {
        session.sendRealtimeInput({ text: msg.text.trim() });
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  clientWs.on('close', () => {
    closedByClient = true;
    try {
      session?.close();
    } catch {
      // Ignore close race
    }
  });
}
