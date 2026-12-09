import React, { useCallback, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { LandingHeader } from '../landing/LandingHeader';
import { LandingPricing } from '../landing/LandingPricing';
import { LandingFooter } from '../landing/LandingFooter';
import { SakuraOverlay, ScrollProgressBar } from '../landing/MotionPrimitives';
import { ChapterScrollRail, StoryAmbientCanvas } from '../landing/story/StoryAmbientCanvas';
import { GsConnectChapter } from '../landing/story/GsStoryChapters';
import { FilmOpeningReel } from '../landing/film/FilmOpeningReel';
import { FilmProblemReel } from '../landing/film/FilmProblemReel';
import { FilmSolutionReel } from '../landing/film/FilmSolutionReel';
import { FilmOfferingReel } from '../landing/film/FilmOfferingReel';
import { PresentationVideoHUD } from '../landing/film/PresentationVideoHUD';
import { LogoIntroSplash } from '../landing/film/LogoIntroSplash';
import { AgreementPageSheet } from '../landing/film/AgreementPageSheet';
import {
  AGREEMENT_SECTION_TARGETS,
  AgreementStagePage,
  StickyAgreementStage,
} from '../landing/film/StickyAgreementStage';
import { scrollToSectionProgress, useScrollScrub } from '../landing/film/useScrollScrub';

export const LandingPageView: React.FC = () => {
  const { setActiveView, setPreselectedPlan } = useApp();
  const [introDone, setIntroDone] = useState(false);
  const handleIntroComplete = useCallback(() => setIntroDone(true), []);
  const { containerRef: stageRef, progress: stageProgress } = useScrollScrub<HTMLDivElement>();

  const jumpToStageProgress = useCallback(
    (targetP: number) => {
      scrollToSectionProgress(stageRef.current, targetP);
    },
    [stageRef],
  );

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const targetP = AGREEMENT_SECTION_TARGETS[sectionId];
      if (typeof targetP === 'number' && stageRef.current) {
        scrollToSectionProgress(stageRef.current, targetP);
        return;
      }
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [stageRef],
  );

  const goToRegister = () => {
    setPreselectedPlan(null);
    setActiveView('register_company');
  };

  const handleSelectPlan = (planId: string, billingCycle: 'monthly' | 'annual') => {
    setPreselectedPlan({ planId, billingCycle });
    setActiveView('register_company');
  };

  const agreementPages: AgreementStagePage[] = [
    {
      id: 'top',
      start: 0.0,
      end: 0.17,
      render: ({ localProgress, turnOutAmount, enterAmount }) => (
        <FilmOpeningReel
          pinnedMode
          externalProgress={localProgress}
          externalTurnOut={turnOutAmount}
          externalEnter={enterAmount}
          onRegister={goToRegister}
          onWatchStory={() => scrollToSection('problem')}
        />
      ),
    },
    {
      id: 'problem',
      start: 0.17,
      end: 0.35,
      render: ({ localProgress, turnOutAmount, enterAmount, jumpToLocal }) => (
        <FilmProblemReel
          pinnedMode
          externalProgress={localProgress}
          externalTurnOut={turnOutAmount}
          externalEnter={enterAmount}
          onRequestLocalProgress={jumpToLocal}
        />
      ),
    },
    {
      id: 'solution',
      start: 0.35,
      end: 0.53,
      render: ({ localProgress, turnOutAmount, enterAmount, jumpToLocal }) => (
        <FilmSolutionReel
          pinnedMode
          externalProgress={localProgress}
          externalTurnOut={turnOutAmount}
          externalEnter={enterAmount}
          onRequestLocalProgress={jumpToLocal}
        />
      ),
    },
    {
      id: 'about',
      start: 0.53,
      end: 0.7,
      render: ({ localProgress, turnOutAmount, enterAmount, jumpToLocal }) => (
        <FilmOfferingReel
          pinnedMode
          externalProgress={localProgress}
          externalTurnOut={turnOutAmount}
          externalEnter={enterAmount}
          onRequestLocalProgress={jumpToLocal}
          onRegister={goToRegister}
        />
      ),
    },
    {
      id: 'pricing',
      start: 0.7,
      end: 0.86,
      render: ({ turnOutAmount, enterAmount }) => (
        <AgreementPageSheet
          pageNumber="05"
          totalPages="06"
          articleLabel="ARTICLE IV · SCHEDULE B — COMMERCIAL FEES & PLANS"
          turnOutAmount={turnOutAmount}
          enterAmount={enterAmount}
          pinnedBody
        >
          <LandingPricing
            onSelectPlan={handleSelectPlan}
            onContactSales={() => setActiveView('contact_sales')}
            onViewFullPricing={() => setActiveView('pricing')}
          />
        </AgreementPageSheet>
      ),
    },
    {
      id: 'connect',
      start: 0.86,
      end: 1.0,
      render: ({ turnOutAmount, enterAmount }) => (
        <AgreementPageSheet
          pageNumber="06"
          totalPages="06"
          articleLabel="ARTICLE V · EXECUTION, WITNESSES & NOTICES (CONNECT)"
          turnOutAmount={turnOutAmount}
          enterAmount={enterAmount}
          pinnedBody
        >
          <GsConnectChapter
            onRegister={goToRegister}
            onContactSales={() => setActiveView('contact_sales')}
            onSignIn={() => setActiveView('signin')}
          />
        </AgreementPageSheet>
      ),
    },
  ];

  const activePageId =
    agreementPages.find((pg, idx) => stageProgress < pg.end || idx === agreementPages.length - 1)
      ?.id ?? 'top';

  return (
    <div className="relative min-h-screen flex flex-col glass-canvas text-[#2B1B1E] dark:text-[#F6D5DC] antialiased">
      <LogoIntroSplash onComplete={handleIntroComplete} />
      <ScrollProgressBar />
      <StoryAmbientCanvas />
      <SakuraOverlay />
      <ChapterScrollRail onSelectChapter={scrollToSection} activeChapterId={activePageId} />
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
          <StickyAgreementStage
            stageRef={stageRef}
            progress={stageProgress}
            pages={agreementPages}
            onJumpToProgress={jumpToStageProgress}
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
    </div>
  );
};
