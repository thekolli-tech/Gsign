import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { LandingHeader } from '../landing/LandingHeader';
import { LandingHowItWorks } from '../landing/LandingHowItWorks';
import { LandingPricing } from '../landing/LandingPricing';
import { LandingFooter } from '../landing/LandingFooter';
import { AgreementMarquee, SakuraOverlay, ScrollProgressBar } from '../landing/MotionPrimitives';
import { ChapterScrollRail, StoryAmbientCanvas } from '../landing/story/StoryAmbientCanvas';
import { GsInteractiveHero } from '../landing/story/GsInteractiveHero';
import { GsAboutSection } from '../landing/story/GsAboutSection';
import { GsPlaygroundSection } from '../landing/story/GsPlaygroundSection';

export const LandingPageView: React.FC = () => {
  const { setActiveView, setPreselectedPlan } = useApp();

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const goToRegister = () => {
    setPreselectedPlan(null);
    setActiveView('register_company');
  };

  const handleSelectPlan = (planId: string, billingCycle: 'monthly' | 'annual') => {
    setPreselectedPlan({ planId, billingCycle });
    setActiveView('register_company');
  };

  return (
    <div id="top" className="relative min-h-screen flex flex-col glass-canvas text-slate-950 antialiased">
      <ScrollProgressBar />
      <StoryAmbientCanvas />
      <SakuraOverlay />
      <ChapterScrollRail onSelectChapter={scrollToSection} />

      <LandingHeader
        onScrollToSection={scrollToSection}
        onSignIn={() => setActiveView('signin')}
        onRegister={goToRegister}
        onContactSales={() => setActiveView('contact_sales')}
      />

      <main className="relative z-10 flex-1">
        {/* 1. Bespoke Interactive Hero with Role Lens & Living Contract */}
        <GsInteractiveHero
          onRegister={goToRegister}
          onAbout={() => scrollToSection('about')}
        />

        {/* 2. Dual Counter-Scrolling Agreement Types & Industry Ribbon */}
        <AgreementMarquee />

        {/* 3. Comprehensive About GSign Product Deep-Dive */}
        <GsAboutSection onRegister={goToRegister} />

        {/* 4. Scroll-Driven Filling Ink Thread Workflow */}
        <LandingHowItWorks />

        {/* 5. Interactive Structured Template Explorer & Live Signature Pad */}
        <GsPlaygroundSection onRegister={goToRegister} />

        {/* 6. Security Shield & Live Subscription Plans */}
        <LandingPricing
          onSelectPlan={handleSelectPlan}
          onContactSales={() => setActiveView('contact_sales')}
          onViewFullPricing={() => setActiveView('pricing')}
        />

        {/* 7. Closing Editorial CTA */}
        <section className="py-18 sm:py-24">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 text-center">
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#2B1B1E] dark:text-[#F6D5DC]">
              Ready to Sign the{' '}
              <span className="bg-gradient-to-r from-[#9E3F55] to-[#C86B82] dark:from-[#F6D5DC] dark:to-[#C86B82] bg-clip-text text-transparent">
                Smarter Way?
              </span>
            </h2>
            <p className="mx-auto mt-3.5 max-w-xl text-sm sm:text-base text-[#2B1B1E]/80 dark:text-[#F6D5DC]/80">
              Start drafting with INK AI, explore 94 structured legal templates, and seal every agreement inside your encrypted GSIGN vault.
            </p>
            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={goToRegister}
                className="group landing-cta-shine inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[#C86B82] to-[#9E3F55] px-8 text-sm font-bold text-white shadow-xl shadow-[#9E3F55]/30 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-2xl cursor-pointer"
              >
                <span>Create Your Free Workspace</span>
                <ArrowRight size={16} className="transition-transform duration-200 group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter
        onScrollToSection={scrollToSection}
        onNavigate={(view) => {
          if (view === 'register_company') setPreselectedPlan(null);
          setActiveView(view);
        }}
      />
    </div>
  );
};
