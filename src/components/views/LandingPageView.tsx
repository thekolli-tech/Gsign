import React from 'react';
import { useApp } from '../../context/AppContext';
import { LandingHeader } from '../landing/LandingHeader';
import { LandingPricing } from '../landing/LandingPricing';
import { LandingFooter } from '../landing/LandingFooter';
import { AgreementMarquee, SakuraOverlay, ScrollProgressBar } from '../landing/MotionPrimitives';
import { ChapterScrollRail, StoryAmbientCanvas } from '../landing/story/StoryAmbientCanvas';
import { GsConnectChapter } from '../landing/story/GsStoryChapters';
import { FilmOpeningReel } from '../landing/film/FilmOpeningReel';
import { FilmProblemReel } from '../landing/film/FilmProblemReel';
import { FilmSolutionReel } from '../landing/film/FilmSolutionReel';
import { FilmOfferingReel } from '../landing/film/FilmOfferingReel';
import { PresentationVideoHUD } from '../landing/film/PresentationVideoHUD';
import { ChapterBridge } from '../landing/film/FilmStageTransition';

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
    <div className="relative min-h-screen flex flex-col glass-canvas text-[#2B1B1E] dark:text-[#F6D5DC] antialiased">
      <ScrollProgressBar />
      <StoryAmbientCanvas />
      <SakuraOverlay />
      <ChapterScrollRail onSelectChapter={scrollToSection} />
      <PresentationVideoHUD onSelectSection={scrollToSection} />

      <LandingHeader
        onScrollToSection={scrollToSection}
        onSignIn={() => setActiveView('signin')}
        onRegister={goToRegister}
        onContactSales={() => setActiveView('contact_sales')}
      />

      <main className="relative z-10 flex-1">
        {/* Reel 00: Opening Living Contract Film */}
        <FilmOpeningReel
          onRegister={goToRegister}
          onWatchStory={() => scrollToSection('problem')}
        />

        <ChapterBridge label="Act I · The Problem" />

        {/* Reel 01: Chapter 01 · What Is the Problem? */}
        <FilmProblemReel />

        <ChapterBridge label="Act II · The Solution" />

        {/* Reel 02: Chapter 02 · What Is the Solution? */}
        <FilmSolutionReel />

        <ChapterBridge label="Act III · What We Offer" />

        {/* Reel 03: Chapter 03 · What We Are Offering (About GSign) */}
        <FilmOfferingReel onRegister={goToRegister} />

        {/* Dual Counter-Scrolling Agreement & Industry Ribbon */}
        <AgreementMarquee />

        <ChapterBridge label="Act IV · Transparent Plans" />

        {/* Chapter 04: Price */}
        <LandingPricing
          onSelectPlan={handleSelectPlan}
          onContactSales={() => setActiveView('contact_sales')}
          onViewFullPricing={() => setActiveView('pricing')}
        />

        <ChapterBridge label="Act V · Connect With Us" />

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
