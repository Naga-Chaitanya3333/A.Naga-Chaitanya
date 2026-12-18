import React, { useState } from 'react';
import { Bot, X, Send, ShieldAlert, Languages, MapPin, ExternalLink, Sparkles } from 'lucide-react';
import { ChatModelOption, GroundedPlaceLink, sendGeminiChat } from '../services/geminiService';
import { useAuth } from '../hooks/useAuth';
import { ScreenRoute } from '../types/models';
import { MarkdownBlock } from './MarkdownBlock';

interface Props {
  open: boolean;
  onClose: () => void;
  defaultMode?: 'request_guide' | 'support' | 'translate';
  onOpenAIHub?: () => void;
  onNavigate?: (route: ScreenRoute) => void;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
  model?: string;
  places?: GroundedPlaceLink[];
  disclaimer?: string;
}

export const AIAssistantDrawer: React.FC<Props> = ({
  open,
  onClose,
  defaultMode = 'support',
  onOpenAIHub,
}) => {
  const { firebaseUser, language } = useAuth();
  const [mode, setMode] = useState<'request_guide' | 'support' | 'hospital_ops'>(
    defaultMode === 'translate' ? 'support' : defaultMode
  );
  const [model, setModel] = useState<ChatModelOption>('gemini-4-hydrogen');
  const [useMapsGrounding, setUseMapsGrounding] = useState(false);
  const [lang, setLang] = useState<string>(language);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [prevInteractionId, setPrevInteractionId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      model: 'gemini-4-hydrogen',
      text: 'Namaste! I am the **LIFE LINK AI** assistant. Pick a Gemini model depth, ask multi-turn questions in English or Indian languages, or enable **Maps Grounding** to discover nearby licensed blood banks.',
      disclaimer: 'AI Guidance Only — Not Medical Advice. Always consult your treating hospital and licensed blood bank.',
    },
  ]);

  if (!open) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;
    if (!firebaseUser) {
      setError('Please sign in to chat with the LIFE LINK AI assistant.');
      return;
    }
    const prompt = input.trim();
    setInput('');
    setError('');
    const nextHistory = [...messages, { role: 'user' as const, text: prompt }];
    setMessages(nextHistory);
    setLoading(true);
    try {
      const res = await sendGeminiChat({
        message: prompt,
        model,
        mode,
        language: lang,
        useMapsGrounding,
        previousInteractionId: prevInteractionId,
        history: messages.map((m) => ({ role: m.role, text: m.text })),
      });
      if (res.interactionId) {
        setPrevInteractionId(res.interactionId);
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          model: res.model,
          text: res.reply,
          places: res.places,
          disclaimer: res.disclaimer,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant unavailable right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#080B18] border-l border-slate-800 h-full flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#11182B]">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-[#8B5CF6]" />
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">LIFE LINK AI Assistant</h2>
              <p className="text-xs text-[#94A3B8]">Multi-Model Gemini & Maps Grounding</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Assistant"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-800 bg-[#11182B]/60 space-y-2.5">
          <div className="flex items-center gap-1.5 bg-[#080B18] p-1 rounded-lg">
            {[
              { id: 'support' as const, label: 'Platform Help' },
              { id: 'request_guide' as const, label: 'Request Guide' },
              { id: 'hospital_ops' as const, label: 'Hospital Ops' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === tab.id ? 'bg-[#8B5CF6] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <select
              value={model}
              onChange={(e) => setModel(e.target.value as ChatModelOption)}
              aria-label="Gemini Model"
              className="rounded-md border border-slate-700 bg-[#080B18] px-2 py-1.5 text-xs text-[#F8FAFC]"
            >
              <option value="gemini-3.5-flash-lite">Flash Lite (Fast)</option>
              <option value="gemini-4-hydrogen">4 Hydrogen (Balanced)</option>
            </select>

            <div className="flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value)}
                aria-label="Response Language"
                className="w-full rounded-md border border-slate-700 bg-[#080B18] px-2 py-1.5 text-xs text-[#F8FAFC]"
              >
                <option value="en">English</option>
                <option value="hi">Hindi (हिन्दी)</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="ta">Tamil (தமிழ்)</option>
                <option value="kn">Kannada (ಕನ್ನಡ)</option>
                <option value="mr">Marathi (मराठी)</option>
                <option value="bn">Bengali (বাংলা)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[#94A3B8] cursor-pointer">
              <input
                type="checkbox"
                checked={useMapsGrounding}
                onChange={(e) => setUseMapsGrounding(e.target.checked)}
                className="accent-[#3B82F6]"
              />
              <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
              <span>Maps Grounding</span>
            </label>

            {onOpenAIHub && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAIHub();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B5CF6] hover:text-purple-300"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Open Live & AI Studio
              </button>
            )}
          </div>
        </div>

        <div className="px-4 py-2.5 bg-red-950/30 border-b border-red-900/40 flex items-start gap-2 text-xs text-red-200">
          <ShieldAlert className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
          <span>
            AI is not a doctor. Compatibility, blood components, and donor eligibility must be verified by your treating hospital and licensed blood bank.
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`rounded-xl p-3.5 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#F8FAFC] ml-8'
                  : 'bg-[#11182B] border border-slate-800 text-[#F8FAFC] mr-4'
              }`}
            >
              {m.role === 'user' ? (
                <div className="whitespace-pre-wrap">{m.text}</div>
              ) : (
                <MarkdownBlock content={m.text} />
              )}

              {m.places && m.places.length > 0 && (
                <div className="mt-2 pt-2 border-t border-slate-800 space-y-1">
                  {m.places.map((pl, idx) => (
                    <a
                      key={idx}
                      href={pl.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between text-xs text-[#3B82F6] hover:underline"
                    >
                      <span className="truncate">{pl.name || pl.url}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 ml-1" />
                    </a>
                  ))}
                </div>
              )}

              {m.disclaimer && (
                <div className="mt-2 pt-2 border-t border-slate-800 text-[11px] text-[#94A3B8]">
                  {m.disclaimer}
                </div>
              )}
            </div>
          ))}
          {loading && (
            <div className="rounded-xl p-3.5 bg-[#11182B] border border-slate-800 text-xs text-[#94A3B8] mr-8">
              Generating platform guidance with {model}...
            </div>
          )}
          {error && (
            <div className="rounded-xl p-3 bg-red-950/40 border border-red-800/60 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>

        <form onSubmit={handleSend} className="p-4 border-t border-slate-800 bg-[#11182B] flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={firebaseUser ? 'Ask about blood banks, requests, or privacy...' : 'Sign in to ask the AI assistant...'}
            disabled={!firebaseUser || loading}
            className="flex-1 rounded-lg border border-slate-700 bg-[#080B18] px-3 py-2.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!firebaseUser || loading || !input.trim()}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg bg-[#8B5CF6] text-white hover:bg-[#7C3AED] disabled:opacity-40 transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
