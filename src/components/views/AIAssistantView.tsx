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
  Copy,
  Paperclip,
  X,
  SlidersHorizontal,
  Bookmark,
  ExternalLink,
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
  provider?: 'openai' | 'gemini' | 'fallback';
  model?: string;
  toolsUsed?: string[];
  charts?: Array<{ title: string; mimeType: string; dataUrl: string }>;
  citations?: Array<{ title: string; url: string; snippet?: string }>;
  streaming?: boolean;
  isError?: boolean;
  retryPrompt?: string;
  created_at: string;
}

/**
 * Safe Markdown renderer supporting code blocks, tables, headings, lists, blockquotes, bold, italic, and links
 */
const FormattedMessageContent: React.FC<{ content: string; isUser?: boolean }> = ({
  content,
  isUser,
}) => {
  const [copiedCodeIdx, setCopiedCodeIdx] = useState<number | null>(null);
  if (!content) return null;

  const segments = content.split(/(```[\s\S]*?```)/g);

  const renderInline = (text: string, keyPrefix: string) => {
    const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^)]+\))/g);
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
      if (tok.startsWith('*') && tok.endsWith('*') && tok.length >= 2) {
        return (
          <em key={`${keyPrefix}-${idx}`} className="italic">
            {tok.slice(1, -1)}
          </em>
        );
      }
      const linkMatch = tok.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
      if (linkMatch) {
        return (
          <a
            key={`${keyPrefix}-${idx}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="underline font-medium hover:opacity-80"
          >
            {linkMatch[1]}
          </a>
        );
      }
      return <React.Fragment key={`${keyPrefix}-${idx}`}>{tok}</React.Fragment>;
    });
  };

  const renderMarkdownBlock = (blockText: string, sIdx: number) => {
    const lines = blockText.split('\n');
    const nodes: React.ReactNode[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Markdown table detection
      if (
        line.trim().startsWith('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|/.test(lines[i + 1])
      ) {
        const headerCells = line
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
        i += 2; // skip header + separator
        const bodyRows: string[][] = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) {
          bodyRows.push(
            lines[i]
              .trim()
              .replace(/^\|/, '')
              .replace(/\|$/, '')
              .split('|')
              .map((c) => c.trim()),
          );
          i++;
        }
        nodes.push(
          <div key={`tbl-${sIdx}-${i}`} className="overflow-x-auto my-2 rounded-lg border border-slate-200 dark:border-slate-700">
            <table className="min-w-full text-[11px] text-left">
              <thead className="bg-slate-200/70 dark:bg-slate-700/70 font-semibold">
                <tr>
                  {headerCells.map((hc, ci) => (
                    <th key={ci} className="px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-700">
                      {renderInline(hc, `th-${sIdx}-${i}-${ci}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70">
                {bodyRows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-2.5 py-1.5">
                        {renderInline(cell, `td-${sIdx}-${i}-${ri}-${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }

      // Headings
      const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const cls = level === 1 ? 'text-sm font-bold mt-1' : level === 2 ? 'text-[13px] font-bold mt-1' : 'text-xs font-semibold mt-0.5';
        nodes.push(
          <div key={`h-${sIdx}-${i}`} className={cls}>
            {renderInline(hMatch[2], `hd-${sIdx}-${i}`)}
          </div>,
        );
        i++;
        continue;
      }

      // Blockquote
      if (line.trim().startsWith('> ')) {
        nodes.push(
          <blockquote
            key={`bq-${sIdx}-${i}`}
            className="border-l-2 border-brand-500 pl-2.5 italic opacity-90 my-1"
          >
            {renderInline(line.trim().slice(2), `bqt-${sIdx}-${i}`)}
          </blockquote>,
        );
        i++;
        continue;
      }

      // Unordered list
      if (/^\s*[-*•]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*•]\s+/, ''));
          i++;
        }
        nodes.push(
          <ul key={`ul-${sIdx}-${i}`} className="list-disc pl-4 space-y-0.5 my-1">
            {items.map((it, li) => (
              <li key={li}>{renderInline(it, `uli-${sIdx}-${i}-${li}`)}</li>
            ))}
          </ul>,
        );
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        nodes.push(
          <ol key={`ol-${sIdx}-${i}`} className="list-decimal pl-4 space-y-0.5 my-1">
            {items.map((it, li) => (
              <li key={li}>{renderInline(it, `oli-${sIdx}-${i}-${li}`)}</li>
            ))}
          </ol>,
        );
        continue;
      }

      if (line.trim() === '') {
        nodes.push(<div key={`sp-${sIdx}-${i}`} className="h-1" />);
      } else {
        nodes.push(
          <div key={`p-${sIdx}-${i}`}>{renderInline(line, `p-${sIdx}-${i}`)}</div>,
        );
      }
      i++;
    }

    return nodes;
  };

  return (
    <div className="space-y-1.5 break-words">
      {segments.map((seg, sIdx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const langMatch = seg.match(/^```([a-zA-Z0-9_-]*)\n?/);
          const langLabel = langMatch?.[1] || 'code';
          const inner = seg.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, '');
          return (
            <div key={`code-${sIdx}`} className="rounded-lg overflow-hidden border border-slate-700 bg-slate-900 my-1.5">
              <div className="flex items-center justify-between px-3 py-1 bg-slate-800 text-[10px] text-slate-300 font-mono">
                <span>{langLabel}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(inner);
                    setCopiedCodeIdx(sIdx);
                    setTimeout(() => setCopiedCodeIdx(null), 1500);
                  }}
                  className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                >
                  {copiedCodeIdx === sIdx ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copiedCodeIdx === sIdx ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre className="p-3 text-slate-100 font-mono text-[11px] overflow-x-auto">
                <code>{inner}</code>
              </pre>
            </div>
          );
        }

        return <div key={`txt-${sIdx}`}>{renderMarkdownBlock(seg, sIdx)}</div>;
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
        'Hello! I am Gaami, your AI Assistant by GENEMAX. Ask me anything—from general knowledge, coding, business strategy, and file analysis to drafting GSIGN agreements—in English, తెలుగు, हिन्दी, தமிழ், or ಕನ್ನಡ.',
      created_at: new Date().toISOString(),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<any[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openSubmenu, setOpenSubmenu] = useState<'ui' | 'ai' | 'document' | 'history' | 'memory' | null>(null);
  const [memories, setMemories] = useState<Array<{ id: string; category: string; memoryKey: string; content: string }>>([]);
  const [newMemoryText, setNewMemoryText] = useState('');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState('');
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [activeToolName, setActiveToolName] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dynamicPrompts, setDynamicPrompts] = useState<string[]>([
    'Explain quantum computing simply',
    'Help me write a business proposal',
    'Show my pending agreements',
    'Draft an employment offer letter',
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
    void loadMemories();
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

  const loadMemories = async () => {
    try {
      const list = await api.getAiMemories();
      setMemories(Array.isArray(list) ? list : []);
    } catch {
      // ignore
    }
  };

  const handleAddMemory = async () => {
    const trimmed = newMemoryText.trim();
    if (!trimmed) return;
    try {
      const saved = await api.saveAiMemory({ category: 'preference', content: trimmed });
      setMemories((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
      setNewMemoryText('');
      addToast('Memory Saved', 'Gaami will remember this preference.', 'success');
    } catch (err: any) {
      addToast('Memory Error', err.message || 'Could not save memory.', 'error');
    }
  };

  const handleUpdateMemory = async (id: string) => {
    const trimmed = editingMemoryText.trim();
    if (!trimmed) return;
    try {
      const updated = await api.updateAiMemory(id, { content: trimmed });
      setMemories((prev) => prev.map((m) => (m.id === id ? updated : m)));
      setEditingMemoryId(null);
      setEditingMemoryText('');
    } catch (err: any) {
      addToast('Memory Error', err.message || 'Could not update memory.', 'error');
    }
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      await api.deleteAiMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch (err: any) {
      addToast('Memory Error', err.message || 'Could not delete memory.', 'error');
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
            provider: m.action_payload?._provider,
            model: m.action_payload?._model,
            toolsUsed: m.action_payload?._toolsUsed,
            charts: m.action_payload?._charts,
            citations: m.action_payload?._citations,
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

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (attachments.length >= 3) {
      addToast('Limit Reached', 'You can attach up to 3 files per message.', 'info');
      return;
    }
    try {
      setUploadingFile(true);
      const processed = await api.uploadAiAttachment(file);
      setAttachments((prev) => [...prev, processed]);
    } catch (err: any) {
      addToast('Attachment Error', err?.message || 'Failed to attach file.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSendMessage = async (textToSend?: string, isRetry = false) => {
    if (inFlightRef.current) return;

    const rawText = textToSend !== undefined ? textToSend : inputPrompt;
    const query = rawText.trim();
    const activeAttachments = textToSend === undefined ? [...attachments] : [];
    if (!query && activeAttachments.length === 0) return;

    const effectiveQuery =
      query || `Please analyze the attached file(s): ${activeAttachments.map((a) => a.fileName).join(', ')}`;

    inFlightRef.current = true;
    const currentAiLang = normalizeAiLanguage(aiLangRef.current);
    const currentAgreementLang = normalizeAiLanguage(agreementLangRef.current);

    if (textToSend === undefined) {
      setInputPrompt('');
      setAttachments([]);
    }

    if (!isRetry) {
      const displayContent =
        activeAttachments.length > 0
          ? `${rawText.replace(/\r\n/g, '\n').trimEnd()}${query ? '\n\n' : ''}📎 ${activeAttachments.map((a) => a.fileName).join(', ')}`
          : rawText.replace(/\r\n/g, '\n').trimEnd();
      const userMsg: Message = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: displayContent,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMsg]);
    } else {
      setMessages((prev) => prev.filter((m) => !m.isError));
    }

    setLoading(true);
    setActiveToolName(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const streamMsgId = `assistant-${Date.now()}`;
    let streamCreated = false;
    let streamStarted = false;
    let streamedContent = '';

    const ensureStreamMsg = () => {
      if (streamCreated) return;
      streamCreated = true;
      setMessages((prev) => [
        ...prev,
        {
          id: streamMsgId,
          role: 'assistant',
          content: '',
          streaming: true,
          retryPrompt: effectiveQuery,
          created_at: new Date().toISOString(),
        },
      ]);
    };

    try {
      let res: any = null;
      try {
        res = await api.streamAiChatMessage(
          {
            conversationId: conversationIdRef.current,
            message: effectiveQuery,
            language: currentAiLang,
            agreementLanguage: currentAgreementLang,
            attachments: activeAttachments.length > 0 ? activeAttachments : undefined,
          },
          {
            onMeta: (meta) => {
              streamStarted = true;
              if (meta?.conversationId && !conversationIdRef.current) {
                setConversationId(meta.conversationId);
                conversationIdRef.current = meta.conversationId;
                void loadConversations();
              }
            },
            onTool: (toolEvt) => {
              streamStarted = true;
              setActiveToolName(toolEvt.status === 'running' ? toolEvt.tool : null);
            },
            onDelta: (delta) => {
              streamStarted = true;
              ensureStreamMsg();
              streamedContent += delta;
              setMessages((prev) =>
                prev.map((m) => (m.id === streamMsgId ? { ...m, content: streamedContent } : m)),
              );
            },
          },
          { signal: controller.signal },
        );
      } catch (streamErr: any) {
        if (streamErr?.name === 'AbortError' || streamStarted || streamErr?.isSseServerError) throw streamErr;
        res = await api.sendAiChatMessage(
          {
            conversationId: conversationIdRef.current,
            message: effectiveQuery,
            language: currentAiLang,
            agreementLanguage: currentAgreementLang,
            attachments: activeAttachments.length > 0 ? activeAttachments : undefined,
          },
          { signal: controller.signal },
        );
      }

      if (!res) {
        throw new Error('AI Assistant returned an empty response. Please retry.');
      }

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

      const finalMsg: Message = {
        id: streamMsgId,
        role: 'assistant',
        content: res.reply,
        action_type: res.action?.type,
        action_payload: res.action?.payload,
        provider: res.provider || 'openai',
        model: res.model,
        toolsUsed: res.toolsUsed,
        charts: res.charts,
        citations: res.citations,
        streaming: false,
        retryPrompt: query,
        created_at: new Date().toISOString(),
      };

      setMessages((prev) => {
        if (streamCreated) {
          return prev.map((m) => (m.id === streamMsgId ? finalMsg : m));
        }
        return [...prev, finalMsg];
      });
    } catch (err: any) {
      if (streamCreated) {
        setMessages((prev) => prev.filter((m) => m.id !== streamMsgId));
      }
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
        const errorMsg = err?.message || 'Unable to reach Gaami AI Assistant. Please retry.';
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

              <div className="my-1 border-t border-slate-100 dark:border-slate-800" />

              {/* Sub-dropdown for Persistent User Memory */}
              <div>
                <button
                  type="button"
                  aria-expanded={openSubmenu === 'memory'}
                  onClick={() => {
                    const next = openSubmenu === 'memory' ? null : 'memory';
                    setOpenSubmenu(next);
                    if (next === 'memory') void loadMemories();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Bookmark size={13} className="text-brand-600 dark:text-brand-400" />
                    <span>Memory</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">
                      {memories.length}
                    </span>
                    <ChevronRight
                      size={13}
                      className={`transition-transform ${openSubmenu === 'memory' ? 'rotate-90' : ''}`}
                    />
                  </span>
                </button>

                {openSubmenu === 'memory' && (
                  <div className="bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 py-2 px-2.5 space-y-2 max-h-64 overflow-y-auto">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={newMemoryText}
                        onChange={(e) => setNewMemoryText(e.target.value)}
                        placeholder="Add preference (e.g. Concise bullet answers)"
                        className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-800 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddMemory()}
                        className="px-2 py-1 rounded-lg bg-brand-600 text-white text-[10px] font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                    {memories.length === 0 ? (
                      <p className="text-[11px] text-slate-400 px-1">No saved memories yet.</p>
                    ) : (
                      memories.map((m) => (
                        <div
                          key={m.id}
                          className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-1 text-[11px]"
                        >
                          {editingMemoryId === m.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={editingMemoryText}
                                onChange={(e) => setEditingMemoryText(e.target.value)}
                                className="flex-1 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-600 bg-transparent text-[11px]"
                              />
                              <button
                                type="button"
                                onClick={() => void handleUpdateMemory(m.id)}
                                className="px-1.5 py-0.5 rounded bg-brand-600 text-white text-[10px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMemoryId(null)}
                                className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-slate-700 dark:text-slate-200 break-words flex-1">
                                {m.content}
                              </p>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMemoryId(m.id);
                                    setEditingMemoryText(m.content);
                                  }}
                                  className="text-[10px] text-brand-600 hover:underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteMemory(m.id)}
                                  className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Delete memory"
                                >
                                  <Trash2 size={11} />
                                </button>
                              </div>
                            </div>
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
      <div className="rounded-2xl glass-panel flex flex-col h-[calc(100dvh-260px)] min-h-[420px] max-h-[640px]">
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

                {Array.isArray(msg.charts) && msg.charts.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {msg.charts.map((chart, cIdx) => (
                      <div
                        key={cIdx}
                        className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2"
                      >
                        <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                          {chart.title}
                        </div>
                        <img
                          src={chart.dataUrl}
                          alt={chart.title}
                          className="w-full max-w-md h-auto rounded-lg"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(msg.citations) && msg.citations.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Sources
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-[10px] text-brand-700 dark:text-brand-300 hover:underline max-w-[240px] truncate"
                          title={src.title || src.url}
                        >
                          <ExternalLink size={10} className="shrink-0" />
                          <span className="truncate">{src.title || src.url}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {msg.role === 'assistant' && !msg.isError && !msg.streaming && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 text-[10px] text-slate-400">
                    <div className="flex items-center gap-2">
                      {msg.provider && (
                        <span>
                          {msg.provider === 'gemini' ? 'Gemini' : 'OpenAI'}
                          {msg.model ? ` · ${msg.model}` : ''}
                        </span>
                      )}
                      {Array.isArray(msg.toolsUsed) && msg.toolsUsed.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-brand-500/10 text-brand-700 dark:text-brand-300">
                          Tools: {msg.toolsUsed.join(', ')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(msg.content);
                          setCopiedMsgId(msg.id);
                          setTimeout(() => setCopiedMsgId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        title="Copy response"
                      >
                        {copiedMsgId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                        <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      {msg.retryPrompt && (
                        <button
                          type="button"
                          onClick={() => void handleSendMessage(msg.retryPrompt, true)}
                          disabled={loading}
                          className="inline-flex items-center gap-1 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer disabled:opacity-40"
                          title="Retry response"
                        >
                          <RotateCcw size={11} />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {msg.streaming && (
                  <div className="flex items-center gap-1.5 text-[10px] text-brand-600 dark:text-brand-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-600 animate-pulse" />
                    <span>{activeToolName ? `Running ${activeToolName}...` : 'Streaming...'}</span>
                  </div>
                )}

                {msg.action_type === 'confirmation_required' && msg.action_payload && (
                  <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2 text-xs">
                    <div className="font-semibold text-amber-800 dark:text-amber-300">
                      Confirmation Required: {msg.action_payload.targetLabel}
                    </div>
                    <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                      {msg.action_payload.summary}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleSendMessage(
                            `I confirm: please proceed with ${msg.action_payload.actionName} for ${msg.action_payload.targetLabel}.`,
                          )
                        }
                        className="px-3 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Confirm Action
                      </button>
                    </div>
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
                  Gaami is thinking in {currentAiLangObj?.nativeName}...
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

        {/* Multiline Composer with File Attachment & Voice Button */}
        <div className="p-3 border-t border-slate-200/60 dark:border-white/10 space-y-2">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {attachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800 text-[11px] text-brand-800 dark:text-brand-200"
                >
                  <FileText size={11} />
                  <span className="max-w-[160px] truncate">{att.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    className="hover:text-rose-600 cursor-pointer"
                    aria-label={`Remove ${att.fileName}`}
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp"
              onChange={handleFileSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading || uploadingFile || attachments.length >= 3}
              title="Attach PDF, DOCX, TXT, CSV, or image (max 10 MB)"
              className="p-2.5 rounded-xl border glass-btn-secondary shrink-0 cursor-pointer disabled:opacity-50"
            >
              {uploadingFile ? <RefreshCw size={16} className="animate-spin" /> : <Paperclip size={16} />}
            </button>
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
              disabled={loading || (!inputPrompt.trim() && attachments.length === 0)}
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
