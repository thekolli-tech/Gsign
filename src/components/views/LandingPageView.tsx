import React from 'react';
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
import { GsConnectChapter, GsProblemChapter } from '../landing/story/GsStoryChapters';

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
        {/* Hero Opening */}
        <GsInteractiveHero
          onRegister={goToRegister}
          onAbout={() => scrollToSection('problem')}
        />

        {/* Chapter 01: What Is the Problem? */}
        <GsProblemChapter onSeeSolution={() => scrollToSection('solution')} />

        {/* Chapter 02: What Is the Solution? (Scroll Ink Thread + Live Template & Signature Sandbox) */}
        <div id="solution">
          <LandingHowItWorks />
          <GsPlaygroundSection onRegister={goToRegister} />
        </div>

        {/* Chapter 03: What We Are Offering (Complete About GSign Product Deep-Dive + Marquee) */}
        <AgreementMarquee />
        <GsAboutSection onRegister={goToRegister} />

        {/* Chapter 04: Price (Security Shield & Live Subscription Plans) */}
        <LandingPricing
          onSelectPlan={handleSelectPlan}
          onContactSales={() => setActiveView('contact_sales')}
          onViewFullPricing={() => setActiveView('pricing')}
        />

        {/* Chapter 05: How to Connect With Us */}
        <GsConnectChapter
          onRegister={goToRegister}
          onContactSales={() => setActiveView('contact_sales')}
          onSignIn={() => setActiveView('signin')}
        />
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
