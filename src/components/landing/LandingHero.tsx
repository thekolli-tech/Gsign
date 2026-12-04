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
      <section className="relative overflow-hidden bg-gradient-to-br from-[#F6D5DC] via-[#E8A8B8] to-[#D9899C] dark:from-[#3B2429] dark:via-[#4A2C33] dark:to-[#2B1B1E] text-[#2B1B1E] dark:text-[#F6D5DC]">
        {/* Ambient Lighter Burgundy & Rose glows */}
        <div className="pointer-events-none absolute -top-24 -left-24 h-80 w-80 rounded-full bg-[#C86B82]/30 dark:bg-[#C86B82]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#9E3F55]/20 dark:bg-[#9E3F55]/25 blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="text-center lg:col-span-6 lg:text-left">
              <div className="inline-flex items-center gap-2 rounded-full liquid-glass-dark px-3.5 py-1 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC]">
                <Sparkles size={13} className="text-[#9E3F55] dark:text-[#E8A8B8]" />
                <span>AI Powered Platform</span>
              </div>

              <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC] sm:text-5xl lg:text-[54px]">
                Agreements Made{' '}
                <span className="text-[#7A1E33] dark:text-[#E8A8B8]">
                  Smarter.
                </span>
                <br />
                Signatures Made{' '}
                <span className="text-[#7A1E33] dark:text-[#E8A8B8]">
                  Simpler.
                </span>
              </h1>

              <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80 sm:text-base lg:mx-0">
                Create, understand, sign and manage your agreements with the power of AI.
              </p>

              <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row lg:justify-start">
                <button
                  type="button"
                  onClick={onRegister}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-6 text-sm font-semibold text-white shadow-lg shadow-[#9E3F55]/30 transition-all hover:from-[#B04D65] hover:to-[#7A1E33] sm:w-auto cursor-pointer"
                >
                  <span>Create with GSign AI</span>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={onExploreFeatures}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full liquid-glass-dark px-6 text-sm font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] transition-all hover:bg-white/90 dark:hover:bg-[#4A2C33] sm:w-auto cursor-pointer"
                >
                  <span>Explore Features</span>
                  <Play size={13} className="fill-current text-[#9E3F55] dark:text-[#E8A8B8]" />
                </button>
              </div>

              {/* Trust Badges */}
              <div className="mt-7 flex items-center justify-center gap-3 lg:justify-start">
                <div className="flex -space-x-2">
                  {['PS', 'RM', 'AV', 'AK'].map((initials, i) => (
                    <div
                      key={initials}
                      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#F6D5DC] dark:border-[#3B2429] text-[10px] font-bold text-white ${
                        ['bg-[#9E3F55]', 'bg-[#C86B82]', 'bg-[#7A1E33]', 'bg-[#B04D65]'][i]
                      }`}
                    >
                      {initials}
                    </div>
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#2B1B1E]/85 dark:text-[#F6D5DC]/85">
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
      <div className="border-b border-[#E8A8B8]/50 dark:border-[#C86B82]/25 bg-white/75 dark:bg-[#2B1B1E]/80 backdrop-blur-2xl">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-4 px-4 py-4 sm:grid-cols-4 sm:px-6">
          {[
            { icon: ShieldCheck, label: 'Bank-Grade Security' },
            { icon: Zap, label: 'Instant Processing' },
            { icon: Globe, label: 'Access Anywhere' },
            { icon: Lock, label: 'Your Data, Your Control' },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex items-center justify-center gap-2 text-xs font-semibold text-[#2B1B1E] dark:text-[#F6D5DC] sm:text-sm">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F6D5DC] dark:bg-[#3B2429] text-[#9E3F55] dark:text-[#E8A8B8]">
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
