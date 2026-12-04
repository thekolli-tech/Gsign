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
import confidentImg from '../../assets/character/confident.png';
import presentImg from '../../assets/character/present.png';
import celebrateImg from '../../assets/character/celebrate.png';
import laptopImg from '../../assets/character/laptop.png';
import thinkingImg from '../../assets/character/thinking.png';
import cheeringImg from '../../assets/character/cheering.png';
import walk1Img from '../../assets/character/walk1.png';
import walk2Img from '../../assets/character/walk2.png';
import walk3Img from '../../assets/character/walk3.png';
import walk4Img from '../../assets/character/walk4.png';

const WALK_FRAMES = [walk1Img, walk2Img, walk3Img, walk4Img];

type CharacterPose = 'confident' | 'present' | 'celebrate' | 'laptop' | 'thinking' | 'cheering';

const POSE_SRC: Record<CharacterPose, string> = {
  confident: confidentImg,
  present: presentImg,
  celebrate: celebrateImg,
  laptop: laptopImg,
  thinking: thinkingImg,
  cheering: cheeringImg,
};

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface PromptCheckIn {
  question: string;
  yesLabel: string;
  laterLabel: string;
  yesReply: string;
  actionView?: ActiveView;
  actionSection?: string;
}

const getCheckInForView = (activeView: ActiveView, firstName?: string): PromptCheckIn => {
  const hi = firstName ? `Hey ${firstName}!` : 'Hey there!';
  switch (activeView) {
    case 'landing':
      return {
        question: `${hi} Want me to help you create or sign an agreement?`,
        yesLabel: 'Yes, show me!',
        laterLabel: 'Talk to SUJI',
        yesReply: 'Nice! Let me show you how fast GSign AI works!',
        actionView: 'landing',
        actionSection: 'features',
      };
    case 'dashboard':
      return {
        question: `${hi} Need a quick hand navigating your workspace?`,
        yesLabel: 'Yes, guide me',
        laterLabel: 'Talk to SUJI',
        yesReply: 'Nice! Ask me anything or pick a shortcut below!',
      };
    case 'agreements':
    case 'agreement_detail':
      return {
        question: `${hi} Want to draft a new agreement with AI?`,
        yesLabel: 'Yes, open AI',
        laterLabel: 'Talk to SUJI',
        yesReply: 'Awesome! Taking you to the AI Assistant!',
        actionView: 'ai_assistant',
      };
    case 'pricing':
      return {
        question: `${hi} Need help choosing the right plan?`,
        yesLabel: 'Yes, help me',
        laterLabel: 'Talk to SUJI',
        yesReply: 'Annual plans save 17%! Tell me your team size and I will recommend one.',
      };
    default:
      return {
        question: `${hi} Have a question about GSign? I'm right here!`,
        yesLabel: 'Yes, guide me',
        laterLabel: 'Talk to SUJI',
        yesReply: 'Awesome! What would you like to do today?',
      };
  }
};

