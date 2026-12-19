import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, getRoleDashboardRoute, useAuth } from './hooks/useAuth';
import { BloodRequest, DonorProfile, ScreenRoute } from './types/models';
import { listMyNotifications } from './services/firestoreService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { AIAssistantDrawer } from './components/AIAssistantDrawer';
import { OfflineIndicator } from './components/PWAComponents';
import { SplashScreen, WelcomeOnboardingScreen } from './screens/SplashAndWelcomeScreens';
import { LoginScreen, RegistrationScreen, RoleSelectionScreen } from './screens/AuthScreens';
import { MainDashboardScreen } from './screens/MainDashboardScreen';
import { PatientDashboardScreen } from './screens/PatientDashboardScreen';
import { DonorDashboardScreen } from './screens/DonorDashboardScreen';
import { HospitalDashboardScreen, HospitalVerificationScreen } from './screens/HospitalScreens';
import { EmergencyRequestScreen } from './screens/EmergencyRequestScreen';
import {
  BloodGroupSearchScreen,
  DonorProfileScreen,
  InteractiveMapScreen,
  NearbyDonorsScreen,
} from './screens/DonorDiscoveryScreens';
import {
  DonationHistoryScreen,
  NotificationsScreen,
  RequestDetailsScreen,
  RequestTrackingScreen,
} from './screens/RequestAndHistoryScreens';
import {
  HelpSupportScreen,
  PrivacyConsentScreen,
  UserProfileScreen,
} from './screens/ProfilePrivacySupportScreens';
import { AdminAnalyticsScreen, AdminDashboardScreen } from './screens/AdminScreens';
import { AIStudioHubScreen } from './screens/AIStudioHubScreen';

const ALL_ROUTES: ScreenRoute[] = [
  'splash',
  'welcome',
  'login',
  'register',
  'role-select',
  'dashboard',
  'patient-dashboard',
  'donor-dashboard',
  'hospital-dashboard',
  'emergency-request',
  'blood-search',
  'nearby-donors',
  'interactive-map',
  'donor-profile',
  'request-details',
  'notifications',
  'request-tracking',
  'donation-history',
  'hospital-verification',
  'profile',
  'privacy-consent',
  'admin-dashboard',
  'admin-analytics',
  'help-support',
  'ai-hub',
];

const PUBLIC_STANDALONE_ROUTES = new Set<ScreenRoute>(['splash', 'welcome', 'login', 'register']);

