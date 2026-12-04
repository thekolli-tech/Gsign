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
      <section className="relative overflow-hidden bg-gradient-to-br from-[#ECCF8B] via-[#FBD558] to-[#FEC34C] text-black">
        {/* Ambient Golden Sunburst Bliss glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#FECD1C]/45 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#DFB669]/40 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="text-center lg:col-span-6 lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold text-black">
                <Sparkles size={13} className="text-black" />
                <span>AI Powered Platform</span>
              </div>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-black sm:text-5xl lg:text-[54px]">
                Agreements Made{' '}
                <span className="underline decoration-[#DFB669] decoration-4 underline-offset-4">
                  Smarter.
                </span>
                <br />
                Signatures Made{' '}
                <span className="underline decoration-[#DFB669] decoration-4 underline-offset-4">
                  Simpler.
                </span>
              </h1>

              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-black/85 sm:text-base lg:mx-0">
                Create, understand, sign and manage your agreements with the power of AI.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <button
                  type="button"
                  onClick={onRegister}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#FECD1C] border border-[#DFB669] px-6 text-sm font-semibold text-black shadow-lg transition-all hover:bg-[#FEC34C] sm:w-auto cursor-pointer"
                >
                  <span>Create with GSign AI</span>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onExploreFeatures}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold text-black transition-all hover:bg-white/90 sm:w-auto cursor-pointer"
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
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#ECCF8B] text-[10px] font-bold text-black ${
                        ['bg-[#FECD1C]', 'bg-[#FBD558]', 'bg-[#FEC34C]', 'bg-[#DFB669]'][i]
                      }`}
                    >
                      {initials}
                    </div>
                  ))}
                </div>
                <span className="text-xs font-semibold text-black/85">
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
      <div className="border-b border-white/70 bg-white/70 backdrop-blur-2xl">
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
