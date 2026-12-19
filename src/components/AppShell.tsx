import React, { useState } from 'react';
import {
  Activity,
  Bell,
  Building2,
  Droplet,
  HeartHandshake,
  HelpCircle,
  LayoutDashboard,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  User,
  Lock,
  BarChart3,
  Bot,
  LogOut,
  X,
  PlusCircle,
  FileCheck2,
  Sparkles,
} from 'lucide-react';
import { AppLanguage, ScreenRoute } from '../types/models';
import { useAuth } from '../hooks/useAuth';
import { PWAInstallButton } from './PWAComponents';

interface AppShellProps {
  currentRoute: ScreenRoute;
  onNavigate: (route: ScreenRoute) => void;
  unreadNotifications: number;
  gmpQuotaExceeded: boolean;
  onOpenAI: (mode?: 'request_guide' | 'support' | 'translate') => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  currentRoute,
  onNavigate,
  unreadNotifications,
  gmpQuotaExceeded,
  onOpenAI,
  children,
}) => {
  const { firebaseUser, profile, isAdmin, language, setLanguage, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navGroups: { label: string; items: { route: ScreenRoute; label: string; icon: React.ReactNode }[] }[] = [
    {
      label: 'Core Workspace',
      items: [
        { route: 'dashboard', label: 'Main Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
        { route: 'ai-hub', label: 'AI & Live Studio', icon: <Sparkles className="w-4 h-4 text-[#8B5CF6]" /> },
        { route: 'emergency-request', label: 'Emergency Request', icon: <PlusCircle className="w-4 h-4 text-[#EF4444]" /> },
        { route: 'blood-search', label: 'Blood Group Search', icon: <Search className="w-4 h-4" /> },
        { route: 'nearby-donors', label: 'Nearby Donors', icon: <Droplet className="w-4 h-4" /> },
        { route: 'interactive-map', label: 'Interactive Map', icon: <MapPin className="w-4 h-4" /> },
        { route: 'request-tracking', label: 'Request Tracking', icon: <Activity className="w-4 h-4" /> },
      ],
    },
    {
      label: 'Role Consoles',
      items: [
        { route: 'patient-dashboard', label: 'Patient Console', icon: <HeartHandshake className="w-4 h-4" /> },
        { route: 'donor-dashboard', label: 'Donor Console', icon: <Droplet className="w-4 h-4" /> },
        { route: 'donation-history', label: 'Donation History', icon: <FileCheck2 className="w-4 h-4" /> },
        { route: 'hospital-dashboard', label: 'Hospital Console', icon: <Building2 className="w-4 h-4" /> },
        { route: 'hospital-verification', label: 'Hospital Verification', icon: <ShieldCheck className="w-4 h-4" /> },
      ],
    },
    {
      label: 'Account & Safety',
      items: [
        { route: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
        { route: 'profile', label: 'User Profile', icon: <User className="w-4 h-4" /> },
        { route: 'privacy-consent', label: 'Privacy & Consent', icon: <Lock className="w-4 h-4" /> },
        { route: 'help-support', label: 'Help & Support', icon: <HelpCircle className="w-4 h-4" /> },
      ],
    },
  ];

  if (isAdmin) {
    navGroups.push({
      label: 'Super Admin',
      items: [
        { route: 'admin-dashboard', label: 'Admin Console', icon: <ShieldCheck className="w-4 h-4 text-[#8B5CF6]" /> },
        { route: 'admin-analytics', label: 'Admin Analytics', icon: <BarChart3 className="w-4 h-4 text-[#3B82F6]" /> },
      ],
    });
  }

  const handleNav = (route: ScreenRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    try {
      await signOut();
    } finally {
      onNavigate('login');
    }
  };

  return (
    <div className="min-h-screen bg-[#080B18] text-[#F8FAFC] flex flex-col">
      {/* Demo Key Quota Banner (Google Maps Case A) */}
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Top Navigation Bar (3-zone contract + essential workspace tools) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#080B18]/90 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4 md:gap-8 px-4 md:px-6 h-14">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open Navigation Menu"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#94A3B8] hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNav(firebaseUser ? 'dashboard' : 'welcome')}
              className="font-display text-base md:text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0"
            >
              LIFE LINK AI
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#94A3B8]">
            <button
              type="button"
              onClick={() => handleNav('blood-search')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentRoute === 'blood-search' ? 'text-white' : ''}`}
            >
              Find Donors
            </button>
            <button
              type="button"
              onClick={() => handleNav('interactive-map')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentRoute === 'interactive-map' ? 'text-white' : ''}`}
            >
              Live Map
            </button>
            <button
              type="button"
              onClick={() => handleNav('request-tracking')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentRoute === 'request-tracking' ? 'text-white' : ''}`}
            >
              Track Request
            </button>
            <button
              type="button"
              onClick={() => handleNav('ai-hub')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentRoute === 'ai-hub' ? 'text-white' : ''}`}
            >
              AI Studio
            </button>
            <button
              type="button"
              onClick={() => handleNav('help-support')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${currentRoute === 'help-support' ? 'text-white' : ''}`}
            >
              Support
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              className="hidden sm:block rounded-lg border border-slate-700 bg-[#11182B] px-2.5 py-1.5 text-xs text-[#F8FAFC] min-h-[38px]"
            >
              <option value="en">EN</option>
              <option value="hi">HI</option>
              <option value="te">TE</option>
            </select>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => onOpenAI('support')}
              aria-label="Open AI Assistant"
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#11182B] px-3 py-2 text-xs font-medium text-[#F8FAFC] hover:border-[#8B5CF6] transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Bot className="w-3.5 h-3.5 text-[#8B5CF6]" />
              <span className="hidden sm:inline">Ask AI</span>
            </button>

            {firebaseUser && (
              <button
                type="button"
                onClick={() => handleNav('notifications')}
                aria-label="Notifications"
                className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 bg-[#11182B] text-[#94A3B8] hover:text-white transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 min-w-[18px] h-[18px] rounded-full bg-[#EF4444] text-[10px] font-bold text-white flex items-center justify-center font-mono-tabular">
                    {unreadNotifications}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNav('emergency-request')}
              className="rounded-lg bg-[#EF4444] px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-600 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Emergency Blood
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#080B18] p-4 space-y-6">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 text-xs font-medium text-[#94A3B8] mb-2">{group.label}</div>
              {group.items.map((item) => {
                const active = currentRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleNav(item.route)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors text-left ${
                      active
                        ? 'bg-[#11182B] text-white border border-slate-700/80'
                        : 'text-[#94A3B8] hover:text-white hover:bg-[#11182B]/50'
                    }`}
                  >
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}

          {firebaseUser && (
            <div className="mt-auto pt-4 border-t border-slate-800/80 space-y-2">
              <div className="px-3 text-xs text-[#94A3B8] truncate">
                {profile?.displayName || firebaseUser.email}
              </div>
              <div className="px-3 text-[11px] text-slate-500 capitalize">
                Role: {isAdmin ? 'Super Admin' : profile?.role || 'Unassigned'}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#94A3B8] hover:text-white hover:bg-[#11182B] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-72 max-w-[85vw] bg-[#080B18] border-r border-slate-800 h-full overflow-y-auto p-4 space-y-5">
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold text-white">LIFE LINK AI</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#94A3B8]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {navGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                  <div className="px-2 text-xs font-medium text-[#94A3B8]">{group.label}</div>
                  {group.items.map((item) => (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => handleNav(item.route)}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium min-h-[44px] ${
                        currentRoute === item.route ? 'bg-[#11182B] text-white' : 'text-[#94A3B8]'
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ))}
              {firebaseUser && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 rounded-lg px-3 py-3 text-sm font-medium text-red-400 border border-slate-800 min-h-[44px]"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 pb-20 lg:pb-8">
          <div className="max-w-7xl mx-auto p-4 md:p-6 lg:p-8">
            {profile?.suspended && (
              <div className="mb-5 rounded-xl border border-red-800/70 bg-red-950/50 p-4 text-xs text-red-100">
                <strong>Account Suspended:</strong> Your account is currently restricted by platform moderators. Write actions (creating requests, responding as donor, or submitting verifications) are disabled. Visit Help & Support for review inquiries.
              </div>
            )}
            {children}
          </div>
          <footer className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 pt-6 pb-8 border-t border-slate-800/60 text-xs text-[#94A3B8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>
              LIFE LINK AI assists donor discovery across India · Does not replace emergency medical care or licensed blood bank screening (Call 108 / 112 in emergencies).
            </span>
            <button
              type="button"
              onClick={() => handleNav('privacy-consent')}
              className="text-left sm:text-right hover:text-white underline"
            >
              Privacy & Location Consent
            </button>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Compact <= 15% height, >= 44px touch targets) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 lg:hidden border-t border-slate-800 bg-[#080B18]/95 backdrop-blur-md grid grid-cols-4 h-14">
        {[
          { route: 'dashboard' as ScreenRoute, label: 'Home', icon: <LayoutDashboard className="w-5 h-5" /> },
          { route: 'blood-search' as ScreenRoute, label: 'Search', icon: <Search className="w-5 h-5" /> },
          { route: 'interactive-map' as ScreenRoute, label: 'Map', icon: <MapPin className="w-5 h-5" /> },
          { route: 'emergency-request' as ScreenRoute, label: 'Request', icon: <PlusCircle className="w-5 h-5 text-[#EF4444]" /> },
        ].map((tab) => {
          const active = currentRoute === tab.route;
          return (
            <button
              key={tab.route}
              type="button"
              onClick={() => handleNav(tab.route)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#8B5CF6]' : 'text-[#94A3B8]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
