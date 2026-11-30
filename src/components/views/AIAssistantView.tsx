import React, { useState, useEffect, useRef } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Sparkles,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Globe,
  Trash2,
  Plus,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { api } from '../../services/api';
import { SupportedLanguage, SUPPORTED_LANGUAGES, t } from '../../utils/i18n';

interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  action_type?: string;
  action_payload?: any;
  created_at: string;
}

export const AIAssistantView: React.FC = () => {
  const { addToast, createAgreement, setActiveView } = useApp();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hello! I am your GSIGN AI Assistant by GENEMAX. I can help you draft agreements, analyze clauses, query pending documents, and manage signing workflows. How can I help you today?',
      created_at: new Date().toISOString(),
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [conversations, setConversations] = useState<any[]>([]);

  // 3 Independent Language Settings
  const [interfaceLang, setInterfaceLang] = useState<SupportedLanguage>('en');
  const [aiLang, setAiLang] = useState<SupportedLanguage>('en');
  const [agreementLang, setAgreementLang] = useState<SupportedLanguage>('en');

  // Speech Recognition (AI Voice Assistant)
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    void loadConversations();
  }, []);

  const loadConversations = async () => {
    try {
      const list = await api.getAiConversations();
      setConversations(Array.isArray(list) ? list : []);
    } catch {
      // ignore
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
      } catch (err) {
        setIsListening(false);
      }
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputPrompt).trim();
    if (!query || loading) return;

    setInputPrompt('');
    const userMsg: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: query,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await api.sendAiChatMessage({
        conversationId,
        message: query,
        language: aiLang,
        agreementLanguage: agreementLang,
      });

      if (res.conversationId && !conversationId) {
        setConversationId(res.conversationId);
        void loadConversations();
      }

      const assistantMsg: Message = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        action_type: res.action?.type,
        action_payload: res.action?.payload,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      addToast('AI Assistant', err.message || 'Error processing request.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCreateDraft = async (payload: any) => {
    try {
      const created = await createAgreement({
        recipientName: payload.recipientName || 'Signatory',
        recipientEmail: payload.recipientEmail || 'recipient@example.com',
        recipientPhone: '+91 9876543210',
        templateType: payload.templateType || 'Offer Letter',
        department: 'HR',
        feeAmount: payload.feeAmount || 0,
        period: payload.period || '12 months',
        initialStatus: 'Draft',
        content: `GSIGN AI Prepared Agreement (${payload.templateType})\nLanguage: ${payload.agreementLanguage || 'English'}\n\nKey Terms:\n${(payload.clauses || []).map((c: string) => `• ${c}`).join('\n')}`,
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
    setConversationId(undefined);
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content:
          'New conversation started. Ask me to draft agreements, analyze clauses, or query pending documents.',
        created_at: new Date().toISOString(),
      },
    ]);
  };

  const suggestedPrompts = [
    'Create an employee agreement',
    'Prepare an NDA',
    'Show my pending agreements',
    'Summarize this agreement',
  ];

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Top Banner & Language Configuration */}
      <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
              <Sparkles size={16} />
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
        </div>

        {/* 3 Independent Language Selectors */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* AI Language */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <Globe size={13} className="text-brand-600 dark:text-brand-400" />
            <span className="text-slate-500 text-[11px]">AI:</span>
            <select
              value={aiLang}
              onChange={(e) => setAiLang(e.target.value as SupportedLanguage)}
              className="bg-transparent text-slate-800 dark:text-slate-100 font-medium outline-none cursor-pointer text-xs"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="dark:bg-slate-800">
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>

          {/* Agreement Language */}
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <FileText size={13} className="text-purple-600 dark:text-purple-400" />
            <span className="text-slate-500 text-[11px]">Document:</span>
            <select
              value={agreementLang}
              onChange={(e) => setAgreementLang(e.target.value as SupportedLanguage)}
              className="bg-transparent text-slate-800 dark:text-slate-100 font-medium outline-none cursor-pointer text-xs"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="dark:bg-slate-800">
                  {l.nativeName}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={startNewConversation}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium transition-colors"
          >
            <Plus size={13} />
            <span>New Chat</span>
          </button>
        </div>
      </div>

      {/* Human Approval Developer Rule Notice */}
      <div className="px-4 py-2.5 rounded-lg bg-brand-50/70 dark:bg-brand-950/30 border border-brand-100 dark:border-brand-900/60 flex items-center gap-2 text-xs text-brand-800 dark:text-brand-300">
        <AlertTriangle size={14} className="shrink-0 text-brand-600 dark:text-brand-400" />
        <span>{t('human_approval_note', interfaceLang)}</span>
      </div>

      {/* Chat Messages Box */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col h-[520px]">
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
                    : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-bl-none border border-slate-200/60 dark:border-slate-700/60'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.content}</div>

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
                      <div>Recipient: <strong>{msg.action_payload.recipientName}</strong></div>
                      <div>Term: <strong>{msg.action_payload.period}</strong></div>
                      {msg.action_payload.feeAmount > 0 && (
                        <div>Value: <strong>₹{msg.action_payload.feeAmount.toLocaleString('en-IN')}</strong></div>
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
            <div className="flex items-center gap-2 text-xs text-slate-400 p-2">
              <RefreshCw size={13} className="animate-spin text-brand-600" />
              <span>GSIGN Assistant is thinking...</span>
            </div>
          )}
          <div ref={chatBottomRef} />
        </div>

        {/* Suggested Prompts Pills */}
        <div className="p-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50/50 dark:bg-slate-950/30">
          {suggestedPrompts.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSendMessage(p)}
              className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors shadow-2xs"
            >
              {p}
            </button>
          ))}
        </div>

        {/* Input Bar with Voice Button */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={toggleVoiceListening}
              title={isListening ? t('stop_voice', interfaceLang) : t('start_voice', interfaceLang)}
              className={`p-2.5 rounded-lg border transition-all ${
                isListening
                  ? 'bg-rose-500 text-white border-rose-600 animate-pulse'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
              }`}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>

            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              placeholder={isListening ? t('listening', interfaceLang) : t('prompt_placeholder', interfaceLang)}
              disabled={loading}
              className="flex-1 px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-none focus:border-brand-600 text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
            />

            <button
              type="submit"
              disabled={loading || !inputPrompt.trim()}
              className="px-4 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer"
            >
              <Send size={14} />
              <span className="hidden sm:inline">{t('send', interfaceLang)}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
