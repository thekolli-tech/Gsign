import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Sparkles,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Trash2,
  Plus,
  RefreshCw,
  Square,
  History,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Check,
  SlidersHorizontal,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { SupportedLanguage, SUPPORTED_LANGUAGES, t } from '../../utils/i18n';
import { normalizeAiLanguage, shouldSendOnKeyDown } from '../../utils/aiChatHelpers';
import { AgreementRiskReviewPanel } from './AgreementRiskReviewPanel';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  action_type?: string;
  action_payload?: any;
  provider?: 'gemini' | 'fallback';
  model?: string;
  isError?: boolean;
  retryPrompt?: string;
  created_at: string;
}

/**
 * Lightweight, safe Markdown & Code renderer for AI responses
 */
const FormattedMessageContent: React.FC<{ content: string; isUser?: boolean }> = ({
  content,
  isUser,
}) => {
  if (!content) return null;

  // Split by fenced code blocks ```...```
  const segments = content.split(/(```[\s\S]*?```)/g);

  const renderInline = (text: string, keyPrefix: string) => {
    // Handle inline code `...` and bold **...**
    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return tokens.map((tok, idx) => {
      if (tok.startsWith('`') && tok.endsWith('`') && tok.length >= 2) {
        return (
          <code
            key={`${keyPrefix}-${idx}`}
            className={`px-1 py-0.5 rounded font-mono text-[11px] ${
              isUser
                ? 'bg-white/20 text-white'
                : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-900 dark:text-slate-100'
            }`}
          >
            {tok.slice(1, -1)}
          </code>
        );
      }
      if (tok.startsWith('**') && tok.endsWith('**') && tok.length >= 4) {
        return (
          <strong key={`${keyPrefix}-${idx}`} className="font-semibold">
            {tok.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${idx}`}>{tok}</React.Fragment>;
    });
  };

  return (
    <div className="space-y-2 break-words">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const inner = seg.slice(3, -3).replace(/^\w*\n/, '');
          return (
            <pre
              key={`code-${sIdx}`}
              className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto border border-slate-700"
            >
              <code>{inner}</code>
            </pre>
          );
        }

        return (
          <div key={`txt-${sIdx}`} className="whitespace-pre-wrap">
            {renderInline(seg, `seg-${sIdx}`)}
          </div>
        );
      })}
    </div>
  );
};

interface AiFormField {
  key: string;
  label: string;
  type: 'text' | 'email' | 'number' | 'date' | 'select' | 'textarea';
  placeholder?: string;
  required?: boolean;
  value?: string | number;
  options?: string[];
}

/**
 * Interactive inline form rendered when the AI needs structured details from the user
 */
const InteractiveAiFormCard: React.FC<{
  title?: string;
  templateType?: string;
  fields: AiFormField[];
  disabled?: boolean;
  onSubmit: (summaryText: string) => void;
}> = ({ title, templateType, fields, disabled, onSubmit }) => {
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const f of fields) {
      init[f.key] = f.value !== undefined && f.value !== null ? String(f.value) : '';
    }
    return init;
  });
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitted || disabled) return;

    for (const f of fields) {
      if (f.required && !String(values[f.key] || '').trim()) {
        setFormError(`Please enter ${f.label}`);
        return;
      }
    }
    setFormError('');
    setSubmitted(true);

    const lines = fields
      .filter((f) => String(values[f.key] || '').trim() !== '')
      .map((f) => `${f.label}: ${String(values[f.key]).trim()}`);

    const header = templateType ? `Agreement Type: ${templateType}\n` : '';
    onSubmit(`${header}${lines.join('\n')}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-3 shadow-xs"
    >
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <span className="flex items-center gap-1.5 font-semibold text-xs text-brand-700 dark:text-brand-400">
          <FileText size={13} />
          {title || (templateType ? `${templateType} Details` : 'Provide Details')}
        </span>
        {submitted && (
          <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-medium">
            <CheckCircle2 size={10} />
            Submitted
          </span>
        )}
      </div>

      {formError && (
        <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-300">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {fields.map((field) => {
          const isFullWidth = field.type === 'textarea';
          return (
            <div key={field.key} className={isFullWidth ? 'sm:col-span-2' : ''}>
              <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                {field.label}
                {field.required && <span className="text-rose-500 ml-0.5">*</span>}
              </label>
              {field.type === 'select' && Array.isArray(field.options) && field.options.length > 0 ? (
                <select
                  value={values[field.key] || ''}
                  disabled={submitted || disabled}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-brand-600 disabled:opacity-60"
                >
                  <option value="">Select...</option>
                  {field.options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea
                  rows={2}
                  value={values[field.key] || ''}
                  disabled={submitted || disabled}
                  placeholder={field.placeholder || ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-brand-600 disabled:opacity-60"
                />
              ) : (
                <input
                  type={field.type || 'text'}
                  value={values[field.key] || ''}
                  disabled={submitted || disabled}
                  placeholder={field.placeholder || ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-brand-600 disabled:opacity-60"
                />
              )}
            </div>
          );
        })}
      </div>

      {!submitted && (
        <div className="pt-1 flex justify-end">
          <button
            type="submit"
            disabled={disabled}
            className="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
          >
            <Send size={12} />
            <span>Submit Details &amp; Generate Draft</span>
          </button>
        </div>
      )}
    </form>
  );
};

export const AIAssistantView: React.FC = () => {
  const { addToast, createAgreement, setActiveView } = useApp();
  const [aiMode, setAiMode] = useState<'chat' | 'risk_review'>('chat');

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am your GSIGN AI Assistant by GENEMAX. I can help you draft agreements, analyze clauses, query pending documents, and answer any questions in English, తెలుగు, हिन्दी, தமிழ், or ಕನ್ನಡ. How can I help you today?',
      created_at: new Date().toISOString(),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<any[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openSubmenu, setOpenSubmenu] = useState<'ui' | 'ai' | 'document' | 'history' | null>(null);
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);
  const [dynamicPrompts, setDynamicPrompts] = useState<string[]>([
    'Create an employee agreement',
    'Prepare an NDA',
    'Show my pending agreements',
    'Tell me about Genemax & GSIGN',
  ]);

  // 3 Independent Language Settings
  const [interfaceLang, setInterfaceLang] = useState<SupportedLanguage>('en');
  const [aiLang, setAiLang] = useState<SupportedLanguage>('en');
  const [agreementLang, setAgreementLang] = useState<SupportedLanguage>('en');

  // Refs for synchronous race-free state & focus
  const aiLangRef = useRef<SupportedLanguage>(aiLang);
  const agreementLangRef = useRef<SupportedLanguage>(agreementLang);
  const conversationIdRef = useRef<string | undefined>(conversationId);
  const inFlightRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Speech Recognition (AI Voice Assistant)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    aiLangRef.current = aiLang;
  }, [aiLang]);

  useEffect(() => {
    agreementLangRef.current = agreementLang;
  }, [agreementLang]);

  useEffect(() => {
    conversationIdRef.current = conversationId;
  }, [conversationId]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  useEffect(() => {
    void loadConversations();
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      setOpenSubmenu(null);
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  // Auto-resize textarea height cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [inputPrompt]);

  const loadConversations = async () => {
    try {
      const list = await api.getAiConversations();
      setConversations(Array.isArray(list) ? list : []);
    } catch {
      // ignore
    }
  };

  const handleSelectConversation = async (id: string) => {
    try {
      setLoading(true);
      const msgs = await api.getAiConversationMessages(id);
      setConversationId(id);
      conversationIdRef.current = id;
      if (Array.isArray(msgs) && msgs.length > 0) {
        setMessages(
          msgs.map((m: any) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            action_type: m.action_type,
            action_payload: m.action_payload,
            created_at: m.created_at,
          })),
        );
      }
      setMenuOpen(false);
      setOpenSubmenu(null);
    } catch (err: any) {
      addToast('History Error', err.message || 'Failed to load conversation.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await api.deleteAiConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        startNewConversation();
      }
      setConfirmClearId(null);
      addToast('Deleted', 'Conversation deleted.', 'info');
    } catch (err: any) {
      addToast('Error', err.message || 'Failed to delete conversation.', 'error');
    }
  };

  // Initialize Speech Recognition if supported
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = false;
      recognition.interimResults = false;

      const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === aiLang);
      recognition.lang = langObj?.speechCode || 'en-IN';

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }
  }, [aiLang]);

  const toggleVoiceListening = () => {
    if (!recognitionRef.current) {
      addToast(
        'Speech Recognition Unavailable',
        'Your browser does not support Web Speech API. Please type your command.',
        'info',
      );
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        const langObj = SUPPORTED_LANGUAGES.find((l) => l.code === aiLang);
        recognitionRef.current.lang = langObj?.speechCode || 'en-IN';
        recognitionRef.current.start();
        setIsListening(true);
      } catch {
        setIsListening(false);
      }
    }
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    inFlightRef.current = false;
    setLoading(false);
  };

  const handleSendMessage = async (textToSend?: string, isRetry = false) => {
    if (inFlightRef.current) return;

    const rawText = textToSend !== undefined ? textToSend : inputPrompt;
    const query = rawText.trim();
    if (!query) return;

    inFlightRef.current = true;
    const currentAiLang = normalizeAiLanguage(aiLangRef.current);
    const currentAgreementLang = normalizeAiLanguage(agreementLangRef.current);

    if (textToSend === undefined) {
      setInputPrompt('');
    }

    if (!isRetry) {
      const userMsg: Message = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: rawText.replace(/\r\n/g, '\n').trimEnd(),
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
    } else {
      // Remove previous error bubble before retrying
      setMessages((prev) => prev.filter((m) => !m.isError));
    }

    setLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await api.sendAiChatMessage(
        {
          conversationId: conversationIdRef.current,
          message: query,
          language: currentAiLang,
          agreementLanguage: currentAgreementLang,
        },
        { signal: controller.signal },
      );

      if (res.conversationId && !conversationIdRef.current) {
        setConversationId(res.conversationId);
        conversationIdRef.current = res.conversationId;
        void loadConversations();
      }

      if (!res.reply || !String(res.reply).trim()) {
        throw new Error('AI Assistant returned an empty response. Please retry.');
      }

      if (Array.isArray(res.suggestedPrompts) && res.suggestedPrompts.length > 0) {
        setDynamicPrompts(res.suggestedPrompts);
      }

      const assistantMsg: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        action_type: res.action?.type,
        action_payload: res.action?.payload,
        provider: res.provider || 'gemini',
        model: res.model,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          {
            id: `aborted-${Date.now()}`,
            role: 'assistant',
            content: 'Generation stopped by user.',
            isError: true,
            retryPrompt: query,
            created_at: new Date().toISOString(),
          },
        ]);
      } else {
        const errorMsg = err?.message || 'Unable to reach GSIGN AI Assistant. Please retry.';
        addToast('AI Assistant Error', errorMsg, 'error');
        setMessages((prev) => [
          ...prev,
          {
            id: `error-${Date.now()}`,
            role: 'assistant',
            content: errorMsg,
            isError: true,
            retryPrompt: query,
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } finally {
      abortControllerRef.current = null;
      inFlightRef.current = false;
      setLoading(false);
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 0);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      shouldSendOnKeyDown(
        {
          key: e.key,
          shiftKey: e.shiftKey,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          altKey: e.altKey,
          isComposing: (e.nativeEvent as any)?.isComposing,
          keyCode: e.keyCode,
        },
        inputPrompt,
        loading || inFlightRef.current,
      )
    ) {
      e.preventDefault();
      void handleSendMessage();
    }
  };

  const handleConfirmCreateDraft = async (payload: any) => {
    try {
      const created = await createAgreement({
        recipientName: payload.recipientName || 'Signatory',
        recipientEmail: payload.recipientEmail || 'recipient@example.com',
        recipientPhone: '+91 0000000000',
        templateType: payload.templateType || 'Offer Letter',
        department: payload.department || 'HR',
        feeAmount: payload.feeAmount || 0,
        period: payload.period || '12 months',
        initialStatus: 'Draft',
        content: `GSIGN AI Prepared Agreement (${payload.templateType})\nLanguage: ${payload.agreementLanguage || agreementLang}\n\nKey Terms:\n${(payload.clauses || []).map((c: string) => `• ${c}`).join('\n')}`,
      });

      if (created) {
        addToast(
          'Draft Created',
          `Draft agreement ${created.id} prepared for review. You can safely edit before sending.`,
          'success',
        );
        setActiveView('agreement_detail');
      }
    } catch (err: any) {
      addToast('Draft Error', err.message || 'Failed to create draft.', 'error');
    }
  };

  const startNewConversation = () => {
    handleStopGeneration();
    setConversationId(undefined);
    conversationIdRef.current = undefined;
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'New conversation started. Ask me anything about agreements, GSIGN, Genemax, or any general topic.',
        created_at: new Date().toISOString(),
      },
    ]);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const currentAiLangObj = SUPPORTED_LANGUAGES.find((l) => l.code === aiLang);

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      {/* Top Banner & Language Configuration */}
      <div className="p-4 sm:p-5 rounded-2xl glass-panel flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-brand-500/20 to-brand-600/5 border border-brand-500/25 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
            <Sparkles size={17} />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              {t('ai_assistant', interfaceLang)}
            </h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('tagline', interfaceLang)}
            </p>
          </div>
        </div>

        {/* Mode Toggle + Unified Options Dropdown */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs">
            <button
              type="button"
              onClick={() => setAiMode('chat')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                aiMode === 'chat'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              AI Chat
            </button>
            <button
              type="button"
              onClick={() => setAiMode('risk_review')}
              className={`px-3 py-1.5 rounded-lg font-semibold transition cursor-pointer ${
                aiMode === 'risk_review'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Agreement Risk Review
            </button>
          </div>
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl glass-btn-secondary text-xs font-medium"
          >
            <SlidersHorizontal size={13} className="text-brand-600 dark:text-brand-400" />
            <span>Assistant Menu</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 text-[10px] font-semibold">
              <Globe size={10} />
              {currentAiLangObj?.nativeName || 'English'}
            </span>
            <ChevronDown
              size={13}
              className={`text-slate-500 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl glass-panel-elevated py-1.5 z-40 text-xs"
            >
              {/* New Chat Action */}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  startNewConversation();
                  setMenuOpen(false);
                  setOpenSubmenu(null);
                }}
                className="w-full flex items-center justify-between px-3 py-2 text-left text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70 font-medium transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Plus size={14} className="text-brand-600 dark:text-brand-400" />
                  <span>New Chat</span>
                </span>
              </button>

              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

              {/* Sub-dropdowns for UI, AI, and Document Languages */}
              {(
                [
                  {
                    id: 'ui' as const,
                    label: 'UI Language',
                    value: interfaceLang,
                    icon: <SlidersHorizontal size={13} className="text-slate-500" />,
                    onSelect: (code: SupportedLanguage) => setInterfaceLang(code),
                  },
                  {
                    id: 'ai' as const,
                    label: 'AI Conversation',
                    value: aiLang,
                    icon: <Globe size={13} className="text-brand-600 dark:text-brand-400" />,
                    onSelect: (code: SupportedLanguage) => {
                      setAiLang(code);
                      aiLangRef.current = code;
                    },
                  },
                  {
                    id: 'document' as const,
                    label: 'Document Language',
                    value: agreementLang,
                    icon: <FileText size={13} className="text-purple-600 dark:text-purple-400" />,
                    onSelect: (code: SupportedLanguage) => {
                      setAgreementLang(code);
                      agreementLangRef.current = code;
                    },
                  },
                ] as const
              ).map((group) => {
                const isOpen = openSubmenu === group.id;
                const activeLang = SUPPORTED_LANGUAGES.find((l) => l.code === group.value);
                return (
                  <div key={group.id}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenSubmenu(isOpen ? null : group.id)}
                      className="w-full flex items-center justify-between px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {group.icon}
                        <span>{group.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{activeLang?.nativeName}</span>
                        <ChevronRight
                          size={13}
                          className={`transition-transform ${isOpen ? 'rotate-90' : ''}`}
                        />
                      </span>
                    </button>

                    {isOpen && (
                      <div className="bg-slate-50/80 dark:bg-slate-800/40 border-y border-slate-100 dark:border-slate-800 py-1">
                        {SUPPORTED_LANGUAGES.map((l) => {
                          const selected = group.value === l.code;
                          return (
                            <button
                              key={l.code}
                              type="button"
                              onClick={() => {
                                group.onSelect(normalizeAiLanguage(l.code));
                                setOpenSubmenu(null);
                              }}
                              className={`w-full flex items-center justify-between pl-8 pr-3 py-1.5 text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'text-brand-700 dark:text-brand-300 font-semibold bg-brand-50/60 dark:bg-brand-950/30'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span>
                                {l.nativeName} <span className="text-[10px] text-slate-400">({l.name})</span>
                              </span>
                              {selected && <Check size={12} className="text-brand-600 dark:text-brand-400" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

              {/* Sub-dropdown for Conversation History */}
              <div>
                <button
                  type="button"
                  aria-expanded={openSubmenu === 'history'}
                  onClick={() => setOpenSubmenu(openSubmenu === 'history' ? null : 'history')}
                  className="w-full flex items-center justify-between px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <History size={13} className="text-brand-600 dark:text-brand-400" />
                    <span>History</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">
                      {conversations.length}
                    </span>
                    <ChevronRight
                      size={13}
                      className={`transition-transform ${openSubmenu === 'history' ? 'rotate-90' : ''}`}
                    />
                  </span>
                </button>

                {openSubmenu === 'history' && (
                  <div className="bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 py-1.5 px-2 max-h-52 overflow-y-auto space-y-1">
                    {conversations.length === 0 ? (
                      <p className="px-2 py-1.5 text-[11px] text-slate-400">No saved conversations yet.</p>
                    ) : (
                      conversations.map((c) => (
                        <div
                          key={c.id}
                          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] ${
                            conversationId === c.id
                              ? 'bg-brand-50/70 dark:bg-brand-950/30 border-brand-300 dark:border-brand-700'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => void handleSelectConversation(c.id)}
                            className="flex-1 text-left truncate font-medium text-slate-800 dark:text-slate-200 hover:text-brand-600 cursor-pointer"
                          >
                            {c.title || 'Untitled Chat'}
                          </button>
                          {confirmClearId === c.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleDeleteConversation(c.id)}
                                className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearId(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearId(c.id)}
                              title="Delete conversation"
                              className="text-slate-400 hover:text-rose-600 shrink-0 cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>

      {aiMode === 'risk_review' ? (
        <AgreementRiskReviewPanel />
      ) : (
        <>
      {/* Human Approval Developer Rule Notice */}
      <div className="px-4 py-2.5 rounded-lg bg-brand-50/70 dark:bg-brand-950/30 border border-brand-100 dark:border-brand-900/60 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-800 dark:text-brand-300">
        <div className="flex items-center gap-2">
          <AlertTriangle size={14} className="shrink-0 text-brand-600 dark:text-brand-400" />
          <span>{t('human_approval_note', interfaceLang)}</span>
        </div>
        <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 border border-brand-200 dark:border-brand-800">
          Active AI Language: {currentAiLangObj?.nativeName} ({currentAiLangObj?.name})
        </span>
      </div>

      {/* Chat Messages Box */}
      <div className="rounded-2xl glass-panel flex flex-col h-[540px]">
        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-4 text-xs leading-relaxed space-y-3 ${
                  msg.role === 'user'
                    ? 'bg-brand-600 text-white rounded-br-none shadow-subtle'
                    : msg.isError
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 rounded-bl-none border border-rose-200 dark:border-rose-800'
                      : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-bl-none border border-slate-200/60 dark:border-slate-700/60'
                }`}
              >
                <FormattedMessageContent content={msg.content} isUser={msg.role === 'user'} />

                {msg.role === 'assistant' && !msg.isError && msg.provider && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 text-[10px] text-slate-400">
                    {msg.provider === 'fallback' ? (
                      <span className="text-amber-700 dark:text-amber-300">
                        Fallback Mode (Gemini temporarily unavailable)
                      </span>
                    ) : (
                      <span>
                        Gemini{msg.model ? ` · ${msg.model}` : ''}
                      </span>
                    )}
                  </div>
                )}

                {msg.isError && msg.retryPrompt && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => void handleSendMessage(msg.retryPrompt, true)}
                      disabled={loading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      <RotateCcw size={11} />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {/* Interactive Form Card for Missing Details */}
                {msg.action_type === 'ask_clarification' &&
                  Array.isArray(msg.action_payload?.formFields) &&
                  msg.action_payload.formFields.length > 0 && (
                    <InteractiveAiFormCard
                      title={msg.action_payload.formTitle}
                      templateType={msg.action_payload.templateType}
                      fields={msg.action_payload.formFields}
                      disabled={loading}
                      onSubmit={(summaryText) => void handleSendMessage(summaryText)}
                    />
                  )}

                {/* Structured Draft Action Card */}
                {msg.action_type === 'create_draft' && msg.action_payload && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 font-semibold text-xs text-brand-700 dark:text-brand-400">
                      <span className="flex items-center gap-1.5">
                        <FileText size={13} />
                        Draft Proposal: {msg.action_payload.templateType}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                        Needs Confirmation
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                      <div>
                        Recipient: <strong>{msg.action_payload.recipientName}</strong>
                      </div>
                      <div>
                        Term: <strong>{msg.action_payload.period}</strong>
                      </div>
                      {msg.action_payload.feeAmount > 0 && (
                        <div>
                          Value: <strong>₹{msg.action_payload.feeAmount.toLocaleString('en-IN')}</strong>
                        </div>
                      )}
                    </div>

                    {msg.action_payload.clauses && (
                      <div className="space-y-1 text-[11px]">
                        <span className="text-slate-500 font-medium">Standard Clauses:</span>
                        <ul className="list-disc pl-4 text-slate-600 dark:text-slate-400 space-y-0.5">
                          {msg.action_payload.clauses.map((c: string, idx: number) => (
                            <li key={idx}>{c}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleConfirmCreateDraft(msg.action_payload)}
                        className="px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        <span>Confirm &amp; Create Draft in GSIGN</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Query Agreements Action Card */}
                {msg.action_type === 'query_agreements' && msg.action_payload?.agreements && (
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 block">
                      Pending Action Agreements:
                    </span>
                    <div className="space-y-1.5">
                      {msg.action_payload.agreements.map((ag: any) => (
                        <div
                          key={ag.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-800 text-[11px]"
                        >
                          <div>
                            <span className="font-medium text-slate-900 dark:text-white">
                              {ag.agreement_number}
                            </span>
                            <span className="text-slate-500 ml-1.5">({ag.recipient_name})</span>
                          </div>
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            {ag.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 px-1">
                {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}

          {loading && (
            <div className="flex items-center justify-between gap-2 text-xs text-slate-400 p-2">
              <div className="flex items-center gap-2">
                <RefreshCw size={13} className="animate-spin text-brand-600" />
                <span>
                  GSIGN Assistant is thinking in {currentAiLangObj?.nativeName}...
                </span>
              </div>
              <button
                type="button"
                onClick={handleStopGeneration}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer"
              >
                <Square size={10} />
                <span>Stop</span>
              </button>
            </div>
          )}
          <div ref={chatBottomRef} />
        </div>

        {/* Suggested Prompts Pills */}
        <div className="p-2.5 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap gap-1.5 glass-surface-subtle rounded-none border-x-0">
          {dynamicPrompts.map((p, i) => (
            <button
              key={i}
              type="button"
              disabled={loading}
              onClick={() => void handleSendMessage(p)}
              className="px-3 py-1 rounded-full text-[11px] font-medium glass-btn-secondary hover:!border-brand-500/40 hover:!text-brand-600 dark:hover:!text-brand-400 disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Multiline Composer with Voice Button */}
        <div className="p-3 border-t border-slate-200/60 dark:border-white/10">
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={toggleVoiceListening}
              title={isListening ? t('stop_voice', interfaceLang) : t('start_voice', interfaceLang)}
              className={`p-2.5 rounded-xl border transition-all shrink-0 cursor-pointer ${
                isListening
                  ? 'bg-rose-500 text-white border-rose-600 animate-pulse'
                  : 'glass-btn-secondary'
              }`}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={
                isListening
                  ? t('listening', interfaceLang)
                  : `${t('prompt_placeholder', interfaceLang)} (Enter to send, Shift+Enter for new line)`
              }
              disabled={loading}
              className="glass-input flex-1 !py-2.5 !text-xs resize-none leading-relaxed max-h-40 overflow-y-auto"
            />

            <button
              type="button"
              onClick={() => void handleSendMessage()}
              disabled={loading || !inputPrompt.trim()}
              className="glass-btn-primary px-4 py-2.5 rounded-xl text-xs shrink-0"
            >
              <Send size={14} />
              <span className="hidden sm:inline">{t('send', interfaceLang)}</span>
            </button>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
};
