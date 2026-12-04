import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  MessageCircle,
  Pause,
  Play,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ActiveView, useApp } from '../../context/AppContext';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

const getContextTips = (activeView: ActiveView, firstName?: string): string[] => {
  const hi = firstName ? `Hey ${firstName}!` : 'Hi there!';
  switch (activeView) {
    case 'landing':
      return [
        `${hi} I'm Signo, your GSign AI buddy. Click me to chat!`,
        'Want an Employment Agreement drafted in 10 seconds? Ask me!',
        'Try the Sun/Moon button at the top to switch Light & Dark mode!',
        'Scroll down to compare Drawn, OTP & Biometric signing!',
      ];
    case 'dashboard':
      return [
        `${hi} Welcome back! Need help navigating your workspace?`,
        'I can jump you straight to Agreements, Templates, or HR!',
        'Click me anytime if you want a quick walkthrough.',
      ];
    case 'agreements':
    case 'agreement_detail':
      return [
        'Tip: You can generate agreements with AI or send via OTP/eSign!',
        'Need to check signing status or audit trail? Just ask me!',
      ];
    case 'interview_forms':
    case 'interview_appointments':
      return [
        'Managing Recruitment? I can guide you between Forms & Appointments!',
      ];
    case 'employees':
    case 'vault':
    case 'onboarding':
      return [
        'All HR files in Document Vault are encrypted & tenant-isolated!',
      ];
    case 'pricing':
      return [
        'Annual plans save 17%! Ask me which plan fits your team best.',
      ];
    default:
      return [
        `${hi} I'm Signo! Click me anytime to chat or jump to any module.`,
        'Ask me anything about agreements, signing, HR, or pricing!',
      ];
  }
};

