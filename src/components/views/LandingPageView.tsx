import React, { useCallback, useState } from 'react';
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
import { LogoIntroSplash } from '../landing/film/LogoIntroSplash';
import { AgreementPageSheet } from '../landing/film/AgreementPageSheet';

export const LandingPageView: React.FC = () => {
  const { setActiveView, setPreselectedPlan } = useApp();
  const [introDone, setIntroDone] = useState(false);
  const handleIntroComplete = useCallback(() => setIntroDone(true), []);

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
      <LogoIntroSplash onComplete={handleIntroComplete} />
      <ScrollProgressBar />
      <StoryAmbientCanvas />
      <SakuraOverlay />
      <ChapterScrollRail onSelectChapter={scrollToSection} />
      <PresentationVideoHUD onSelectSection={scrollToSection} />

      <div
        className={`flex flex-1 flex-col transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          introDone ? 'opacity-100 scale-100' : 'opacity-0 scale-[0.98]'
        }`}
      >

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

        <ChapterBridge label="Page 05 · Schedule B — Commercial Terms & Pricing" />

        {/* Page 05: Article IV · Price */}
        <section className="py-10 sm:py-14">
          <AgreementPageSheet
            pageNumber="05"
            totalPages="06"
            articleLabel="ARTICLE IV · SCHEDULE B — COMMERCIAL FEES & PLANS"
            selfTurn
          >
            <LandingPricing
              onSelectPlan={handleSelectPlan}
              onContactSales={() => setActiveView('contact_sales')}
              onViewFullPricing={() => setActiveView('pricing')}
            />
          </AgreementPageSheet>
        </section>

        <ChapterBridge label="Page 06 · Execution & Notices — Connect With Us" />

        {/* Page 06: Article V · Execution & How to Connect With Us */}
        <section className="py-10 sm:py-14">
          <AgreementPageSheet
            pageNumber="06"
            totalPages="06"
            articleLabel="ARTICLE V · EXECUTION, WITNESSES & NOTICES (CONNECT)"
            selfTurn
          >
            <GsConnectChapter
              onRegister={goToRegister}
              onContactSales={() => setActiveView('contact_sales')}
              onSignIn={() => setActiveView('signin')}
            />
          </AgreementPageSheet>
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
    </div>
  );
};
