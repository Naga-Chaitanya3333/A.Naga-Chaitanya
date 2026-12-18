import React, { useEffect, useRef } from 'react';
import { ArrowRight, Droplet, MapPin, ShieldCheck, Building2, PhoneCall } from 'lucide-react';
import { ScreenRoute } from '../types/models';

export const SplashScreen: React.FC<{ onContinue: () => void }> = ({ onContinue }) => {
  const onContinueRef = useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    const timer = setTimeout(() => onContinueRef.current(), 1400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-[#080B18] text-[#F8FAFC] flex flex-col items-center justify-center p-6 text-center">
      <div className="w-28 h-28 rounded-2xl overflow-hidden border border-slate-800 bg-[#11182B] mb-6 shadow-xl">
        <img
          src="/src/assets/images/lifelink_emblem_1797599760596.jpg"
          alt="LIFE LINK AI Emblem"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
      <h1 className="font-display text-3xl md:text-4xl font-bold tracking-tight text-white">
        LIFE LINK AI
      </h1>
      <p className="mt-2 text-sm text-[#94A3B8]">
        Every Drop Connects. Every Connection Matters.
      </p>
      <button
        type="button"
        onClick={onContinue}
        className="mt-8 inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#11182B] px-5 py-2.5 text-sm font-medium text-white hover:border-[#8B5CF6] transition-colors"
      >
        Enter Platform
        <ArrowRight className="w-4 h-4 text-[#8B5CF6]" />
      </button>
    </div>
  );
};

export const WelcomeOnboardingScreen: React.FC<{
  onNavigate: (route: ScreenRoute) => void;
  isSignedIn: boolean;
  dashboardRoute?: ScreenRoute;
}> = ({ onNavigate, isSignedIn, dashboardRoute = 'dashboard' }) => {
  return (
    <div className="min-h-screen bg-[#080B18] text-[#F8FAFC]">
      {/* Minimal 3-Zone Top Bar */}
      <header className="border-b border-slate-800/80 px-4 md:px-6 py-4 flex items-center justify-between gap-3 md:gap-8 max-w-7xl mx-auto">
        <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          LIFE LINK AI
        </span>
        <nav className="flex items-center gap-4 md:gap-6 text-xs md:text-sm font-medium text-[#94A3B8]">
          {!isSignedIn && (
            <>
              <button type="button" onClick={() => onNavigate('login')} className="hover:text-white whitespace-nowrap shrink-0">
                Sign In
              </button>
              <button type="button" onClick={() => onNavigate('register')} className="hover:text-white whitespace-nowrap shrink-0">
                Register
              </button>
            </>
          )}
          <button type="button" onClick={() => onNavigate('help-support')} className="hidden sm:inline hover:text-white whitespace-nowrap shrink-0">
            Safety & FAQ
          </button>
        </nav>
        <button
          type="button"
          onClick={() => onNavigate(isSignedIn ? dashboardRoute : 'login')}
          className="rounded-lg bg-[#EF4444] px-3.5 md:px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 transition-colors whitespace-nowrap shrink-0"
        >
          {isSignedIn ? 'Open Dashboard' : 'Get Started'}
        </button>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-10 md:py-16 space-y-14">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-xs font-medium text-[#8B5CF6]">
              India-Wide Blood Donor Discovery · 28 States & 8 Union Territories
            </div>
            <h1 className="font-display text-3xl md:text-5xl font-bold tracking-tight text-white leading-tight">
              Every Drop Connects. Every Connection Matters.
            </h1>
            <p className="text-base text-[#94A3B8] leading-relaxed max-w-xl">
              Connect patients and families in urgent need with willing, consented blood donors and verified hospitals across India — backed by privacy-first location discovery and Google Gemini guidance.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate(isSignedIn ? 'emergency-request' : 'login')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#EF4444] px-5 py-3 text-sm font-semibold text-white hover:bg-red-600 transition-colors min-h-[44px]"
              >
                Request Blood Now
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate(isSignedIn ? 'role-select' : 'register')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#11182B] px-5 py-3 text-sm font-medium text-white hover:border-[#8B5CF6] transition-colors min-h-[44px]"
              >
                Register as Donor or Hospital
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-800 bg-[#11182B] min-h-[300px]">
            <img
              src="/src/assets/images/hero_blood_network_1797599759620.jpg"
              alt="India Emergency Blood Network Visualization"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </section>

        {/* 4-column summary strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: <Droplet className="w-5 h-5 text-[#EF4444]" />,
              title: 'All 8 ABO/Rh Groups',
              desc: 'Discovery across A+, A-, B+, B-, AB+, AB-, O+, O- with component notes.',
            },
            {
              icon: <MapPin className="w-5 h-5 text-[#8B5CF6]" />,
              title: 'Approximate Privacy Map',
              desc: 'Donors control time-limited sharing; exact home addresses are never revealed.',
            },
            {
              icon: <Building2 className="w-5 h-5 text-[#3B82F6]" />,
              title: 'Verified Blood Banks',
              desc: 'Hospitals undergo admin license review before receiving verified coordinator badges.',
            },
            {
              icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
              title: 'Clinical Safety First',
              desc: 'Medical eligibility and crossmatching are always determined by qualified professionals.',
            },
          ].map((card) => (
            <div key={card.title} className="rounded-xl border border-slate-800 bg-[#11182B] p-5 space-y-2.5">
              {card.icon}
              <h3 className="text-sm font-semibold text-white">{card.title}</h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{card.desc}</p>
            </div>
          ))}
        </section>

        {/* Community Care & Emergency Guidance */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch rounded-2xl border border-slate-800 bg-[#11182B] overflow-hidden">
          <div className="lg:col-span-5 min-h-[240px]">
            <img
              src="/src/assets/images/welcome_community_care_1797599759896.jpg"
              alt="Hospital blood coordination team"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 p-6 md:p-8 flex flex-col justify-center space-y-4">
            <h2 className="font-display text-xl md:text-2xl font-bold text-white">
              Emergency Guidance & Licensed Blood Bank Coordination
            </h2>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              LIFE LINK AI helps families discover willing donors faster, but it does not replace emergency clinical care. Always coordinate directly with your treating hospital, licensed blood bank, or national emergency services.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#F8FAFC]">
              <span className="inline-flex items-center gap-1.5 font-mono-tabular">
                <PhoneCall className="w-4 h-4 text-[#EF4444]" />
                Ambulance / Emergency: 108 · 112
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-[#94A3B8]">Official Directory Reference: e-RaktKosh (MoHFW India)</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
