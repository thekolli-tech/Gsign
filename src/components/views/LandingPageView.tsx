import React from 'react';
import { useApp } from '../../context/AppContext';
import { LandingHeader } from '../landing/LandingHeader';
import { LandingHero } from '../landing/LandingHero';
import { LandingFeatures } from '../landing/LandingFeatures';
import { LandingHowItWorks } from '../landing/LandingHowItWorks';
import { LandingPricing } from '../landing/LandingPricing';
import { LandingComparison } from '../landing/LandingComparison';
import { LandingFooter } from '../landing/LandingFooter';
import { WalkingRobotGuide } from '../landing/WalkingRobotGuide';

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
    <div id="top" className="min-h-screen flex flex-col glass-canvas text-slate-950 antialiased">
      <LandingHeader
        onScrollToSection={scrollToSection}
        onSignIn={() => setActiveView('signin')}
        onRegister={goToRegister}
        onContactSales={() => setActiveView('contact_sales')}
      />

      <main className="flex-1">
        <LandingHero
          onRegister={goToRegister}
          onSignIn={() => setActiveView('signin')}
          onExploreFeatures={() => scrollToSection('features')}
        />
        <LandingFeatures />
        <LandingHowItWorks />
        <LandingComparison />
        <LandingPricing
          onSelectPlan={handleSelectPlan}
          onContactSales={() => setActiveView('contact_sales')}
          onViewFullPricing={() => setActiveView('pricing')}
        />
      </main>

      <LandingFooter
        onScrollToSection={scrollToSection}
        onNavigate={(view) => {
          if (view === 'register_company') setPreselectedPlan(null);
          setActiveView(view);
        }}
      />

      <WalkingRobotGuide
        onScrollToSection={scrollToSection}
        onNavigate={(view) => {
          if (view === 'register_company') setPreselectedPlan(null);
          setActiveView(view);
        }}
        onRegister={goToRegister}
      />
    </div>
  );
};
