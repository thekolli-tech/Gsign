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
import sittingImg from '../../assets/character/sitting.png';
import celebrateImg from '../../assets/character/celebrate.png';
import presentImg from '../../assets/character/present.png';
import laptopImg from '../../assets/character/laptop.png';
import thinkingImg from '../../assets/character/thinking.png';
import cheeringImg from '../../assets/character/cheering.png';
import meditateImg from '../../assets/character/meditate.png';
import surprisedImg from '../../assets/character/surprised.png';
import winkImg from '../../assets/character/wink.png';
import waveImg from '../../assets/character/wave.png';
import glassesImg from '../../assets/character/glasses.png';
import namasteImg from '../../assets/character/namaste.png';
import pointUpImg from '../../assets/character/point_up.png';
import heartImg from '../../assets/character/heart.png';
import overwhelmedImg from '../../assets/character/overwhelmed.png';
import stopImg from '../../assets/character/stop.png';
import standingCrossedImg from '../../assets/character/standing_crossed.png';
import pointRightImg from '../../assets/character/point_right.png';
import focusedImg from '../../assets/character/focused.png';
import penNoteImg from '../../assets/character/pen_note.png';
import phoneCallImg from '../../assets/character/phone_call.png';
import walk1Img from '../../assets/character/walk1.png';
import walk2Img from '../../assets/character/walk2.png';
import walk3Img from '../../assets/character/walk3.png';
import walk4Img from '../../assets/character/walk4.png';

const WALK_FRAMES = [walk1Img, walk2Img, walk3Img, walk4Img];

type CharacterPose =
  | 'confident'
  | 'sitting'
  | 'celebrate'
  | 'present'
  | 'laptop'
  | 'thinking'
  | 'cheering'
  | 'meditate'
  | 'surprised'
  | 'wink'
  | 'wave'
  | 'glasses'
  | 'namaste'
  | 'point_up'
  | 'heart'
  | 'overwhelmed'
  | 'stop'
  | 'standing_crossed'
  | 'point_right'
  | 'focused'
  | 'pen_note'
  | 'phone_call';

const POSE_SRC: Record<CharacterPose, string> = {
  confident: confidentImg,
  sitting: sittingImg,
  celebrate: celebrateImg,
  present: presentImg,
  laptop: laptopImg,
  thinking: thinkingImg,
  cheering: cheeringImg,
  meditate: meditateImg,
  surprised: surprisedImg,
  wink: winkImg,
  wave: waveImg,
  glasses: glassesImg,
  namaste: namasteImg,
  point_up: pointUpImg,
  heart: heartImg,
  overwhelmed: overwhelmedImg,
  stop: stopImg,
  standing_crossed: standingCrossedImg,
  point_right: pointRightImg,
  focused: focusedImg,
  pen_note: penNoteImg,
  phone_call: phoneCallImg,
};

// Full-body poses only for the standing/ground character so legs never disappear
const FLOOR_POSE_SRC: Record<CharacterPose, string> = {
  confident: confidentImg,
  sitting: sittingImg,
  celebrate: celebrateImg,
  present: standingCrossedImg,
  laptop: confidentImg,
  thinking: standingCrossedImg,
  cheering: celebrateImg,
  meditate: meditateImg,
  surprised: confidentImg,
  wink: standingCrossedImg,
  wave: confidentImg,
  glasses: standingCrossedImg,
  namaste: standingCrossedImg,
  point_up: standingCrossedImg,
  heart: standingCrossedImg,
  overwhelmed: confidentImg,
  stop: confidentImg,
  standing_crossed: standingCrossedImg,
  point_right: standingCrossedImg,
  focused: confidentImg,
  pen_note: penNoteImg,
  phone_call: standingCrossedImg,
};

interface QuickOption {
  label: string;
  value: string;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface BubbleStep {
  question: string;
  options: { label: string; value: string; primary?: boolean }[];
}

interface VisitorMemory {
  name?: string;
  goal?: 'create' | 'sign' | 'team' | 'explore';
  docType?: string;
  teamSize?: string;
  stage: 'greeting' | 'goal_detail' | 'signers_or_size' | 'ready' | 'free';
}

const getInitialBubbleStep = (activeView: ActiveView, firstName?: string): BubbleStep => {
  const hi = firstName ? `Hey ${firstName}!` : 'Hey there!';
  switch (activeView) {
    case 'pricing':
      return {
        question: `${hi} I'm SUJI. Looking for a personal plan or something for your team?`,
        options: [
          { label: 'Just for me', value: 'Just for me (1-5 people)', primary: true },
          { label: 'For my team', value: 'For my growing team' },
          { label: 'Talk to SUJI', value: '__open_chat__' },
        ],
      };
    case 'agreements':
    case 'agreement_detail':
      return {
        question: `${hi} Want to draft a new agreement with AI or check signing status?`,
        options: [
          { label: 'Draft with AI', value: 'I want to create an agreement', primary: true },
          { label: 'Track signatures', value: 'How do signatures work?' },
          { label: 'Talk to SUJI', value: '__open_chat__' },
        ],
      };
    default:
      return {
        question: `${hi} I'm SUJI 👋 What brings you to GSign today?`,
        options: [
          { label: 'Create agreement', value: 'I want to create an agreement', primary: true },
          { label: 'Sign a document', value: 'I need to sign a document' },
          { label: 'Talk to SUJI', value: '__open_chat__' },
        ],
      };
  }
};

const sineEase = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * p);