export const WalkingRobotGuide: React.FC = () => {
  const { activeView, setActiveView, setPreselectedPlan, currentUser, toggleTheme, theme } = useApp();

  const firstName = currentUser?.fullName?.trim().split(/\s+/)[0];

  // Phase mimics reference video: walk-in -> ask (with Yes / Remind me later) -> walk-out -> returns periodically
  const [phase, setPhase] = useState<'walking-in' | 'asking' | 'walking-out' | 'resting'>('walking-in');
  const [pos, setPos] = useState<{ x: number; bottom: number }>({ x: -110, bottom: 96 });
  const [direction, setDirection] = useState<1 | -1>(1);
  const [pose, setPose] = useState<CharacterPose>('confident');
  const [walkFrame, setWalkFrame] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [statusReply, setStatusReply] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: firstName
        ? `Hey ${firstName}! I'm SUJI, your GSign AI guide. Ask me anything or let me take you where you need!`
        : "Hey there! I'm SUJI, your GSign AI guide. Ask me anything or let me show you around!",
    },
  ]);

  const posRef = useRef(pos);
  const draggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origBottom: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 48,
    origBottom: 96,
    moved: false,
  });
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const checkIn = getCheckInForView(activeView, firstName);

  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const pickFemaleVoice = (): SpeechSynthesisVoice | undefined => {
    const voices = voicesRef.current.length
      ? voicesRef.current
      : window.speechSynthesis.getVoices();
    const femalePattern =
      /female|woman|zira|aria|jenny|neerja|heera|samantha|victoria|karen|moira|tessa|veena|hazel|susan|eva|sonia|libby|natasha|fiona/i;
    const enFemale = voices.find((v) => v.lang.startsWith('en') && femalePattern.test(v.name));
    if (enFemale) return enFemale;
    const anyFemale = voices.find((v) => femalePattern.test(v.name));
    if (anyFemale) return anyFemale;
    return voices.find((v) => v.lang.startsWith('en')) || voices[0];
  };

  const speakText = (text: string) => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const femaleVoice = pickFemaleVoice();
      if (femaleVoice) utter.voice = femaleVoice;
      utter.lang = femaleVoice?.lang || 'en-US';
      utter.rate = 1.02;
      utter.pitch = 1.2;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  };

  // Trigger a fresh walk-in when switching pages
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      posRef.current = { x: 48, bottom: 96 };
      setPos({ x: 48, bottom: 96 });
      setPhase('asking');
      setPose('present');
      return;
    }
    setStatusReply(null);
    posRef.current = { x: -110, bottom: 96 };
    setPos({ x: -110, bottom: 96 });
    setDirection(1);
    setPose('confident');
    setPhase('walking-in');
  }, [activeView]);

  // Smooth walk-in / walk-out animation like the reference video
  useEffect(() => {
    if (isPaused || isOpen || isHovered) return;
    if (phase !== 'walking-in' && phase !== 'walking-out') return;

    let rafId = 0;
    let lastTime = performance.now();
    const targetX = Math.min(72, Math.max(28, (window.innerWidth || 1024) * 0.06));
    const exitX = (window.innerWidth || 1024) + 120;

    const step = (now: number) => {
      if (draggingRef.current.active) {
        lastTime = now;
        rafId = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const speed = 155; // brisk friendly walk

      if (phase === 'walking-in') {
        const nextX = posRef.current.x + speed * dt;
        if (nextX >= targetX) {
          posRef.current = { ...posRef.current, x: targetX };
          setPos(posRef.current);
          setPose('present');
          setPhase('asking');
          return;
        }
        posRef.current = { ...posRef.current, x: nextX };
        setPos(posRef.current);
      } else if (phase === 'walking-out') {
        const nextX = posRef.current.x + speed * 1.15 * dt;
        if (nextX >= exitX) {
          setPhase('resting');
          return;
        }
        posRef.current = { ...posRef.current, x: nextX };
        setPos(posRef.current);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [phase, isPaused, isOpen, isHovered]);

  // If she walked off after "Remind me later", return gently after 28s
  useEffect(() => {
    if (phase !== 'resting') return;
    const timer = window.setTimeout(() => {
      posRef.current = { x: -110, bottom: 96 };
      setPos({ x: -110, bottom: 96 });
      setDirection(1);
      setStatusReply(null);
      setPose('confident');
      setPhase('walking-in');
    }, 28000);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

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

  const handleQuickYes = () => {
    setPose('celebrate');
    setStatusReply(checkIn.yesReply);
    speakText(checkIn.yesReply);
    window.setTimeout(() => {
      setStatusReply(null);
      if (checkIn.actionView || checkIn.actionSection) {
        navigateOrScroll(checkIn.actionView || activeView, checkIn.actionSection);
      } else {
        setPose('laptop');
        setIsOpen(true);
      }
    }, 1100);
  };

  const handleQuickTalk = () => {
    setStatusReply(null);
    setPose('laptop');
    setIsOpen(true);
    speakText(firstName ? `Hi ${firstName}! Let's chat!` : "Hi! I'm SUJI, let's chat!");
  };

  const pushReply = (userText: string) => {
    const q = userText.toLowerCase();
    let reply: Omit<ChatMessage, 'id' | 'sender'>;
    let nextPose: CharacterPose = 'present';

    if (/\b(hi|hello|hey|yo|namaste|good morning|good evening)\b/.test(q)) {
      nextPose = 'cheering';
      reply = {
        text: firstName
          ? `Hey ${firstName}! Great to see you! Ask me anything or tell me where you want to go.`
          : "Hey there! I'm SUJI, your GSign AI guide. How can I help you today?",
      };
    } else if (q.includes('who are you') || q.includes('your name') || q.includes('how are you')) {
      nextPose = 'confident';
      reply = {
        text: "I'm SUJI, GSign's interactive AI guide! I help visitors explore AI drafting, e-signatures, HR Vault, and onboarding.",
      };
    } else if (q.includes('theme') || q.includes('dark') || q.includes('light')) {
      nextPose = 'celebrate';
      reply = {
        text: `You're in ${theme} mode right now. Want me to switch it for you?`,
        actionLabel: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        onAction: () => toggleTheme(),
      };
    } else if (q.includes('price') || q.includes('plan') || q.includes('cost') || q.includes('billing')) {
      nextPose = 'thinking';
      reply = {
        text: 'We have transparent monthly and annual plans (annual saves 17%!). Let me show you the plans.',
        actionLabel: 'View Pricing',
        onAction: () =>
          navigateOrScroll(
            activeView === 'landing' ? 'landing' : 'pricing',
            activeView === 'landing' ? 'pricing' : undefined,
          ),
      };
    } else if (q.includes('sign') || q.includes('otp') || q.includes('biometric') || q.includes('aadhaar')) {
      nextPose = 'present';
      reply = {
        text: 'GSign supports Drawn Signatures, OTP-Verified Signing, and Biometric/WebAuthn verification with full audit trails.',
        actionLabel: activeView === 'landing' ? 'Compare Signing' : 'Open Agreements',
        onAction: () =>
          navigateOrScroll(
            activeView === 'landing' ? 'landing' : 'agreements',
            activeView === 'landing' ? 'compare' : undefined,
          ),
      };
    } else if (q.includes('ai') || q.includes('draft') || q.includes('agreement') || q.includes('offer')) {
      nextPose = 'laptop';
      reply = {
        text: 'Tell GSign AI what you need—like an Employment Agreement or NDA—and it drafts and prepares it for signing in seconds!',
        actionLabel: currentUser ? 'Open AI Assistant' : 'Explore AI Features',
        onAction: () =>
          navigateOrScroll(
            currentUser ? 'ai_assistant' : 'landing',
            currentUser ? undefined : 'features',
          ),
      };
    } else if (q.includes('start') || q.includes('register') || q.includes('signup') || q.includes('onboard')) {
      nextPose = 'celebrate';
      reply = {
        text: 'Workspace setup takes under 2 minutes—verify your email, choose a plan, and start sending agreements!',
        actionLabel: currentUser ? 'Go to Dashboard' : 'Create Company Account',
        onAction: () => navigateOrScroll(currentUser ? 'dashboard' : 'register_company'),
      };
    } else {
      nextPose = 'thinking';
      reply = {
        text: 'I can help you with AI agreement drafting, e-signatures, HR Document Vault, or pricing. Try a quick topic below!',
        actionLabel: currentUser ? 'Go to Dashboard' : 'Tour Features',
        onAction: () =>
          navigateOrScroll(
            currentUser ? 'dashboard' : 'landing',
            currentUser ? undefined : 'features',
          ),
      };
    }

    setPose(nextPose);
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
    const nextX = Math.max(12, Math.min(vw - 110, draggingRef.current.origX + dx));
    const nextBottom = Math.max(24, Math.min(vh - 180, draggingRef.current.origBottom - dy));
    if (dx !== 0) setDirection(dx > 0 ? 1 : -1);
    posRef.current = { x: nextX, bottom: nextBottom };
    setPos({ x: nextX, bottom: nextBottom });
  };

  const handlePointerUp = () => {
    const wasMoved = draggingRef.current.moved;
    draggingRef.current.active = false;
    if (!wasMoved) {
      setPhase('asking');
      setPose((prev) => (prev === 'present' ? 'laptop' : 'present'));
      setIsOpen((prev) => {
        const next = !prev;
        if (next) {
          speakText(firstName ? `Hey ${firstName}, how can I help?` : 'Hey there! How can I help?');
        }
        return next;
      });
    }
  };

  // When she's resting off-screen, show a small friendly "Summon Aria" pill so she's always accessible
  if (phase === 'resting' && !isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          posRef.current = { x: -110, bottom: 96 };
          setPos({ x: -110, bottom: 96 });
          setDirection(1);
          setStatusReply(null);
          setPose('confident');
          setPhase('walking-in');
        }}
        className="fixed bottom-6 left-6 z-50 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3.5 py-2 text-xs font-semibold text-white shadow-lg hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer"
      >
        <MessageCircle size={14} />
        <span>Ask SUJI</span>
      </button>
    );
  }

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const anchorRight = pos.x > vw * 0.52;
  const openBelow = pos.bottom > vh * 0.55;
  const isWalking = (phase === 'walking-in' || phase === 'walking-out') && !isPaused && !isOpen && !isHovered;

  // Cycle 4-frame walk animation when walking
  useEffect(() => {
    if (!isWalking) return;
    const frameTimer = window.setInterval(() => {
      setWalkFrame((prev) => (prev + 1) % WALK_FRAMES.length);
    }, 165);
    return () => window.clearInterval(frameTimer);
  }, [isWalking]);

  return (
    <div
      className="fixed z-50 select-none"
      style={{ left: `${Math.round(pos.x)}px`, bottom: `${Math.round(pos.bottom)}px` }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Interactive Chat Popover */}
      {isOpen && (
        <div
          className={`absolute w-[310px] sm:w-[340px] rounded-2xl glass-panel-elevated overflow-hidden shadow-2xl ${
            anchorRight ? 'right-0' : 'left-0'
          } ${openBelow ? 'top-56 sm:top-64' : 'bottom-56 sm:bottom-64'}`}
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3.5 py-2.5 text-white">
            <div className="flex items-center gap-2">
              <Sparkles size={15} />
              <span className="text-xs font-bold tracking-tight">SUJI · GSign AI Guide</span>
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
              { label: 'Hi SUJI!', query: 'Hi!' },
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
              placeholder="Talk to SUJI..."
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

      {/* Video-style "Comes and Asks" Prompt Bubble with Yes / Remind me later */}
      {!isOpen && phase === 'asking' && (
        <div
          className={`absolute w-64 rounded-2xl glass-panel-elevated p-3 text-xs text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xl ${
            anchorRight ? 'right-0' : 'left-28 sm:left-32'
          } bottom-[172px] sm:bottom-[196px]`}
        >
          {statusReply ? (
            <p className="font-semibold text-[#7A1E33] dark:text-[#E8A8B8]">{statusReply}</p>
          ) : (
            <>
              <p className="font-semibold leading-snug">{checkIn.question}</p>
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleQuickYes}
                  className="rounded-lg bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3 py-1 text-[11px] font-bold text-white shadow-xs hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer"
                >
                  {checkIn.yesLabel}
                </button>
                <button
                  type="button"
                  onClick={handleQuickTalk}
                  className="rounded-lg border border-[#E8A8B8] dark:border-[#C86B82]/40 bg-white/80 dark:bg-[#3B2429] px-2.5 py-1 text-[11px] font-medium text-[#2B1B1E] dark:text-[#F6D5DC] hover:bg-[#F6D5DC]/60 dark:hover:bg-[#4A2C33] cursor-pointer"
                >
                  {checkIn.laterLabel}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Living Female 3D Character Sprite */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="Talk to SUJI, GSign AI interactive guide"
        title="Click to talk to SUJI or drag her anywhere!"
        className={`group relative flex flex-col items-center focus:outline-none touch-none cursor-grab active:cursor-grabbing ${
          isWalking ? 'robot-walking' : ''
        }`}
      >
        <img
          src={isWalking ? WALK_FRAMES[walkFrame] : POSE_SRC[pose]}
          alt="SUJI - GSign AI Companion"
          draggable={false}
          className="h-48 sm:h-56 w-auto object-contain drop-shadow-[0_12px_22px_rgba(43,27,30,0.38)] transition-transform duration-300"
          style={{ transform: `scaleX(${direction})` }}
        />
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#9E3F55] px-3 py-1 text-[11px] font-bold text-white shadow-sm group-hover:bg-[#7A1E33]">
          <MessageCircle size={11} />
          <span>Talk to SUJI</span>
        </span>
      </button>
    </div>
  );
};