function parseHashRoute(): ScreenRoute {
  const raw = window.location.hash
    .replace(/^#\/?/, '')
    .split('?')[0]
    .replace(/\/+$/, '')
    .trim() as ScreenRoute;
  if (ALL_ROUTES.includes(raw)) {
    return raw;
  }
  return 'splash';
}

const LifeLinkRouter: React.FC = () => {
  const { firebaseUser, authReady, profileLoading, profile, hospitalProfile, isAdmin } = useAuth();
  const [route, setRoute] = useState<ScreenRoute>(parseHashRoute);
  const [selectedDonor, setSelectedDonor] = useState<DonorProfile | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<BloodRequest | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerMode, setAiDrawerMode] = useState<'request_guide' | 'support' | 'translate'>('support');

  const navigate = useCallback((nextRoute: ScreenRoute) => {
    setRoute(nextRoute);
    window.location.hash = `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!firebaseUser) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const items = await listMyNotifications(firebaseUser.uid);
      setUnreadNotifications(items.filter((n) => !n.read).length);
    } catch {
      setUnreadNotifications(0);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void refreshUnread();
  }, [refreshUnread]);

  // Auth guard for protected workspace screens (wait until profileLoading settles)
  useEffect(() => {
    if (!authReady || profileLoading) return;
    if (!firebaseUser && !PUBLIC_STANDALONE_ROUTES.has(route) && route !== 'help-support') {
      navigate('login');
      return;
    }
    if (firebaseUser && !firebaseUser.emailVerified && !PUBLIC_STANDALONE_ROUTES.has(route) && route !== 'help-support') {
      navigate('login');
      return;
    }
    if (firebaseUser && !profile && !PUBLIC_STANDALONE_ROUTES.has(route) && route !== 'help-support') {
      navigate('register');
    }
  }, [authReady, profileLoading, firebaseUser, profile, route, navigate]);

  const openAI = useCallback((mode: 'request_guide' | 'support' | 'translate' = 'support') => {
    setAiDrawerMode(mode);
    setAiDrawerOpen(true);
  }, []);

  const handleSelectDonor = useCallback(
    (donor: DonorProfile) => {
      setSelectedDonor(donor);
      navigate('donor-profile');
    },
    [navigate]
  );

  const handleSelectRequest = useCallback(
    (req: BloodRequest) => {
      setSelectedRequest(req);
      navigate('request-details');
    },
    [navigate]
  );

  const renderStandalone = () => {
    if (route === 'splash') {
      return (
        <SplashScreen
          onContinue={() => {
            if (firebaseUser && firebaseUser.emailVerified && profile) {
              navigate(getRoleDashboardRoute(profile, hospitalProfile, isAdmin));
            } else {
              navigate('welcome');
            }
          }}
        />
      );
    }
    if (route === 'welcome') {
      return (
        <WelcomeOnboardingScreen
          onNavigate={navigate}
          isSignedIn={Boolean(firebaseUser && firebaseUser.emailVerified)}
          dashboardRoute={getRoleDashboardRoute(profile, hospitalProfile, isAdmin)}
        />
      );
    }
    if (route === 'login') {
      return <LoginScreen onNavigate={navigate} />;
    }
    if (route === 'register') {
      return <RegistrationScreen onNavigate={navigate} />;
    }
    return null;
  };

  if (PUBLIC_STANDALONE_ROUTES.has(route)) {
    return (
      <>
        {renderStandalone()}
        <OfflineIndicator />
      </>
    );
  }

  const renderWorkspaceScreen = () => {
    switch (route) {
      case 'role-select':
        return <RoleSelectionScreen onNavigate={navigate} />;
      case 'dashboard':
        return <MainDashboardScreen onNavigate={navigate} onSelectRequest={handleSelectRequest} />;
      case 'patient-dashboard':
        return <PatientDashboardScreen onNavigate={navigate} onSelectRequest={handleSelectRequest} />;
      case 'donor-dashboard':
        return <DonorDashboardScreen onNavigate={navigate} onSelectRequest={handleSelectRequest} />;
      case 'hospital-dashboard':
        return <HospitalDashboardScreen onNavigate={navigate} onSelectRequest={handleSelectRequest} />;
      case 'hospital-verification':
        return <HospitalVerificationScreen onNavigate={navigate} />;
      case 'emergency-request':
        return <EmergencyRequestScreen onNavigate={navigate} onOpenAI={openAI} />;
      case 'blood-search':
        return <BloodGroupSearchScreen onNavigate={navigate} onSelectDonor={handleSelectDonor} />;
      case 'nearby-donors':
        return <NearbyDonorsScreen onNavigate={navigate} onSelectDonor={handleSelectDonor} />;
      case 'interactive-map':
        return <InteractiveMapScreen onSelectDonor={handleSelectDonor} />;
      case 'donor-profile':
        return <DonorProfileScreen donor={selectedDonor} onNavigate={navigate} />;
      case 'request-details':
        return <RequestDetailsScreen request={selectedRequest} onNavigate={navigate} />;
      case 'notifications':
        return <NotificationsScreen onRefreshUnread={refreshUnread} />;
      case 'request-tracking':
        return <RequestTrackingScreen onSelectRequest={handleSelectRequest} />;
      case 'donation-history':
        return <DonationHistoryScreen onNavigate={navigate} />;
      case 'profile':
        return <UserProfileScreen onNavigate={navigate} />;
      case 'privacy-consent':
        return <PrivacyConsentScreen onNavigate={navigate} />;
      case 'admin-dashboard':
        return <AdminDashboardScreen />;
      case 'admin-analytics':
        return <AdminAnalyticsScreen />;
      case 'help-support':
        return <HelpSupportScreen onOpenAI={openAI} />;
      case 'ai-hub':
        return <AIStudioHubScreen onNavigate={navigate} onSelectDonor={handleSelectDonor} />;
      default:
        return <MainDashboardScreen onNavigate={navigate} onSelectRequest={handleSelectRequest} />;
    }
  };

  return (
    <>
      <AppShell
        currentRoute={route}
        onNavigate={navigate}
        unreadNotifications={unreadNotifications}
        gmpQuotaExceeded={gmpQuotaExceeded}
        onOpenAI={openAI}
      >
        {!authReady || profileLoading ? (
          <div className="py-12 text-center text-sm text-[#94A3B8]">
            Initializing secure LIFE LINK AI workspace...
          </div>
        ) : (
          renderWorkspaceScreen()
        )}
      </AppShell>
      <AIAssistantDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        defaultMode={aiDrawerMode}
        onOpenAIHub={() => navigate('ai-hub')}
      />
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <LifeLinkRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
