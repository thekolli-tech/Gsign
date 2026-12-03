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
      <section className="relative overflow-hidden bg-gradient-to-br from-[#120726] via-[#260b59] to-[#160835] text-white">
        {/* Ambient cosmic violet glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-violet-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-fuchsia-600/25 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="text-center lg:col-span-6 lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-3.5 py-1 text-xs font-semibold text-violet-200 backdrop-blur-sm">
                <Sparkles size={13} className="text-violet-300" />
                <span>AI Powered Platform</span>
              </div>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[54px]">
                Agreements Made{' '}
                <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-purple-200 bg-clip-text text-transparent">
                  Smarter.
                </span>
                <br />
                Signatures Made{' '}
                <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-purple-200 bg-clip-text text-transparent">
                  Simpler.
                </span>
              </h1>

              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-violet-100/85 sm:text-base lg:mx-0">
                Create, understand, sign and manage your agreements with the power of AI.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <button
                  type="button"
                  onClick={onRegister}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-500 to-purple-600 px-6 text-sm font-semibold text-white shadow-lg shadow-violet-600/35 transition-all hover:from-violet-400 hover:to-purple-500 sm:w-auto cursor-pointer"
                >
                  <span>Create with GSign AI</span>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onExploreFeatures}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/15 sm:w-auto cursor-pointer"
                >
                  <span>Explore Features</span>
                  <Play size={13} className="fill-current" />
                </button>
              </div>

              {/* Trust Badges */}
              <div className="mt-7 flex items-center justify-center gap-3 lg:justify-start">
                <div className="flex -space-x-2">
                  {['PS', 'RM', 'AV', 'AK'].map((initials, i) => (
                    <div
                      key={initials}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#1f0948] text-[10px] font-bold text-white ${
                        ['bg-violet-500', 'bg-indigo-500', 'bg-fuchsia-500', 'bg-emerald-500'][i]
                      }`}
                    >
                      {initials}
                    </div>
                  ))}
                </div>
                <span className="text-xs font-medium text-violet-200">
                  Trusted by 50,000+ Users
                </span>
              </div>
            </div>

            {/* Right Illustration */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-xl overflow-hidden rounded-3xl border border-violet-400/25 bg-[#1b083c]/60 shadow-2xl shadow-violet-950/70">
                <img
                  src={heroRobotImg}
                  alt="GSign AI Assistant creating and signing an Employment Agreement"
                  className="h-auto w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* White Trust Strip */}
      <div className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4 sm:px-6">
          {[
            { icon: ShieldCheck, label: 'Bank-Grade Security' },
            { icon: Zap, label: 'Instant Processing' },
            { icon: Globe, label: 'Access Anywhere' },
            { icon: Lock, label: 'Your Data, Your Control' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 sm:text-sm">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-700">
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
