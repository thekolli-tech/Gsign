import React from 'react';
import { ArrowRight, Play, ShieldCheck, Zap, Globe, Lock, Sparkles } from 'lucide-react';
import heroRobotImg from '../../assets/landing_ai_robot.jpg';

interface LandingHeroProps {
  onRegister: () => void;
  onSignIn: () => void;
  onExploreFeatures?: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({
  onRegister,
  onExploreFeatures,
}) => {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-[#FFF5F8] via-[#FFE4EC] to-[#FADADD] dark:from-[#261520] dark:via-[#2D1926] dark:to-[#1A1016] text-[#1F1720] dark:text-rose-50">
        {/* Ambient Sakura blossom glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#F7B9C4]/45 dark:bg-[#E25B76]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#F291A3]/30 dark:bg-[#C9425F]/20 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="text-center lg:col-span-6 lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold text-[#1F1720] dark:text-rose-100">
                <Sparkles size={13} className="text-[#E25B76] dark:text-rose-300" />
                <span>AI Powered Platform</span>
              </div>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#1F1720] dark:text-rose-50 sm:text-5xl lg:text-[54px]">
                Agreements Made{' '}
                <span className="text-[#C9425F] dark:text-rose-300">
                  Smarter.
                </span>
                <br />
                Signatures Made{' '}
                <span className="text-[#C9425F] dark:text-rose-300">
                  Simpler.
                </span>
              </h1>

              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#1F1720]/80 dark:text-rose-100/80 sm:text-base lg:mx-0">
                Create, understand, sign and manage your agreements with the power of AI.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <button
                  type="button"
                  onClick={onRegister}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#F291A3] to-[#E25B76] px-6 text-sm font-semibold text-white shadow-lg shadow-rose-300/45 dark:shadow-rose-950/60 transition-all hover:from-[#E86F87] hover:to-[#C9425F] sm:w-auto cursor-pointer"
                >
                  <span>Create with GSign AI</span>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onExploreFeatures}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold text-[#1F1720] dark:text-rose-100 transition-all hover:bg-white/90 dark:hover:bg-rose-900/50 sm:w-auto cursor-pointer"
                >
                  <span>Explore Features</span>
                  <Play size={13} className="fill-current text-[#E25B76] dark:text-rose-300" />
                </button>
              </div>

              {/* Trust Badges */}
              <div className="mt-7 flex items-center justify-center gap-3 lg:justify-start">
                <div className="flex -space-x-2">
                  {['PS', 'RM', 'AV', 'AK'].map((initials, i) => (
                    <div
                      key={initials}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#FFF5F8] dark:border-[#261520] text-[10px] font-bold text-white ${
                        ['bg-[#E25B76]', 'bg-[#E86F87]', 'bg-[#F291A3]', 'bg-[#C9425F]'][i]
                      }`}
                    >
                      {initials}
                    </div>
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#1F1720]/80 dark:text-rose-200/85">
                  Trusted by 50,000+ Users
                </span>
              </div>
            </div>

            {/* Right Illustration */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-xl overflow-hidden rounded-3xl liquid-glass-dark p-1.5">
                <img
                  src={heroRobotImg}
                  alt="GSign AI Assistant creating and signing an Employment Agreement"
                  className="h-auto w-full rounded-[20px] object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Liquid Glass Trust Strip */}
      <div className="border-b border-white/70 dark:border-rose-300/20 bg-white/70 dark:bg-[#1F141B]/75 backdrop-blur-2xl">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4 sm:px-6">
          {[
            { icon: ShieldCheck, label: 'Bank-Grade Security' },
            { icon: Zap, label: 'Instant Processing' },
            { icon: Globe, label: 'Access Anywhere' },
            { icon: Lock, label: 'Your Data, Your Control' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-rose-100 sm:text-sm">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 dark:bg-rose-950/70 text-violet-700 dark:text-rose-300">
                <Icon size={15} />
              </span>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
