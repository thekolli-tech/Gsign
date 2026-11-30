import React, { useState } from 'react';
import {
  GraduationCap,
  Play,
  Search,
  CheckCircle2,
  Clock,
  BookOpen,
  Globe,
  FileText,
  Sparkles,
  Shield,
  Users,
} from 'lucide-react';
import { SupportedLanguage, SUPPORTED_LANGUAGES } from '../../utils/i18n';

interface Tutorial {
  id: string;
  title: string;
  category: string;
  duration: string;
  description: Record<SupportedLanguage, string>;
  steps: string[];
}

export const AcademyView: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<SupportedLanguage>('en');
  const [activeTutorialId, setActiveTutorialId] = useState<string>('ai-assistant');
  const [completedTutorials, setCompletedTutorials] = useState<string[]>(['account-setup']);

  const tutorials: Tutorial[] = [
    {
      id: 'account-setup',
      title: '1. Account Setup & Company Workspace',
      category: 'Getting Started',
      duration: '3 mins',
      description: {
        en: 'Learn how to set up your dedicated multi-tenant workspace, configure company branding, and verify email credentials.',
        kn: 'ನಿಮ್ಮ ಮೀಸಲಾದ ಕಾರ್ಯಕ್ಷೇತ್ರವನ್ನು ಹೇಗೆ ಹೊಂದಿಸುವುದು, ಕಂಪನಿ ಬ್ರ್ಯಾಂಡಿಂಗ್ ಅನ್ನು ಹೇಗೆ ಕಾನ್ಫಿಗರ್ ಮಾಡುವುದು ಎಂಬುದನ್ನು ತಿಳಿಯಿರಿ.',
        hi: 'अपना समर्पित वर्कस्पेस सेट करना, कंपनी ब्रांडिंग कॉन्फ़िगर करना और ईमेल सत्यापित करना सीखें।',
        ta: 'உங்கள் பணியிடத்தை எவ்வாறு அமைப்பது மற்றும் நிறுவனத்தின் பிராண்டிங்கை எவ்வாறு கட்டமைப்பது என்பதை அறியுங்கள்.',
        te: 'మీ వర్క్‌స్పేస్‌ను ఎలా సెటప్ చేయాలో మరియు కంపెనీ బ్రాండింగ్‌ను ఎలా కాన్ఫిగర్ చేయాలో తెలుసుకోండి.',
      },
      steps: [
        'Navigate to Company Branding & Domain Settings.',
        'Upload your brand logo (PNG/SVG) and choose your corporate color palette.',
        'Configure your email display name for recipient notifications.',
      ],
    },
    {
      id: 'create-agreement',
      title: '2. Create & Send Agreements',
      category: 'Core Workflows',
      duration: '4 mins',
      description: {
        en: 'Step-by-step walkthrough to choose templates, add signatories, place signature coordinates, and send agreements.',
        kn: 'ಟೆಂಪ್ಲೇಟ್‌ಗಳನ್ನು ಆಯ್ಕೆ ಮಾಡಲು, ಸಹಿದಾರರನ್ನು ಸೇರಿಸಲು ಮತ್ತು ಒಪ್ಪಂದಗಳನ್ನು ಕಳುಹಿಸಲು ಹಂತ-ಹಂತದ ಮಾರ್ಗದರ್ಶಿ.',
        hi: 'टेम्प्लेट चुनने, हस्ताक्षरकर्ताओं को जोड़ने और अनुबंध भेजने के लिए चरण-दर-चरण मार्गदर्शिका।',
        ta: 'டெம்ப்ளேட்களைத் தேர்வுசெய்து ஒப்பந்தங்களை அனுப்புவதற்கான படிப்படியான வழிகாட்டி.',
        te: 'టెంప్లేట్‌లను ఎంచుకోవడానికి మరియు ఒప్పందాలను పంపడానికి దశలవారీ మార్గదర్శిని.',
      },
      steps: [
        'Click "+ New Agreement" from your dashboard.',
        'Select a standard template (Offer Letter, NDA, or Lease).',
        'Enter recipient work email, assign signing methods, and dispatch.',
      ],
    },
    {
      id: 'ai-assistant',
      title: '3. Using GSIGN AI Assistant',
      category: 'AI Ecosystem',
      duration: '5 mins',
      description: {
        en: 'How to use conversational natural language commands to draft agreements, query statuses, and explain complex clauses.',
        kn: 'ಒಪ್ಪಂದಗಳನ್ನು ಕರಡು ಮಾಡಲು ಮತ್ತು ಷರತ್ತುಗಳನ್ನು ವಿವರಿಸಲು ಸಂಭಾಷಣಾ ಎಐ ಸಹಾಯಕವನ್ನು ಹೇಗೆ ಬಳಸುವುದು.',
        hi: 'समझौतों का मसौदा तैयार करने और खंडों को समझाने के लिए एआई सहायक का उपयोग कैसे करें।',
        ta: 'ஒப்பந்தங்களை உருவாக்க மற்றும் விதிகளை எளிமையாக புரிந்து கொள்ள ஏஐ உதவியாளரை எவ்வாறு பயன்படுத்துவது.',
        te: 'ఒప్పందాలను సిద్ధం చేయడానికి మరియు నిబంధనలను సులభంగా అర్థం చేసుకోవడానికి ఏఐని ఎలా ఉపయోగించాలి.',
      },
      steps: [
        'Open GSIGN AI Assistant from the navigation bar.',
        'Type or speak "Create an employee agreement for Rohit".',
        'Review the AI prepared draft preview and confirm to save.',
      ],
    },
    {
      id: 'scan-document',
      title: '4. Scan-to-Agreement & OCR Extraction',
      category: 'AI Ecosystem',
      duration: '4 mins',
      description: {
        en: 'Convert physical paper contracts or existing PDF scans into structured editable GSIGN agreements in seconds.',
        kn: 'ಸ್ಕ್ಯಾನ್ ಮಾಡಿದ ಕಾಗದದ ಒಪ್ಪಂದಗಳನ್ನು ಸುಲಭವಾಗಿ ಡಿಜಿಟಲ್ ಕರಡನ್ನಾಗಿ ಪರಿವರ್ತಿಸಿ.',
        hi: 'स्कैन किए गए दस्तावेज़ों को सेकंडों में डिजिटल अनुबंधों में बदलें।',
        ta: 'ஸ்கேன் செய்யப்பட்ட ஆவணங்களை உடனடியாக திருத்தக்கூடிய டிஜிட்டல் ஒப்பந்தங்களாக மாற்றவும்.',
        te: 'స్కాన్ చేసిన పత్రాలను వెంటనే ఎడిట్ చేయగల డిజిటల్ ఒప్పందాలుగా మార్చండి.',
      },
      steps: [
        'Upload your scanned PDF or contract photograph.',
        'Inspect extracted party names, dates, and amounts with confidence ratings.',
        'Click "Convert to GSIGN Draft" to save to your agreements list.',
      ],
    },
    {
      id: 'voice-assistant',
      title: '5. Using AI Voice Assistant',
      category: 'AI Ecosystem',
      duration: '3 mins',
      description: {
        en: 'Speak instructions naturally in 5 languages (English, Kannada, Hindi, Tamil, Telugu) without typing.',
        kn: 'ಟೈಪ್ ಮಾಡದೆ ಕನ್ನಡ ಸೇರಿದಂತೆ 5 ಭಾಷೆಗಳಲ್ಲಿ ಧ್ವನಿ ಆದೇಶಗಳನ್ನು ನೀಡಿ.',
        hi: 'बिना टाइप किए हिंदी सहित 5 भाषाओं में स्वाभाविक रूप से बोलकर निर्देश दें।',
        ta: 'தட்டச்சு செய்யாமல் தமிழ் உள்ளிட்ட 5 மொழிகளில் குரல் வழி கட்டளைகளைப் பயன்படுத்துங்கள்.',
        te: 'టైప్ చేయకుండా తెలుగుతో సహా 5 భాషల్లో వాయిస్ కమాండ్‌లను ఉపయోగించండి.',
      },
      steps: [
        'Click the microphone button next to the AI prompt bar.',
        'Speak your request clearly (e.g. "Show my pending agreements").',
        'Review the transcribed command and receive an instant assistant response.',
      ],
    },
    {
      id: 'train-assistant',
      title: '6. Training Your Company Assistant',
      category: 'AI Ecosystem',
      duration: '4 mins',
      description: {
        en: 'Upload your company policies, custom NDA clauses, and guidelines to create a private corporate knowledge base.',
        kn: 'ನಿಮ್ಮ ಕಂಪನಿಯ ನಿಯಮಗಳು ಮತ್ತು ನೀತಿಗಳೊಂದಿಗೆ ನಿಮ್ಮ ಖಾಸಗಿ ಎಐಗೆ ತರಬೇತಿ ನೀಡಿ.',
        hi: 'अपनी कंपनी की नीतियों और नियमों के साथ अपने निजी एआई को प्रशिक्षित करें।',
        ta: 'உங்கள் நிறுவனத்தின் கொள்கைகளுடன் உங்கள் பிரத்யேக ஏஐ உதவியாளருக்கு பயிற்சி அளியுங்கள்.',
        te: 'మీ కంపెనీ పాలసీలతో మీ ప్రైవేట్ ఏఐ అసిస్టెంట్‌కు శిక్షణ ఇవ్వండి.',
      },
      steps: [
        'Navigate to GSIGN AI Trainer.',
        'Add company approved policies, clauses, or template notes.',
        'The AI Assistant automatically references these during future draft preparations.',
      ],
    },
    {
      id: 'recipient-signing',
      title: '7. Recipient Signing & OTP Verification',
      category: 'Signing Workflows',
      duration: '3 mins',
      description: {
        en: 'How signatories access the secure recipient portal, draw electronic signatures, and authenticate via email OTP.',
        kn: 'ಸಹಿದಾರರು ಸುರಕ್ಷಿತ ಪೋರ್ಟಲ್ ಅನ್ನು ಹೇಗೆ ಪ್ರವೇಶಿಸುತ್ತಾರೆ ಮತ್ತು ಒಟಿಪಿ ಪರಿಶೀಲನೆ ಮಾಡುತ್ತಾರೆ.',
        hi: 'हस्ताक्षरकर्ता सुरक्षित पोर्टल तक कैसे पहुंचते हैं और ओटीपी के माध्यम से सत्यापन करते हैं।',
        ta: 'கையொப்பமிடுபவர்கள் எவ்வாறு போர்ட்டலை அணுகி ஓடிபி மூலம் சரிபார்க்கிறார்கள்.',
        te: 'సంతకందారులు పోర్టల్‌ను ఎలా యాక్సెస్ చేస్తారు మరియు ఓటీపీ ద్వారా ధృవీకరిస్తారు.',
      },
      steps: [
        'Recipients open their secure unique invitation link.',
        'Review agreement clauses and apply drawn electronic signatures.',
        'Submit the 6-digit email verification OTP to finalize completion.',
      ],
    },
    {
      id: 'audit-trail',
      title: '8. Audit Trail & Document Integrity',
      category: 'Security & Compliance',
      duration: '4 mins',
      description: {
        en: 'Understanding immutable SHA-256 hash chains, tamper evidence, and digital completion certificates.',
        kn: 'ಬದಲಾಯಿಸಲಾಗದ ಎಸ್ಎಚ್‌ಎ-256 ಹ್ಯಾಶ್ ಮತ್ತು ಆಡಿಟ್ ಟ್ರಯಲ್ ಸಾಕ್ಷ್ಯವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ.',
        hi: 'अपरिवर्तनीय एसएचए-256 हैश और ऑडिट ट्रेल साक्ष्य को समझें।',
        ta: 'மாற்ற முடியாத தணிக்கை சுவடு மற்றும் ஆவண ஒருமைப்பாட்டைப் புரிந்து கொள்ளுங்கள்.',
        te: 'మార్చలేని ఆడిట్ ట్రయల్ మరియు పత్ర సమగ్రతను అర్థం చేసుకోండి.',
      },
      steps: [
        'View the timeline of every draft, view, and signing event.',
        'Inspect SHA-256 cryptographic document fingerprints.',
        'Download the official Completion Certificate with legal verification evidence.',
      ],
    },
    {
      id: 'team-admin',
      title: '9. Team Roles & Subscription Administration',
      category: 'Administration',
      duration: '3 mins',
      description: {
        en: 'Managing workspace administrators, inviting HR and legal staff, and tracking monthly document usage quotas.',
        kn: 'ತಂಡದ ಸದಸ್ಯರನ್ನು ಆಹ್ವಾನಿಸುವುದು ಮತ್ತು ಚಂದಾದಾರಿಕೆ ಕೋಟಾವನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು.',
        hi: 'टीम के सदस्यों को आमंत्रित करना और सदस्यता कोटा ट्रैक करना।',
        ta: 'குழு உறுப்பினர்களை அழைப்பது மற்றும் சந்தா ஒதுக்கீட்டைக் கண்காணிப்பது.',
        te: 'బృంద సభ్యులను ఆహ్వానించడం మరియు సబ్‌స్క్రిప్షన్ కోటాను ట్రాక్ చేయడం.',
      },
      steps: [
        'Invite colleagues with specific roles (HR Manager, Legal Officer, Staff).',
        'Monitor monthly agreement quotas and team member seats.',
        'Renew or upgrade subscription plans via Razorpay.',
      ],
    },
  ];

  const filteredTutorials = tutorials.filter(
    (t) =>
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.category.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const activeTutorial = tutorials.find((t) => t.id === activeTutorialId) || tutorials[0];

  const toggleCompleted = (id: string) => {
    setCompletedTutorials((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Title Bar */}
      <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold">
            <GraduationCap size={22} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              GSIGN Academy
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive video tutorials and step-by-step masterclasses in 5 Indian languages.
            </p>
          </div>
        </div>

        {/* Caption Language Toggle */}
        <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs">
          <Globe size={13} className="text-brand-600" />
          <span className="text-slate-500">Language:</span>
          <select
            value={selectedLanguage}
            onChange={(e) => setSelectedLanguage(e.target.value as SupportedLanguage)}
            className="bg-transparent text-slate-800 dark:text-slate-100 font-semibold outline-none cursor-pointer"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="dark:bg-slate-800">
                {l.nativeName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search tutorials by title, task, or feature..."
          className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs outline-none focus:border-brand-600 shadow-card text-slate-800 dark:text-slate-100"
        />
      </div>

      {/* Main Grid: Player on Left, List on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Active Tutorial Player & Guide */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card space-y-5">
            {/* Simulated Video Canvas */}
            <div className="aspect-video rounded-xl bg-slate-900 relative overflow-hidden flex flex-col items-center justify-center text-white p-6 shadow-inner border border-slate-800">
              <div className="h-16 w-16 rounded-full bg-brand-600/90 hover:bg-brand-500 flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shadow-lg mb-3">
                <Play size={24} className="ml-1 text-white fill-white" />
              </div>
              <span className="text-xs font-semibold tracking-wide text-slate-200">
                Watch Tutorial: {activeTutorial.title}
              </span>
              <span className="text-[10px] text-slate-400 mt-1 font-mono">
                Duration: {activeTutorial.duration} · High Definition 1080p
              </span>
            </div>

            {/* Description in Selected Language */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {activeTutorial.title}
                </h2>
                <button
                  type="button"
                  onClick={() => toggleCompleted(activeTutorial.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    completedTutorials.includes(activeTutorial.id)
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 border border-emerald-200'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <CheckCircle2 size={13} />
                  <span>
                    {completedTutorials.includes(activeTutorial.id)
                      ? 'Completed'
                      : 'Mark Complete'}
                  </span>
                </button>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-sans">
                {activeTutorial.description[selectedLanguage] || activeTutorial.description.en}
              </p>
            </div>

            {/* Step by Step Action Guide */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Step-by-step Instructions:
              </h3>
              <div className="space-y-2">
                {activeTutorial.steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50"
                  >
                    <span className="h-5 w-5 rounded-full bg-brand-100 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tutorial List Navigation */}
        <div className="lg:col-span-5 space-y-2">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-card space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-white">
                Course Progress
              </span>
              <span className="font-semibold text-brand-600">
                {completedTutorials.length} / {tutorials.length} Completed
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-brand-600 rounded-full transition-all"
                style={{
                  width: `${Math.round((completedTutorials.length / tutorials.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="space-y-2">
            {filteredTutorials.map((tut) => {
              const isActive = tut.id === activeTutorialId;
              const isDone = completedTutorials.includes(tut.id);

              return (
                <div
                  key={tut.id}
                  onClick={() => setActiveTutorialId(tut.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isActive
                      ? 'bg-brand-50/60 dark:bg-brand-950/40 border-brand-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                      {tut.category}
                    </span>
                    <h4
                      className={`text-xs font-semibold ${
                        isActive
                          ? 'text-brand-700 dark:text-brand-300'
                          : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {tut.title}
                    </h4>
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Clock size={10} />
                      {tut.duration}
                    </span>
                  </div>

                  {isDone ? (
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  ) : (
                    <Play size={14} className="text-slate-400 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
