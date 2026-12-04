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

const ease = (p: number) => p * p * (3 - 2 * p);

export const WalkingRobotGuide: React.FC = () => {
  const { activeView, setActiveView, setPreselectedPlan, currentUser, toggleTheme, theme } = useApp();

  const firstName = currentUser?.fullName?.trim().split(/\s+/)[0];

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
  const [motionStyle, setMotionStyle] = useState<{
    dy: number;
    rot: number;
    scaleX: number;
    scaleY: number;
    shadowScale: number;
  }>({ dy: 0, rot: 0, scaleX: 1, scaleY: 1, shadowScale: 1 });
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: firstName
        ? `Hey ${firstName}! I'm SUJI, your GSign AI guide. Ask me anything or let me take you where you need!`
        : "Hey there! I'm SUJI, your GSign AI guide. Ask me anything or let me show you around!",
    },
  ]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef(pos);
  const physRef = useRef({
    t: 0,
    ph: 0,
    wk: 0,
    air: 0,
    yo: 0,
    yv: 0,
    squashY: 1,
    targetSquashY: 1,
    prevX: -110,
    walkStartMs: 0,
    walkFromX: -110,
    walkToX: 64,
    walkDurMs: 2600,
    walkActive: false,
  });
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
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  const checkIn = getCheckInForView(activeView, firstName);
  const isWalking = (phase === 'walking-in' || phase === 'walking-out') && !isPaused && !isOpen && !isHovered;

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
      // Ignore speech synthesis errors
    }
  };

  const spawnConfetti = () => {
    const host = containerRef.current;
    if (!host) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const colors = ['#9E3F55', '#C86B82', '#E8A8B8', '#F6D5DC', '#ffffff'];
    for (let i = 0; i < 18; i++) {
      const bit = document.createElement('i');
      bit.style.position = 'absolute';
      bit.style.left = '50%';
      bit.style.top = '28px';
      bit.style.width = '8px';
      bit.style.height = '12px';
      bit.style.borderRadius = '3px';
      bit.style.pointerEvents = 'none';
      bit.style.background = colors[i % colors.length];
      host.appendChild(bit);
      const a = Math.random() * Math.PI * 2;
      const r = 65 + Math.random() * 95;
      bit.animate(
        [
          { transform: 'translate(0, 0) rotate(0deg)', opacity: 1 },
          {
            transform: `translate(${Math.cos(a) * r}px, ${Math.sin(a) * r - 45}px) rotate(${Math.random() * 540}deg)`,
            opacity: 1,
            offset: 0.6,
          },
          {
            transform: `translate(${Math.cos(a) * r * 1.1}px, ${Math.sin(a) * r + 70}px) rotate(680deg)`,
            opacity: 0,
          },
        ],
        { duration: 1050, easing: 'ease-out' },
      ).onfinish = () => bit.remove();
    }
  };

  // Parabolic jump with crouch anticipation & landing squash from reference physics
  const triggerJump = (withConfetti = true) => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const p = physRef.current;
    p.targetSquashY = 0.91; // crouch anticipation
    window.setTimeout(() => {
      p.targetSquashY = 1.06;
      const start = performance.now();
      let burst = false;
      const jumpTick = (now: number) => {
        const prog = Math.min(1, (now - start) / 760);
        p.air = 95 * 4 * prog * (1 - prog);
        if (prog > 0.48 && !burst && withConfetti) {
          burst = true;
          spawnConfetti();
        }
        if (prog < 1) {
          requestAnimationFrame(jumpTick);
        } else {
          p.air = 0;
          p.targetSquashY = 0.92; // landing squash
          p.yv = 220; // spring settle
          window.setTimeout(() => {
            p.targetSquashY = 1;
          }, 180);
        }
      };
      requestAnimationFrame(jumpTick);
    }, 180);
  };

  // Trigger smoothstep walk-in on page change
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const targetX = Math.min(72, Math.max(28, (window.innerWidth || 1024) * 0.06));
    if (prefersReduced) {
      posRef.current = { x: targetX, bottom: 96 };
      setPos(posRef.current);
      setPhase('asking');
      setPose('present');
      return;
    }
    setStatusReply(null);
    posRef.current = { x: -110, bottom: 96 };
    setPos(posRef.current);
    setDirection(1);
    setPose('confident');
    physRef.current.walkFromX = -110;
    physRef.current.walkToX = targetX;
    physRef.current.walkDurMs = 2600;
    physRef.current.walkStartMs = performance.now();
    physRef.current.walkActive = true;
    setPhase('walking-in');
  }, [activeView]);

  // Unified physics loop (smoothstep walk, stride bob, breathing, spring-damper, squash/stretch)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = physRef.current;
      p.t += dt;

      // Smoothly damp walk blend wk (0..1)
      const wantWalk = isWalking && p.walkActive ? 1 : 0;
      p.wk += (wantWalk - p.wk) * (1 - Math.exp(-dt * 6));

      if (isWalking && p.walkActive && !draggingRef.current.active) {
        const prog = Math.min(1, (now - p.walkStartMs) / p.walkDurMs);
        const nextX = p.walkFromX + (p.walkToX - p.walkFromX) * ease(prog);
        posRef.current = { ...posRef.current, x: nextX };
        setPos({ ...posRef.current });

        if (prog >= 1) {
          p.walkActive = false;
          if (phase === 'walking-in') {
            setPose('present');
            setPhase('asking');
            p.yv = 210; // lively settle bounce on arrival
          } else if (phase === 'walking-out') {
            setPhase('resting');
          }
        }
      }

      // Gait phase & double-frequency foot-plant bob (1.15 cycles/sec)
      if (p.wk > 0.01) {
        p.ph += dt * Math.PI * 2 * 1.15;
      }

      // Spring-damper vertical bounce (yv, yo)
      p.yv += (-160 * p.yo - 13 * p.yv) * dt;
      p.yo += p.yv * dt;

      // Squash & stretch damping
      p.squashY += (p.targetSquashY - p.squashY) * (1 - Math.exp(-dt * 14));

      // Horizontal velocity tilt
      const vx = (posRef.current.x - p.prevX) / Math.max(dt, 0.001);
      p.prevX = posRef.current.x;

      // Breathing scale + stride bob + air arc
      const breath = 1 + Math.sin(p.t * 2.2) * 0.012;
      const strideBob = p.wk * (1 - Math.abs(Math.cos(p.ph))) * 7;
      const strideLean = p.wk * (3.2 + 1.8 * Math.cos(2 * p.ph));
      const velLean = Math.max(-4, Math.min(4, vx * 0.018));

      const dy = -(p.air + Math.max(0, p.yo) + strideBob);
      const rot = direction * (strideLean + velLean);
      const scaleY = p.squashY * breath;
      const scaleX = 1 / Math.sqrt(Math.max(0.85, p.squashY));
      const shadowScale = 1 - Math.min(1, p.air / 180) * 0.45;

      setMotionStyle({ dy, rot, scaleX, scaleY, shadowScale });
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [isWalking, phase, direction]);

  // Cycle 4-frame walk sprite synced with gait
  useEffect(() => {
    if (!isWalking) return;
    const frameTimer = window.setInterval(() => {
      setWalkFrame((prev) => (prev + 1) % WALK_FRAMES.length);
    }, 155);
    return () => window.clearInterval(frameTimer);
  }, [isWalking]);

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
    triggerJump(true);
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
    }, 1150);
  };

  const handleQuickTalk = () => {
    setStatusReply(null);
    physRef.current.yv = 220;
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
      physRef.current.yv = 260;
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
      triggerJump(true);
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
      triggerJump(true);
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
    if (wasMoved) {
      physRef.current.yv = 180; // soft bounce on drop
      return;
    }
    setPhase('asking');
    setPose((prev) => (prev === 'present' ? 'laptop' : 'present'));
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        physRef.current.yv = 200;
        speakText(firstName ? `Hey ${firstName}, how can I help?` : 'Hey there! How can I help?');
      }
      return next;
    });
  };

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const anchorRight = pos.x > vw * 0.52;
  const openBelow = pos.bottom > vh * 0.55;

  return (
    <div
      ref={containerRef}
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

      {/* Video-style "Comes and Asks" Prompt Bubble */}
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

      {/* Living SUJI Character with Reference Physics (stride, ease, spring, squash/stretch, breathing) */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="Talk to SUJI, GSign AI interactive guide"
        title="Click to talk to SUJI or drag her anywhere!"
        className="group relative flex flex-col items-center focus:outline-none touch-none cursor-grab active:cursor-grabbing"
      >
        <div
          style={{
            transform: `translateY(${motionStyle.dy.toFixed(1)}px) rotate(${motionStyle.rot.toFixed(2)}deg) scale(${(motionStyle.scaleX * direction).toFixed(3)}, ${motionStyle.scaleY.toFixed(3)})`,
            transformOrigin: 'bottom center',
          }}
        >
          <img
            src={isWalking ? WALK_FRAMES[walkFrame] : POSE_SRC[pose]}
            alt="SUJI - GSign AI Companion"
            draggable={false}
            className="h-48 sm:h-56 w-auto object-contain drop-shadow-[0_12px_22px_rgba(43,27,30,0.38)]"
          />
        </div>
        <div
          className="h-2.5 w-20 rounded-full bg-[#2B1B1E]/25 dark:bg-black/45 blur-[3px] -mt-1"
          style={{ transform: `scaleX(${motionStyle.shadowScale.toFixed(2)})` }}
        />
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#9E3F55] px-3 py-1 text-[11px] font-bold text-white shadow-sm group-hover:bg-[#7A1E33]">
          <MessageCircle size={11} />
          <span>Talk to SUJI</span>
        </span>
      </button>
    </div>
  );
};
