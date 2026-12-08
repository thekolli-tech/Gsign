import React from 'react';
import { useApp } from '../../context/AppContext';
import { LandingHeader } from '../landing/LandingHeader';
import { LandingHowItWorks } from '../landing/LandingHowItWorks';
import { LandingPricing } from '../landing/LandingPricing';
import { LandingFooter } from '../landing/LandingFooter';
import { AgreementMarquee, SakuraOverlay, ScrollProgressBar } from '../landing/MotionPrimitives';
import { ChapterScrollRail, StoryAmbientCanvas } from '../landing/story/StoryAmbientCanvas';
import { StoryPrologueHero } from '../landing/story/StoryPrologueHero';
import { StoryIntelligenceCore } from '../landing/story/StoryIntelligenceCore';
import { StoryFinaleCTA, StoryFoundryAndOrbit } from '../landing/story/StoryFoundryAndOrbit';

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
        {/* Prologue & Act 00 · The Thesis */}
        <StoryPrologueHero
          onRegister={goToRegister}
          onExploreFeatures={() => scrollToSection('features')}
        />

        {/* Act 01 · The INK AI Core (Scenes 01-04) */}
        <StoryIntelligenceCore />

        {/* Act 02 · The Signing Foundry (Frames 05-08) & Act 03 · Template Orbital Dial (01-08) */}
        <StoryFoundryAndOrbit onRegister={goToRegister} />

        {/* Act 04 · How We Deliver (Scroll Thread) & Dual Counter-Scrolling Marquee */}
        <LandingHowItWorks />
        <AgreementMarquee />

        {/* Act 05 · Security Shield, Live Plans & Finale */}
        <LandingPricing
          onSelectPlan={handleSelectPlan}
          onContactSales={() => setActiveView('contact_sales')}
          onViewFullPricing={() => setActiveView('pricing')}
        />
        <StoryFinaleCTA onRegister={goToRegister} />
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