export const WalkingRobotGuide: React.FC = () => {
  const { activeView, setActiveView, setPreselectedPlan, currentUser, toggleTheme, theme } = useApp();

  const firstName = currentUser?.fullName?.trim().split(/\s+/)[0];

  const [phase, setPhase] = useState<'walking-in' | 'asking' | 'walking-out' | 'resting'>('walking-in');
  const [pos, setPos] = useState<{ x: number; bottom: number }>({ x: -110, bottom: 96 });
  const [direction, setDirection] = useState<1 | -1>(1);
  const [pose, setPose] = useState<CharacterPose>('confident');
  const [isHovered, setIsHovered] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [input, setInput] = useState('');

  const [memory, setMemory] = useState<VisitorMemory>({
    name: firstName,
    stage: 'greeting',
  });

  const [bubbleStep, setBubbleStep] = useState<BubbleStep>(() =>
    getInitialBubbleStep(activeView, firstName),
  );

  const [quickOptions, setQuickOptions] = useState<QuickOption[]>([
    { label: 'Create an agreement', value: 'I want to create an agreement' },
    { label: 'Sign a document', value: 'I need to sign a document' },
    { label: 'For my HR / team', value: 'Looking for my HR and business team' },
    { label: 'Just exploring', value: 'Just exploring GSign!' },
  ]);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'bot',
      text: firstName
        ? `Hey ${firstName}! I'm SUJI. What are you looking to get done today — creating an agreement, signing something, or setting up your team?`
        : "Hey there! I'm SUJI, your GSign companion. What brings you here today — creating an agreement, signing a document, or exploring for your team?",
    },
  ]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const charWrapperRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const walkLayerRefs = useRef<(HTMLImageElement | null)[]>([]);
  const posRef = useRef(pos);
  const directionRef = useRef<1 | -1>(1);
  const isWalkingRef = useRef(false);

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
    walkDurMs: 2800,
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

  const isWalking = (phase === 'walking-in' || phase === 'walking-out') && !isPaused && !isOpen && !isHovered;
  isWalkingRef.current = isWalking;
  directionRef.current = direction;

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
      const clean = text.replace(/[\u{1F300}-\u{1FAFF}]/gu, '');
      const utter = new SpeechSynthesisUtterance(clean);
      const femaleVoice = pickFemaleVoice();
      if (femaleVoice) utter.voice = femaleVoice;
      utter.lang = femaleVoice?.lang || 'en-US';
      utter.rate = 1.02;
      utter.pitch = 1.18;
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

  const triggerJump = (withConfetti = true) => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;
    const p = physRef.current;
    p.targetSquashY = 0.91;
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
          p.targetSquashY = 0.92;
          p.yv = 220;
          window.setTimeout(() => {
            p.targetSquashY = 1;
          }, 180);
        }
      };
      requestAnimationFrame(jumpTick);
    }, 180);
  };

  // Trigger smooth walk-in on page change
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const targetX = Math.min(72, Math.max(28, (window.innerWidth || 1024) * 0.06));
    setBubbleStep(getInitialBubbleStep(activeView, memory.name || firstName));

    if (prefersReduced) {
      posRef.current = { x: targetX, bottom: 96 };
      setPos(posRef.current);
      setPhase('asking');
      setPose('present');
      return;
    }

    posRef.current = { x: -110, bottom: 96 };
    setPos(posRef.current);
    setDirection(1);
    setPose('confident');
    physRef.current.prevX = -110;
    physRef.current.walkFromX = -110;
    physRef.current.walkToX = targetX;
    physRef.current.walkDurMs = 2800;
    physRef.current.walkStartMs = performance.now();
    physRef.current.walkActive = true;
    setPhase('walking-in');
  }, [activeView]);

  // 60fps direct-DOM physics + continuous gait-synced frame crossfade (zero React re-renders per frame)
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

      const walkingNow = isWalkingRef.current;
      const wantWalk = walkingNow && p.walkActive ? 1 : 0;
      p.wk += (wantWalk - p.wk) * (1 - Math.exp(-dt * 7));

      if (walkingNow && p.walkActive && !draggingRef.current.active) {
        const prog = Math.min(1, (now - p.walkStartMs) / p.walkDurMs);
        const nextX = p.walkFromX + (p.walkToX - p.walkFromX) * sineEase(prog);
        posRef.current.x = nextX;
        if (containerRef.current) {
          containerRef.current.style.left = `${nextX.toFixed(1)}px`;
        }

        if (prog >= 1) {
          p.walkActive = false;
          setPos({ ...posRef.current });
          setPose('present');
          setPhase((cur) => (cur === 'walking-out' ? 'resting' : 'asking'));
          p.yv = 190; // soft settle on arrival
        }
      }

      // Horizontal velocity (px/s) for natural foot-speed matching
      const vx = (posRef.current.x - p.prevX) / Math.max(dt, 0.001);
      p.prevX = posRef.current.x;

      // Advance gait phase proportionally to actual horizontal speed so feet don't slide
      if (p.wk > 0.02) {
        const speedFactor = Math.max(0.55, Math.min(1.6, Math.abs(vx) / 70));
        p.ph = (p.ph + dt * Math.PI * 2 * 1.05 * speedFactor) % (Math.PI * 2);
      }

      // Continuous 4-frame crossfade driven by gait phase p.ph
      if (walkingNow) {
        const weights = WALK_FRAMES.map((_, idx) => {
          const center = (idx * Math.PI) / 2;
          const diff = Math.atan2(Math.sin(p.ph - center), Math.cos(p.ph - center));
          const w = Math.max(0, Math.cos(diff));
          return w * w;
        });
        const sum = weights.reduce((a, b) => a + b, 0) || 1;
        for (let i = 0; i < WALK_FRAMES.length; i++) {
          const el = walkLayerRefs.current[i];
          if (el) {
            el.style.opacity = (weights[i] / sum).toFixed(3);
          }
        }
      }

      // Spring-damper vertical bounce
      p.yv += (-160 * p.yo - 13 * p.yv) * dt;
      p.yo += p.yv * dt;

      // Squash & stretch damping
      p.squashY += (p.targetSquashY - p.squashY) * (1 - Math.exp(-dt * 14));

      // Realistic human biomechanics: breathing + foot-plant stride bob + hip sway + velocity lean
      const breath = 1 + Math.sin(p.t * 2.2) * 0.011;
      const strideBob = p.wk * Math.abs(Math.sin(p.ph)) * 5.5;
      const hipSway = p.wk * Math.sin(p.ph) * 1.4;
      const velLean = Math.max(-4.5, Math.min(4.5, vx * 0.026));

      const dy = -(p.air + Math.max(0, p.yo) + strideBob);
      const rot = directionRef.current * (velLean + hipSway);
      const scaleY = p.squashY * breath;
      const scaleX = 1 / Math.sqrt(Math.max(0.85, p.squashY));
      const shadowScale = 1 - Math.min(1, p.air / 180) * 0.45;

      if (charWrapperRef.current) {
        charWrapperRef.current.style.transform = `translateY(${dy.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${(
          scaleX * directionRef.current
        ).toFixed(3)}, ${scaleY.toFixed(3)})`;
      }
      if (shadowRef.current) {
        shadowRef.current.style.transform = `scaleX(${shadowScale.toFixed(2)})`;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen, isTyping]);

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

  // Person-to-person conversational engine that always asks the next natural question
  const buildConversationalTurn = (
    userText: string,
    mem: VisitorMemory,
  ): {
    reply: Omit<ChatMessage, 'id' | 'sender'>;
    nextPose: CharacterPose;
    nextMemory: VisitorMemory;
    nextOptions: QuickOption[];
    nextBubble: BubbleStep;
    jump?: boolean;
  } => {
    const q = userText.toLowerCase().trim();
    const updated: VisitorMemory = { ...mem };

    // Extract visitor's name if they introduce themselves
    const nameMatch = userText.match(/(?:my name is|i am|i'm|call me)\s+([A-Za-z]{2,20})/i);
    if (nameMatch && !/^(creating|looking|trying|here|just|signing|good|fine|ok|okay)$/i.test(nameMatch[1])) {
      updated.name = nameMatch[1].charAt(0).toUpperCase() + nameMatch[1].slice(1);
    }
    const callName = updated.name ? `, ${updated.name}` : '';

    // 1. Greetings / Casual human check-in
    if (/^(hi|hello|hey|yo|namaste|good morning|good evening|hii+)\b/.test(q)) {
      return {
        nextPose: q.includes('namaste') ? 'namaste' : 'wave',
        nextMemory: { ...updated, stage: 'greeting' },
        reply: {
          text: `Hey${callName}! So nice to meet you! Tell me — what's on your plate today? Are you creating an agreement, signing one, or checking GSign for your team?`,
        },
        nextOptions: [
          { label: 'Create an agreement', value: 'I want to create an agreement' },
          { label: 'Sign a document', value: 'I need to sign a document' },
          { label: 'For my team', value: 'Looking for my team' },
          { label: 'How are you, SUJI?', value: 'How are you doing today?' },
        ],
        nextBubble: {
          question: `Hey${callName}! What brings you to GSign today?`,
          options: [
            { label: 'Create agreement', value: 'I want to create an agreement', primary: true },
            { label: 'Sign a document', value: 'I need to sign a document' },
            { label: 'Talk to SUJI', value: '__open_chat__' },
          ],
        },
      };
    }

    if (q.includes('how are you') || q.includes('who are you') || q.includes('your name')) {
      return {
        nextPose: 'confident',
        nextMemory: updated,
        reply: {
          text: `I'm doing great${callName}, thanks for asking! I'm SUJI, your personal GSign guide. What kind of work or business are you in?`,
        },
        nextOptions: [
          { label: 'Startup / Founder', value: "I'm a startup founder" },
          { label: 'HR / Operations', value: 'I work in HR and operations' },
          { label: 'Freelancer / Solo', value: "I'm a freelancer" },
          { label: 'Show me GSign', value: 'What can GSign do for me?' },
        ],
        nextBubble: bubbleStep,
      };
    }

    // 2. Role / background responses
    if (q.includes('founder') || q.includes('startup') || q.includes('freelance') || q.includes('hr') || q.includes('business')) {
      updated.goal = 'team';
      return {
        nextPose: 'surprised',
        nextMemory: { ...updated, stage: 'goal_detail' },
        reply: {
          text: `Oh awesome${callName}! We work with a lot of teams like yours. What's the #1 thing you'd love to speed up — offer letters & onboarding, NDAs & client contracts, or keeping all signed docs in one vault?`,
        },
        nextOptions: [
          { label: 'Offer letters & HR', value: 'Employment Offer Letter' },
          { label: 'NDAs & Client contracts', value: 'NDA or Service Contract' },
          { label: 'All-in-one HR Vault', value: 'Tell me about the HR Vault' },
        ],
        nextBubble: {
          question: `Nice${callName}! Which documents do you handle most?`,
          options: [
            { label: 'Offer Letters', value: 'Employment Offer Letter', primary: true },
            { label: 'NDAs / Contracts', value: 'NDA or Service Contract' },
            { label: 'Talk to SUJI', value: '__open_chat__' },
          ],
        },
      };
    }

    // 3. Theme switch
    if (q.includes('theme') || q.includes('dark') || q.includes('light')) {
      return {
        nextPose: 'celebrate',
        jump: true,
        nextMemory: updated,
        reply: {
          text: `You're in ${theme} mode right now${callName}. Want me to flip it to ${theme === 'dark' ? 'light' : 'dark'} mode, or is there something else you're looking for?`,
          actionLabel: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
          onAction: () => toggleTheme(),
        },
        nextOptions: [
          { label: 'Create an agreement', value: 'I want to create an agreement' },
          { label: 'See pricing', value: 'What are your plans?' },
        ],
        nextBubble: bubbleStep,
      };
    }

    // 4. "Create an agreement" branch
    if (q.includes('create') || q.includes('draft') || q.includes('make') || q.includes('new agreement')) {
      updated.goal = 'create';
      updated.stage = 'goal_detail';
      return {
        nextPose: 'laptop',
        nextMemory: updated,
        reply: {
          text: `Love it${callName}! Our AI drafts agreements in seconds. What type of agreement do you need right now?`,
        },
        nextOptions: [
          { label: 'Employment Offer', value: 'Employment Offer Letter' },
          { label: 'NDA', value: 'Non-Disclosure Agreement (NDA)' },
          { label: 'Service Contract', value: 'Service or Vendor Contract' },
          { label: 'Something custom', value: 'Custom agreement' },
        ],
        nextBubble: {
          question: `Sure${callName}! What kind of agreement are you creating?`,
          options: [
            { label: 'Employment Offer', value: 'Employment Offer Letter', primary: true },
            { label: 'NDA', value: 'Non-Disclosure Agreement (NDA)' },
            { label: 'Service Contract', value: 'Service or Vendor Contract' },
          ],
        },
      };
    }

    // 5. Specific document type answered!
    if (
      q.includes('offer') ||
      q.includes('employment') ||
      q.includes('nda') ||
      q.includes('non-disclosure') ||
      q.includes('service') ||
      q.includes('vendor') ||
      q.includes('custom') ||
      q.includes('lease')
    ) {
      const docLabel = q.includes('nda') || q.includes('non-disclosure')
        ? 'NDA'
        : q.includes('offer') || q.includes('employment')
          ? 'Employment Offer'
          : q.includes('service') || q.includes('vendor')
            ? 'Service Contract'
            : 'Custom Agreement';
      updated.docType = docLabel;
      updated.stage = 'signers_or_size';
      return {
        nextPose: 'pen_note',
        nextMemory: updated,
        reply: {
          text: `Got it — a ${docLabel}! One quick question${callName}: how many people will need to sign it? Just two of you, or a multi-signer flow?`,
        },
        nextOptions: [
          { label: 'Just 2 signers', value: 'Just 2 signers (me and one person)' },
          { label: 'Multiple signers', value: 'Multiple signers in sequence' },
          { label: 'Open AI Drafter now', value: 'Take me to the AI Drafter' },
        ],
        nextBubble: {
          question: `Nice, a ${docLabel}! How many people need to sign it?`,
          options: [
            { label: 'Just 2 people', value: 'Just 2 signers (me and one person)', primary: true },
            { label: 'Multiple signers', value: 'Multiple signers in sequence' },
            { label: 'Talk to SUJI', value: '__open_chat__' },
          ],
        },
      };
    }

    // 6. Signer count answered -> ready to launch!
    if (q.includes('2 signer') || q.includes('two') || q.includes('multiple') || q.includes('sequence') || q.includes('drafter')) {
      updated.stage = 'ready';
      return {
        nextPose: 'celebrate',
        jump: true,
        nextMemory: updated,
        reply: {
          text: `Perfect${callName}! GSign handles ${
            q.includes('multiple') || q.includes('sequence') ? 'multi-signer sequential workflows' : '2-party signing'
          } with OTP & drawn/biometric signatures and a tamper-proof audit trail. Want to jump right in and try it?`,
          actionLabel: currentUser ? 'Open AI Assistant' : 'Try AI Agreement Demo',
          onAction: () =>
            navigateOrScroll(
              currentUser ? 'ai_assistant' : 'landing',
              currentUser ? undefined : 'features',
            ),
        },
        nextOptions: [
          { label: 'How secure is signing?', value: 'How secure is GSign signing?' },
          { label: 'What does it cost?', value: 'What are your plans?' },
          { label: 'Start free account', value: 'I want to register my company' },
        ],
        nextBubble: {
          question: `Awesome${callName}! Want me to take you straight to the AI Agreement builder?`,
          options: [
            { label: 'Yes, take me there!', value: '__go_ai__', primary: true },
            { label: 'Check pricing first', value: 'What are your plans?' },
          ],
        },
      };
    }

    // 7. Team / Pricing branch
    if (q.includes('team') || q.includes('price') || q.includes('plan') || q.includes('cost') || q.includes('billing') || q.includes('just for me')) {
      if (q.includes('1-5') || q.includes('just for me') || q.includes('solo') || q.includes('personal')) {
        updated.teamSize = '1-5';
        return {
          nextPose: 'point_up',
          nextMemory: updated,
          reply: {
            text: `For a solo founder or small team${callName}, our Starter Plan (₹499/mo — or 17% off billed annually!) gives you AI drafting + e-signing without any bloat. Do you also need an HR Document Vault, or mainly agreements?`,
            actionLabel: 'View Plans & Pricing',
            onAction: () =>
              navigateOrScroll(
                activeView === 'landing' ? 'landing' : 'pricing',
                activeView === 'landing' ? 'pricing' : undefined,
              ),
          },
          nextOptions: [
            { label: 'Mainly agreements', value: 'Mainly agreements and NDAs' },
            { label: 'Need HR Vault too', value: 'Tell me about the HR Vault' },
            { label: 'Create account', value: 'I want to register my company' },
          ],
          nextBubble: {
            question: `Starter Plan (₹499/mo) fits best${callName}! Want to see the full breakdown?`,
            options: [
              { label: 'View Pricing', value: '__go_pricing__', primary: true },
              { label: 'Ask more in chat', value: '__open_chat__' },
            ],
          },
        };
      }

      if (q.includes('growing') || q.includes('10') || q.includes('50') || q.includes('100') || q.includes('large')) {
        updated.teamSize = q;
        return {
          nextPose: 'celebrate',
          jump: true,
          nextMemory: updated,
          reply: {
            text: `Gotcha${callName}! For growing teams, our Business Plan (₹1,499/mo) or Professional Plan (₹2,999/mo) is the sweet spot — you get team roles, HR onboarding, and bulk agreements. Want to preview the plans or start setting up your workspace?`,
            actionLabel: 'Compare Plans',
            onAction: () =>
              navigateOrScroll(
                activeView === 'landing' ? 'landing' : 'pricing',
                activeView === 'landing' ? 'pricing' : undefined,
              ),
          },
          nextOptions: [
            { label: 'Set up workspace', value: 'I want to register my company' },
            { label: 'How does HR Vault work?', value: 'Tell me about the HR Vault' },
          ],
          nextBubble: {
            question: `Business Plan (₹1,499/mo) is our most popular for teams${callName}! Ready to take a look?`,
            options: [
              { label: 'See Plans', value: '__go_pricing__', primary: true },
              { label: 'Talk to SUJI', value: '__open_chat__' },
            ],
          },
        };
      }

      updated.goal = 'team';
      return {
        nextPose: 'thinking',
        nextMemory: updated,
        reply: {
          text: `I'd love to help you pick the right fit${callName}! Roughly how many people are on your team right now?`,
        },
        nextOptions: [
          { label: 'Just me (1–5)', value: 'Just for me (1-5 people)' },
          { label: 'Growing (6–50)', value: 'For my growing team (6-50 people)' },
          { label: 'Larger (50+)', value: 'Large team 50+ people' },
        ],
        nextBubble: {
          question: `How big is your team${callName}? I'll match you to the best plan.`,
          options: [
            { label: '1–5 people', value: 'Just for me (1-5 people)', primary: true },
            { label: '6–50+ team', value: 'For my growing team (6-50 people)' },
          ],
        },
      };
    }

    // 8. Signing & security
    if (q.includes('sign') || q.includes('otp') || q.includes('biometric') || q.includes('secure') || q.includes('legal') || q.includes('audit')) {
      updated.goal = 'sign';
      return {
        nextPose: 'focused',
        nextMemory: updated,
        reply: {
          text: `Great question${callName}! Every document signed on GSign uses Drawn, OTP-Verified, or Biometric/WebAuthn verification with SHA-256 document hashing and a full timestamped audit trail. Are you looking to sign a link you received, or send documents for others to sign?`,
          actionLabel: activeView === 'landing' ? 'Compare Signing Methods' : 'Open Agreements',
          onAction: () =>
            navigateOrScroll(
              activeView === 'landing' ? 'landing' : 'agreements',
              activeView === 'landing' ? 'compare' : undefined,
            ),
        },
        nextOptions: [
          { label: 'Send docs to others', value: 'I want to create an agreement' },
          { label: 'What about HR Vault?', value: 'Tell me about the HR Vault' },
          { label: 'See Pricing', value: 'What are your plans?' },
        ],
        nextBubble: {
          question: `GSign supports OTP & Biometric signing${callName}! Want to see how it compares?`,
          options: [
            { label: 'Compare Signing', value: '__go_compare__', primary: true },
            { label: 'Talk to SUJI', value: '__open_chat__' },
          ],
        },
      };
    }

    // 9. HR Vault / Onboarding
    if (q.includes('vault') || q.includes('document') || q.includes('employee')) {
      return {
        nextPose: 'laptop',
        nextMemory: updated,
        reply: {
          text: `Our HR Document Vault keeps offer letters, IDs, and onboarding records organized in one encrypted place with expiry reminders and instant search${callName}. Want to create a workspace and test it out?`,
          actionLabel: currentUser ? 'Open Document Vault' : 'Create Free Workspace',
          onAction: () => navigateOrScroll(currentUser ? 'vault' : 'register_company'),
        },
        nextOptions: [
          { label: 'Create workspace', value: 'I want to register my company' },
          { label: 'Check pricing', value: 'What are your plans?' },
        ],
        nextBubble: bubbleStep,
      };
    }

    // 10. Register / Start
    if (q.includes('register') || q.includes('signup') || q.includes('start') || q.includes('account')) {
      return {
        nextPose: 'celebrate',
        jump: true,
        nextMemory: updated,
        reply: {
          text: `Yay${callName}! Setting up your company workspace takes under 2 minutes. Click below whenever you're ready, and I'll stay right here if you need anything!`,
          actionLabel: currentUser ? 'Go to Dashboard' : 'Create Company Account',
          onAction: () => navigateOrScroll(currentUser ? 'dashboard' : 'register_company'),
        },
        nextOptions: [
          { label: 'Check pricing first', value: 'What are your plans?' },
          { label: 'Back to features', value: 'What can GSign do for me?' },
        ],
        nextBubble: bubbleStep,
      };
    }

    // 10b. Contact / Call / Support
    if (q.includes('call') || q.includes('phone') || q.includes('contact') || q.includes('sales') || q.includes('support') || q.includes('help')) {
      return {
        nextPose: 'phone_call',
        nextMemory: updated,
        reply: {
          text: `Sure thing${callName}! You can reach our team directly or request a callback via Contact Sales. Want me to open it for you, or do you have a quick question I can answer right here?`,
          actionLabel: 'Contact Sales & Support',
          onAction: () => navigateOrScroll('contact_sales'),
        },
        nextOptions: [
          { label: 'See pricing', value: 'What are your plans?' },
          { label: 'Try AI drafting', value: 'I want to create an agreement' },
        ],
        nextBubble: bubbleStep,
      };
    }

    // 11. Exploring / Thanks / Catch-all (never dead-ends!)
    if (q.includes('thank') || q.includes('cool') || q.includes('nice') || q.includes('awesome') || q.includes('love')) {
      return {
        nextPose: 'heart',
        nextMemory: updated,
        reply: {
          text: `Anytime${callName}! 😊 Is there anything else you'd like to ask me about GSign — like AI drafting, pricing, or security?`,
        },
        nextOptions: [
          { label: 'AI Drafting', value: 'I want to create an agreement' },
          { label: 'Pricing', value: 'What are your plans?' },
          { label: 'Security & Signing', value: 'How secure is GSign signing?' },
        ],
        nextBubble: bubbleStep,
      };
    }

    return {
      nextPose: 'sitting',
      nextMemory: updated,
      reply: {
        text: `Got it${callName}! To point you in the exact right direction — are you mainly interested in creating agreements with AI, collecting e-signatures, or managing HR & team documents?`,
      },
      nextOptions: [
        { label: 'Creating agreements', value: 'I want to create an agreement' },
        { label: 'Collecting signatures', value: 'How secure is GSign signing?' },
        { label: 'HR & Team Docs', value: 'Tell me about the HR Vault' },
        { label: 'Pricing Plans', value: 'What are your plans?' },
      ],
      nextBubble: bubbleStep,
    };
  };

  const pushReply = (userText: string, openIfClosed = false) => {
    if (openIfClosed) setIsOpen(true);

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: userText },
    ]);
    setPose('thinking');
    setIsTyping(true);

    const turn = buildConversationalTurn(userText, memory);

    window.setTimeout(() => {
      setIsTyping(false);
      setMemory(turn.nextMemory);
      setPose(turn.nextPose);
      setQuickOptions(turn.nextOptions);
      setBubbleStep(turn.nextBubble);
      if (turn.jump) triggerJump(true);
      else physRef.current.yv = 170;

      setMessages((prev) => [
        ...prev,
        { id: `b-${Date.now() + 1}`, sender: 'bot', ...turn.reply },
      ]);
      speakText(turn.reply.text);
    }, 340);
  };

  const handleBubbleOption = (value: string) => {
    if (value === '__open_chat__') {
      physRef.current.yv = 200;
      setPose('laptop');
      setIsOpen(true);
      speakText(
        memory.name
          ? `Hey ${memory.name}! What's on your mind?`
          : "Hey! I'm SUJI, let's chat! What brings you to GSign today?",
      );
      return;
    }
    if (value === '__go_ai__') {
      setPose('celebrate');
      triggerJump(true);
      window.setTimeout(() => {
        navigateOrScroll(currentUser ? 'ai_assistant' : 'landing', currentUser ? undefined : 'features');
      }, 750);
      return;
    }
    if (value === '__go_pricing__') {
      setPose('celebrate');
      triggerJump(false);
      navigateOrScroll(activeView === 'landing' ? 'landing' : 'pricing', activeView === 'landing' ? 'pricing' : undefined);
      return;
    }
    if (value === '__go_compare__') {
      setPose('present');
      navigateOrScroll(activeView === 'landing' ? 'landing' : 'agreements', activeView === 'landing' ? 'compare' : undefined);
      return;
    }

    // Advance the conversation directly from the bubble AND keep chat synced!
    const turn = buildConversationalTurn(value, memory);
    setMemory(turn.nextMemory);
    setPose(turn.nextPose);
    setQuickOptions(turn.nextOptions);
    setBubbleStep(turn.nextBubble);
    if (turn.jump) triggerJump(true);
    else physRef.current.yv = 190;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: value },
      { id: `b-${Date.now() + 1}`, sender: 'bot', ...turn.reply },
    ]);
    speakText(turn.nextBubble.question);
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
    if (containerRef.current) {
      containerRef.current.style.left = `${nextX.toFixed(1)}px`;
      containerRef.current.style.bottom = `${nextBottom.toFixed(1)}px`;
    }
  };

  const handlePointerUp = () => {
    const wasMoved = draggingRef.current.moved;
    draggingRef.current.active = false;
    if (wasMoved) {
      setPos({ ...posRef.current });
      physRef.current.yv = 180;
      return;
    }
    setPhase('asking');
    setPose((prev) => (prev === 'present' ? 'laptop' : 'present'));
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        physRef.current.yv = 200;
        speakText(memory.name ? `Hey ${memory.name}, what's on your mind?` : 'Hey there! What brings you to GSign?');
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
      {/* Interactive Person-to-Person Chat Popover */}
      {isOpen && (
        <div
          className={`absolute w-[315px] sm:w-[350px] rounded-2xl glass-panel-elevated overflow-hidden shadow-2xl ${
            anchorRight ? 'right-0' : 'left-0'
          } ${openBelow ? 'top-56 sm:top-64' : 'bottom-56 sm:bottom-64'}`}
        >
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-3.5 py-2 text-white">
            <div className="flex items-center gap-2">
              <img
                src={POSE_SRC[pose]}
                alt="SUJI expression"
                className="h-8 w-8 rounded-full object-cover object-top border border-white/40 bg-[#2B1B1E]/25"
              />
              <div className="flex items-center gap-1.5">
                <Sparkles size={13} />
                <span className="text-xs font-bold tracking-tight">SUJI · GSign AI Guide</span>
              </div>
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
            {isTyping && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm bg-[#F6D5DC]/80 dark:bg-[#3B2429] px-3 py-2 text-[#7A1E33] dark:text-[#E8A8B8] inline-flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce [animation-delay:120ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current animate-bounce [animation-delay:240ms]" />
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div className="flex flex-wrap gap-1.5 border-t border-[#E8A8B8]/40 dark:border-[#C86B82]/25 px-3 py-2">
            {quickOptions.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => pushReply(chip.value)}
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
              placeholder="Answer SUJI or ask anything..."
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

      {/* Multi-turn Person-to-Person Prompt Bubble */}
      {!isOpen && phase === 'asking' && (
        <div
          className={`absolute w-72 rounded-2xl glass-panel-elevated p-3 text-xs text-[#2B1B1E] dark:text-[#F6D5DC] shadow-xl ${
            anchorRight ? 'right-0' : 'left-28 sm:left-32'
          } bottom-[172px] sm:bottom-[196px]`}
        >
          <div className="flex items-start gap-2.5">
            <img
              src={POSE_SRC[pose]}
              alt="SUJI expression"
              className="h-9 w-9 shrink-0 rounded-full object-cover object-top border border-[#E8A8B8] dark:border-[#C86B82]/40 bg-[#F6D5DC]/40 dark:bg-[#3B2429]"
            />
            <p className="font-semibold leading-snug">{bubbleStep.question}</p>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {bubbleStep.options.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => handleBubbleOption(opt.value)}
                className={
                  opt.primary
                    ? 'rounded-lg bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-2.5 py-1 text-[11px] font-bold text-white shadow-xs hover:from-[#B04D65] hover:to-[#7A1E33] cursor-pointer'
                    : 'rounded-lg border border-[#E8A8B8] dark:border-[#C86B82]/40 bg-white/80 dark:bg-[#3B2429] px-2.5 py-1 text-[11px] font-medium text-[#2B1B1E] dark:text-[#F6D5DC] hover:bg-[#F6D5DC]/60 dark:hover:bg-[#4A2C33] cursor-pointer'
                }
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Living SUJI Character with 60fps Continuous Crossfade Walk & Reference Physics */}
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
          ref={charWrapperRef}
          style={{ transformOrigin: 'bottom center', willChange: 'transform' }}
        >
          {isWalking ? (
            <div className="relative h-48 sm:h-56 w-28 sm:w-32">
              {WALK_FRAMES.map((src, idx) => (
                <img
                  key={idx}
                  ref={(el) => {
                    walkLayerRefs.current[idx] = el;
                  }}
                  src={src}
                  alt="SUJI walking"
                  draggable={false}
                  style={{ opacity: idx === 0 ? 1 : 0 }}
                  className="absolute inset-0 h-full w-full object-contain object-bottom drop-shadow-[0_12px_22px_rgba(43,27,30,0.38)]"
                />
              ))}
            </div>
          ) : (
            <img
              src={FLOOR_POSE_SRC[pose]}
              alt="SUJI - GSign AI Companion"
              draggable={false}
              className="h-48 sm:h-56 w-auto object-contain drop-shadow-[0_12px_22px_rgba(43,27,30,0.38)]"
            />
          )}
        </div>
        <div
          ref={shadowRef}
          className="h-2.5 w-20 rounded-full bg-[#2B1B1E]/25 dark:bg-black/45 blur-[3px] -mt-1"
        />
        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#9E3F55] px-3 py-1 text-[11px] font-bold text-white shadow-sm group-hover:bg-[#7A1E33]">
          <MessageCircle size={11} />
          <span>Talk to SUJI</span>
        </span>
      </button>
    </div>
  );
};
