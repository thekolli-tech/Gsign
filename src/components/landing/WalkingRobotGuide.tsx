import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  MessageCircle,
  Pause,
  Play,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { ActiveView } from '../../context/AppContext';

interface WalkingRobotGuideProps {
  onScrollToSection: (sectionId: string) => void;
  onNavigate: (view: ActiveView) => void;
  onRegister: () => void;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

const SECTION_PROMPTS = [
  "Hi! I'm GSign AI. Click me for a quick tour!",
  'Need an Employment Agreement in seconds? Ask me!',
  'Scroll or click me to explore AI, Signing & HR Vault!',
  'Compare Drawn, OTP & Biometric signing below!',
  'Ready to onboard your company? I can guide you!',
];

export const WalkingRobotGuide: React.FC<WalkingRobotGuideProps> = ({
  onScrollToSection,
  onNavigate,
  onRegister,
}) => {
  const [xPx, setXpx] = useState<number>(36);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);
  const [promptIndex, setPromptIndex] = useState(0);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: "Hey there! I'm GSign AI, your friendly workspace guide. What would you like to explore today?",
    },
  ]);

  const dirRef = useRef<1 | -1>(1);
  const xRef = useRef<number>(36);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const isWalking = !isHovered && !isPaused && !isOpen;

  // Smooth horizontal patrol across the viewport bottom
  useEffect(() => {
    if (!isWalking) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const maxX = Math.max(40, (window.innerWidth || 1024) - 108);
      const speed = 52; // px/sec gentle stroll
      let nextX = xRef.current + dirRef.current * speed * dt;

      if (nextX >= maxX) {
        nextX = maxX;
        dirRef.current = -1;
        setDirection(-1);
      } else if (nextX <= 20) {
        nextX = 20;
        dirRef.current = 1;
        setDirection(1);
      }

      xRef.current = nextX;
      setXpx(nextX);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isWalking]);

  // Cycle friendly speech bubble prompts every 6 seconds
  useEffect(() => {
    if (isOpen || bubbleDismissed) return;
    const timer = window.setInterval(() => {
      setPromptIndex((prev) => (prev + 1) % SECTION_PROMPTS.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isOpen, bubbleDismissed]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  const pushReply = (userText: string) => {
    const q = userText.toLowerCase();
    let reply: Omit<ChatMessage, 'id' | 'sender'>;

    if (q.includes('price') || q.includes('plan') || q.includes('cost') || q.includes('billing')) {
      reply = {
        text: 'We offer transparent monthly and annual paid plans for growing teams and enterprises—with zero hidden fees.',
        actionLabel: 'View Pricing Plans',
        onAction: () => {
          setIsOpen(false);
          onScrollToSection('pricing');
        },
      };
    } else if (q.includes('sign') || q.includes('otp') || q.includes('biometric') || q.includes('aadhaar')) {
      reply = {
        text: 'GSign supports Drawn Signatures, OTP-Verified Signing, and WebAuthn/Biometric verification with full audit trails.',
        actionLabel: 'Compare Signing Methods',
        onAction: () => {
          setIsOpen(false);
          onScrollToSection('compare');
        },
      };
    } else if (q.includes('ai') || q.includes('draft') || q.includes('agreement') || q.includes('offer')) {
      reply = {
        text: 'Just describe what you need (like an Employment Agreement or NDA) and GSign AI drafts, formats, and prepares it for signing.',
        actionLabel: 'Explore AI Features',
        onAction: () => {
          setIsOpen(false);
          onScrollToSection('features');
        },
      };
    } else if (q.includes('security') || q.includes('safe') || q.includes('encrypt') || q.includes('vault')) {
      reply = {
        text: 'Your agreements and HR files are protected with encrypted cloud storage, strict tenant isolation, and tamper-evident audit logs.',
        actionLabel: 'See How It Works',
        onAction: () => {
          setIsOpen(false);
          onScrollToSection('how-it-works');
        },
      };
    } else if (q.includes('start') || q.includes('register') || q.includes('signup') || q.includes('onboard')) {
      reply = {
        text: 'You can set up your company workspace in under 2 minutes—verify your email, choose a plan, and start sending agreements!',
        actionLabel: 'Create Company Account',
        onAction: () => {
          setIsOpen(false);
          onRegister();
        },
      };
    } else if (q.includes('demo') || q.includes('try')) {
      reply = {
        text: 'Want to test signing right away? Jump into our interactive Demo Sandbox!',
        actionLabel: 'Open Demo Sandbox',
        onAction: () => {
          setIsOpen(false);
          onNavigate('demo_agreement');
        },
      };
    } else {
      reply = {
        text: 'I can guide you through AI agreement drafting, e-signatures, HR Document Vault, or pricing. Pick a shortcut below or ask anything!',
        actionLabel: 'Tour All Features',
        onAction: () => {
          setIsOpen(false);
          onScrollToSection('features');
        },
      };
    }

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: userText },
      { id: `b-${Date.now() + 1}`, sender: 'bot', ...reply },
    ]);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');
    pushReply(trimmed);
  };

  const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const anchorRight = xPx > viewportWidth * 0.55;

  return (
    <div
      className="fixed bottom-3 z-40 select-none"
      style={{ left: `${Math.round(xPx)}px` }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Interactive Chat / Guide Popover */}
      {isOpen && (
        <div
          className={`absolute bottom-24 w-[310px] sm:w-[340px] rounded-2xl glass-panel-elevated overflow-hidden shadow-2xl ${
            anchorRight ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <Sparkles size={15} />
              <span className="text-xs font-bold tracking-tight">GSign AI Guide</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                title={isPaused ? 'Resume walking' : 'Pause walking'}
                aria-label={isPaused ? 'Resume walking' : 'Pause walking'}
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
                      : 'bg-[#F6D5DC]/75 dark:bg-[#3B2429] text-[#2B1B1E] dark:text-[#F6D5DC] rounded-bl-sm'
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

          {/* Quick-guide topic chips */}
          <div className="flex flex-wrap gap-1.5 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/25 px-3 py-2">
            {[
              { label: 'Draft with AI', query: 'How does AI agreement drafting work?' },
              { label: 'Signing Methods', query: 'What signing methods do you support?' },
              { label: 'Pricing', query: 'What plans and pricing do you offer?' },
              { label: 'Start Setup', query: 'How do I start and register?' },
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
              placeholder="Ask GSign AI anything..."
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

      {/* Floating Speech Bubble while walking */}
      {!isOpen && !bubbleDismissed && (
        <div
          className={`absolute bottom-[86px] w-56 rounded-2xl glass-panel-elevated px-3 py-2 text-[11px] font-medium text-[#2B1B1E] dark:text-[#F6D5DC] shadow-lg ${
            anchorRight ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="text-left leading-snug hover:text-[#7A1E33] dark:hover:text-white cursor-pointer"
            >
              {SECTION_PROMPTS[promptIndex]}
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

      {/* Cute Animated Walking Robot Button */}
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setBubbleDismissed(false);
        }}
        aria-label="Open GSign AI interactive robot guide"
        title="Click to chat with GSign AI"
        className={`group relative flex flex-col items-center focus:outline-none cursor-pointer ${
          isWalking ? 'robot-walking' : 'robot-idle'
        }`}
      >
        <div
          className="transition-transform duration-300"
          style={{ transform: `scaleX(${direction})` }}
        >
          <svg
            width="74"
            height="82"
            viewBox="0 0 80 88"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-lg"
          >
            {/* Antenna */}
            <line x1="40" y1="6" x2="40" y2="14" stroke="#9E3F55" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="40" cy="5" r="3" fill="#40E0D0" />

            {/* Head */}
            <rect x="17" y="13" width="46" height="30" rx="14" fill="#FFFFFF" stroke="#C86B82" strokeWidth="2" />
            {/* Ear pods */}
            <rect x="12" y="22" width="6" height="12" rx="3" fill="#9E3F55" />
            <rect x="62" y="22" width="6" height="12" rx="3" fill="#9E3F55" />
            {/* Visor */}
            <rect x="23" y="18" width="34" height="20" rx="9" fill="#2B1B1E" />
            {/* Happy glowing cyan eyes ^^ */}
            <path
              d="M29 28.5C30.2 25.5 34.8 25.5 36 28.5"
              stroke="#5EEAD4"
              strokeWidth="2.8"
              strokeLinecap="round"
              className="robot-eye"
            />
            <path
              d="M44 28.5C45.2 25.5 49.8 25.5 51 28.5"
              stroke="#5EEAD4"
              strokeWidth="2.8"
              strokeLinecap="round"
              className="robot-eye"
            />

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
            {/* Chest heart/AI core */}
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

        {/* Ground Shadow + Chat Badge */}
        <div className="h-2 w-12 rounded-full bg-[#2B1B1E]/20 dark:bg-black/45 blur-[2px] -mt-1" />
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#9E3F55] px-2 py-0.5 text-[9px] font-bold text-white shadow-sm group-hover:bg-[#7A1E33]">
          <MessageCircle size={9} />
          <span>Chat</span>
        </span>
      </button>
    </div>
  );
};