export const WalkingRobotGuide: React.FC = () => {
  const { activeView, setActiveView, setPreselectedPlan, currentUser, toggleTheme, theme } = useApp();

  const firstName = currentUser?.fullName?.trim().split(/\s+/)[0];

  // Position in viewport (x from left, bottom from viewport bottom so he's never stuck at bottom edge)
  const [pos, setPos] = useState<{ x: number; bottom: number }>({ x: 48, bottom: 112 });
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: firstName
        ? `Hey ${firstName}! I'm Signo, your living GSign AI companion. Talk to me anytime!`
        : "Hey human! I'm Signo, your living GSign AI companion. Ask me anything or let me guide you!",
    },
  ]);

  const posRef = useRef(pos);
  const velRef = useRef<{ vx: number; vy: number }>({ vx: 44, vy: 14 });
  const draggingRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origBottom: number; moved: boolean }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 48,
    origBottom: 112,
    moved: false,
  });
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const tips = getContextTips(activeView, firstName);
  const isWalking = !isHovered && !isPaused && !isOpen;

  // Natural eye blinking every ~3.8s
  useEffect(() => {
    const blinkInterval = window.setInterval(() => {
      setIsBlinking(true);
      window.setTimeout(() => setIsBlinking(false), 160);
    }, 3800);
    return () => window.clearInterval(blinkInterval);
  }, []);

  // Roam smoothly in both X and Y (above bottom edge: 88px..230px)
  useEffect(() => {
    if (!isWalking) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      if (draggingRef.current.active) {
        lastTime = now;
        rafId = requestAnimationFrame(step);
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const vw = window.innerWidth || 1024;
      const vh = window.innerHeight || 768;
      const maxX = Math.max(40, vw - 104);
      const minBottom = 88;
      const maxBottom = Math.max(140, Math.min(250, vh - 220));

      let nextX = posRef.current.x + velRef.current.vx * dt;
      let nextBottom = posRef.current.bottom + velRef.current.vy * dt;

      if (nextX >= maxX) {
        nextX = maxX;
        velRef.current.vx = -Math.abs(velRef.current.vx);
        setDirection(-1);
      } else if (nextX <= 20) {
        nextX = 20;
        velRef.current.vx = Math.abs(velRef.current.vx);
        setDirection(1);
      }

      if (nextBottom >= maxBottom) {
        nextBottom = maxBottom;
        velRef.current.vy = -Math.abs(velRef.current.vy);
      } else if (nextBottom <= minBottom) {
        nextBottom = minBottom;
        velRef.current.vy = Math.abs(velRef.current.vy);
      }

      posRef.current = { x: nextX, bottom: nextBottom };
      setPos({ x: nextX, bottom: nextBottom });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isWalking]);

  // Cycle contextual speech bubble prompts
  useEffect(() => {
    setPromptIndex(0);
    setBubbleDismissed(false);
  }, [activeView]);

  useEffect(() => {
    if (isOpen || bubbleDismissed) return;
    const timer = window.setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % tips.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [isOpen, bubbleDismissed, tips.length]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const speakText = (text: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.05;
      utter.pitch = 1.12;
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setIsSpeaking(false);
    }
  };

  const navigateOrScroll = (view: ActiveView, sectionId?: string) => {
    setIsOpen(false);
    if (activeView !== view) {
      if (view === 'register_company') setPreselectedPlan(null);
      setActiveView(view);
      if (sectionId) {
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
      return;
    }
    if (sectionId) {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const pushReply = (userText: string) => {
    const q = userText.toLowerCase();
    let reply: Omit<ChatMessage, 'id' | 'sender'>;

    if (/\b(hi|hello|hey|yo|namaste|good morning|good evening)\b/.test(q)) {
      reply = {
        text: firstName
          ? `Hey ${firstName}! Great to see you! Ask me anything about GSign or tell me where you'd like to go.`
          : "Hello human! I'm Signo, roaming around GSign to help you out. What can I help you with today?",
      };
    } else if (q.includes('who are you') || q.includes('your name') || q.includes('how are you')) {
      reply = {
        text: "I'm Signo, GSign's living AI assistant! I'm doing great—patrolling the workspace, drafting agreements, and helping humans like you.",
      };
    } else if (q.includes('joke')) {
      reply = {
        text: 'Why did the PDF go to therapy? Because it had too many unresolved signatures! Want to see how fast I sign them?',
        actionLabel: 'Try Demo Sandbox',
        onAction: () => navigateOrScroll('demo_agreement'),
      };
    } else if (q.includes('theme') || q.includes('dark') || q.includes('light')) {
      reply = {
        text: `You're currently in ${theme} mode! Want me to switch it for you right now?`,
        actionLabel: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        onAction: () => toggleTheme(),
      };
    } else if (q.includes('price') || q.includes('plan') || q.includes('cost') || q.includes('billing')) {
      reply = {
        text: 'We offer transparent monthly and annual paid plans (annual saves 17%!). Let me take you to the plans.',
        actionLabel: 'View Pricing',
        onAction: () => navigateOrScroll(activeView === 'landing' ? 'landing' : 'pricing', activeView === 'landing' ? 'pricing' : undefined),
      };
    } else if (q.includes('sign') || q.includes('otp') || q.includes('biometric') || q.includes('aadhaar')) {
      reply = {
        text: 'GSign supports Drawn Signatures, OTP-Verified Signing, and Biometric/WebAuthn verification with full audit trails.',
        actionLabel: activeView === 'landing' ? 'Compare Signing' : 'Open Agreements',
        onAction: () => navigateOrScroll(activeView === 'landing' ? 'landing' : 'agreements', activeView === 'landing' ? 'compare' : undefined),
      };
    } else if (q.includes('recruit') || q.includes('interview') || q.includes('hr') || q.includes('employee') || q.includes('vault')) {
      reply = {
        text: 'GSign includes Recruitment (Interview Forms & Appointments), Employee Onboarding, and an encrypted Document Vault!',
        actionLabel: currentUser ? 'Open Employees' : 'Explore Features',
        onAction: () => navigateOrScroll(currentUser ? 'employees' : 'landing', currentUser ? undefined : 'features'),
      };
    } else if (q.includes('ai') || q.includes('draft') || q.includes('agreement') || q.includes('offer')) {
      reply = {
        text: 'Describe any agreement—like an Employment Offer or NDA—and GSign AI drafts, formats, and prepares it for signing in seconds.',
        actionLabel: currentUser ? 'Open AI Assistant' : 'Explore AI Features',
        onAction: () => navigateOrScroll(currentUser ? 'ai_assistant' : 'landing', currentUser ? undefined : 'features'),
      };
    } else if (q.includes('start') || q.includes('register') || q.includes('signup') || q.includes('onboard')) {
      reply = {
        text: 'Setting up your workspace takes under 2 minutes—verify your email, pick a plan, and start sending agreements!',
        actionLabel: currentUser ? 'Go to Dashboard' : 'Create Company Account',
        onAction: () => navigateOrScroll(currentUser ? 'dashboard' : 'register_company'),
      };
    } else if (q.includes('thank')) {
      reply = {
        text: "You're very welcome! I'll be floating right here whenever you need me.",
      };
    } else {
      reply = {
        text: "I'm here across every page to guide you! Ask me about AI drafting, e-signatures, HR & Recruitment, pricing, or switching themes.",
        actionLabel: currentUser ? 'Go to Dashboard' : 'Tour Features',
        onAction: () => navigateOrScroll(currentUser ? 'dashboard' : 'landing', currentUser ? undefined : 'features'),
      };
    }

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: userText },
      { id: `b-${Date.now() + 1}`, sender: 'bot', ...reply },
    ]);
    speakText(reply.text);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');
    pushReply(trimmed);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: posRef.current.x,
      origBottom: posRef.current.bottom,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      draggingRef.current.moved = true;
    }
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const nextX = Math.max(12, Math.min(vw - 96, draggingRef.current.origX + dx));
    const nextBottom = Math.max(24, Math.min(vh - 130, draggingRef.current.origBottom - dy));
    if (dx !== 0) setDirection(dx > 0 ? 1 : -1);
    posRef.current = { x: nextX, bottom: nextBottom };
    setPos({ x: nextX, bottom: nextBottom });
  };

  const handlePointerUp = () => {
    const wasMoved = draggingRef.current.moved;
    draggingRef.current.active = false;
    if (!wasMoved) {
      setIsOpen((prev) => {
        const next = !prev;
        if (next) {
          speakText(firstName ? `Hey ${firstName}, how can I help?` : 'Hey there! How can I help?');
        }
        return next;
      });
      setBubbleDismissed(false);
    }
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const anchorRight = pos.x > vw * 0.52;
  const openBelow = pos.bottom > vh * 0.55;

  return (
    <div
      className="fixed z-50 select-none"
      style={{ left: `${Math.round(pos.x)}px`, bottom: `${Math.round(pos.bottom)}px` }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Interactive Chat / Guide Popover */}
      {isOpen && (
        <div
          className={`absolute w-[310px] sm:w-[340px] rounded-2xl glass-panel-elevated overflow-hidden shadow-2xl ${
            anchorRight ? 'right-0' : 'left-0'
          } ${openBelow ? 'top-28' : 'bottom-24'}`}
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <Sparkles size={15} />
              <span className="text-xs font-bold tracking-tight">Signo · GSign AI</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next && 'speechSynthesis' in window) window.speechSynthesis.cancel();
                }}
                title={voiceEnabled ? 'Mute voice' : 'Unmute voice'}
                aria-label={voiceEnabled ? 'Mute voice' : 'Unmute voice'}
                className="rounded-lg p-1 text-white/85 hover:bg-white/20 hover:text-white cursor-pointer"
              >
                {voiceEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              </button>
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                title={isPaused ? 'Resume roaming' : 'Pause roaming'}
                aria-label={isPaused ? 'Resume roaming' : 'Pause roaming'}
                className="rounded-lg p-1 text-white/85 hover:bg-white/20 hover:text-white cursor-pointer"
              >
                {isPaused ? <Play size={13} /> : <Pause size={13} />}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close guide"
                className="rounded-lg p-1 text-white/85 hover:bg-white/20 hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-3 space-y-2.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-[#9E3F55] text-white rounded-br-sm'
                      : 'bg-[#F6D5DC]/80 dark:bg-[#3B2429] text-[#2B1B1E] dark:text-[#F6D5DC] rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                {m.actionLabel && m.onAction && (
                  <button
                    type="button"
                    onClick={m.onAction}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3 py-1 text-[11px] font-semibold text-white shadow-xs hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer"
                  >
                    <span>{m.actionLabel}</span>
                    <ArrowRight size={11} />
                  </button>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/25 px-3 py-2">
            {[
              { label: 'Hi Signo!', query: 'Hi!' },
              { label: 'AI Drafting', query: 'How does AI agreement drafting work?' },
              { label: 'Signing', query: 'What signing methods do you support?' },
              { label: 'Pricing', query: 'What plans and pricing do you offer?' },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => pushReply(chip.query)}
                className="rounded-full border border-[#E8A8B8] dark:border-[#C86B82]/40 bg-white/80 dark:bg-[#3B2429] px-2.5 py-1 text-[10px] font-semibold text-[#7A1E33] dark:text-[#F6D5DC] hover:bg-[#F6D5DC] dark:hover:bg-[#4A2C33] cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/25 p-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Talk to Signo..."
              className="flex-1 rounded-xl bg-white/85 dark:bg-[#3B2429] border border-[#E8A8B8]/70 dark:border-[#C86B82]/35 px-2.5 py-1.5 text-xs text-[#2B1B1E] dark:text-[#F6D5DC] placeholder:text-neutral-500 outline-none focus:border-[#9E3F55]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-r from-[#C86B82] to-[#9E3F55] text-white hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer"
            >
              <Send size={13} />
            </button>
          </form>
        </div>
      )}

      {/* Floating Speech Bubble while roaming */}
      {!isOpen && !bubbleDismissed && (
        <div
          className={`absolute w-56 rounded-2xl glass-panel-elevated px-3 py-2 text-[11px] font-medium text-[#2B1B1E] dark:text-[#F6D5DC] shadow-lg ${
            anchorRight ? 'right-0' : 'left-0'
          } ${openBelow ? 'top-[92px]' : 'bottom-[92px]'}`}
        >
          <div className="flex items-start justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="text-left leading-snug hover:text-[#7A1E33] dark:hover:text-white cursor-pointer"
            >
              {tips[promptIndex % tips.length]}
            </button>
            <button
              type="button"
              onClick={() => setBubbleDismissed(true)}
              aria-label="Dismiss tip"
              className="shrink-0 rounded p-0.5 text-neutral-400 hover:text-[#7A1E33] dark:hover:text-white cursor-pointer"
            >
              <X size={11} />
            </button>
          </div>
        </div>
      )}

      {/* Living Animated Robot (drag to move, click to talk) */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="Talk to Signo, GSign AI interactive guide"
        title="Click to talk or drag me anywhere!"
        className={`group relative flex flex-col items-center focus:outline-none touch-none cursor-grab active:cursor-grabbing ${
          isWalking ? 'robot-walking' : 'robot-idle'
        }`}
      >
        <div
          className="transition-transform duration-300"
          style={{ transform: `scaleX(${direction})` }}
        >
          <svg
            width="76"
            height="84"
            viewBox="0 0 80 88"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-lg"
          >
            {/* Antenna */}
            <line x1="40" y1="6" x2="40" y2="14" stroke="#9E3F55" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="40" cy="5" r={isSpeaking ? 3.8 : 3} fill="#40E0D0" />

            {/* Head */}
            <rect x="17" y="13" width="46" height="30" rx="14" fill="#FFFFFF" stroke="#C86B82" strokeWidth="2" />
            {/* Ear pods */}
            <rect x="12" y="22" width="6" height="12" rx="3" fill="#9E3F55" />
            <rect x="62" y="22" width="6" height="12" rx="3" fill="#9E3F55" />
            {/* Visor */}
            <rect x="23" y="18" width="34" height="20" rx="9" fill="#2B1B1E" />

            {/* Expressive Eyes (blink / happy ^^) */}
            {isBlinking ? (
              <>
                <line x1="29" y1="28" x2="36" y2="28" stroke="#5EEAD4" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="44" y1="28" x2="51" y2="28" stroke="#5EEAD4" strokeWidth="2.5" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M29 28.5C30.2 25.5 34.8 25.5 36 28.5" stroke="#5EEAD4" strokeWidth="2.8" strokeLinecap="round" />
                <path d="M44 28.5C45.2 25.5 49.8 25.5 51 28.5" stroke="#5EEAD4" strokeWidth="2.8" strokeLinecap="round" />
              </>
            )}

            {/* Animated talking mouth glow */}
            {isSpeaking && (
              <rect x="35" y="32.5" width="10" height="3" rx="1.5" fill="#5EEAD4" />
            )}

            {/* Neck */}
            <rect x="35" y="43" width="10" height="4" rx="2" fill="#C86B82" />

            {/* Left Arm */}
            <g className="robot-arm-left" style={{ transformOrigin: '22px 52px' }}>
              <rect x="12" y="49" width="9" height="17" rx="4.5" fill="#FFFFFF" stroke="#C86B82" strokeWidth="1.8" />
            </g>

            {/* Right Waving Arm */}
            <g className="robot-arm-right" style={{ transformOrigin: '58px 52px' }}>
              <rect x="59" y="46" width="9" height="17" rx="4.5" fill="#FFFFFF" stroke="#C86B82" strokeWidth="1.8" />
            </g>

            {/* Torso */}
            <rect x="23" y="47" width="34" height="24" rx="11" fill="#FFFFFF" stroke="#C86B82" strokeWidth="2" />
            {/* Chest core */}
            <circle cx="40" cy="59" r="4.5" fill="#F6D5DC" stroke="#9E3F55" strokeWidth="1.5" />
            <circle cx="40" cy="59" r="2" fill="#5EEAD4" />

            {/* Walking Legs */}
            <g className="robot-leg-left" style={{ transformOrigin: '32px 70px' }}>
              <rect x="28" y="69" width="8" height="12" rx="4" fill="#9E3F55" />
            </g>
            <g className="robot-leg-right" style={{ transformOrigin: '48px 70px' }}>
              <rect x="44" y="69" width="8" height="12" rx="4" fill="#C86B82" />
            </g>
          </svg>
        </div>

        <div className="h-2 w-12 rounded-full bg-[#2B1B1E]/20 dark:bg-black/45 blur-[2px] -mt-1" />
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#9E3F55] px-2.5 py-0.5 text-[9px] font-bold text-white shadow-sm group-hover:bg-[#7A1E33]">
          <MessageCircle size={9} />
          <span>Talk to Signo</span>
        </span>
      </button>
    </div>
  );
};
