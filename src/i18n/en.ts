export const en = {
  appName: 'Margdarshan',
  tagline: 'Your world. Your way. Your journey.',
  devModeNotice:
    'Development Mode (Phase 1): Local storage & sample data active until AWS & API keys are connected.',
  auth: {
    loginTitle: 'Welcome back',
    loginSubtitle: 'Sign in to access your personalized travel profile.',
    signupTitle: 'Create your account',
    signupSubtitle: 'Set up your personal profile once for every journey.',
    forgotTitle: 'Reset password',
    forgotSubtitle: 'Enter your account email to receive reset instructions.',
    emailLabel: 'Email address',
    passwordLabel: 'Password',
    signIn: 'Sign in',
    signUp: 'Create account',
    forgotPassword: 'Forgot password?',
    sendReset: 'Send reset code',
    noAccount: 'New to Margdarshan? Create an account',
    haveAccount: 'Already have an account? Sign in',
    logout: 'Sign out',
  },
  home: {
    greeting: 'Where would you like to go?',
    searchPlaceholder: 'Search destination (station, hospital, market...)',
    planJourney: 'Plan a Journey',
    planJourneySub: 'Routes matched to your mobility & comfort',
    myAssistant: 'My Assistant',
    myAssistantSub: 'Voice & text guidance for your trip',
    myProfile: 'My Profile',
    myProfileSub: 'Mobility, interface & emergency details',
    myReports: 'My Reports',
    myReportsSub: 'Report obstacles & check community status',
    recentDestinations: 'Recent destinations',
    noRecent: 'Your recent destinations will appear here after your first trip.',
  },
  onboarding: {
    personalTitle: 'Personal Information',
    accessibilityTitle: 'Accessibility Requirements',
    accessibilityPrompt:
      'Do you have any specific accessibility, communication or mobility requirements that we should consider while planning your journeys?',
    emergencyTitle: 'Emergency Contacts',
    emergencyDisclaimer:
      'Emergency contact details are stored securely in your profile only. Automatic emergency alerts are not part of this version.',
    mobilityTitle: 'Mobility Assessment',
    mobilityDisclaimer:
      'These preferences tailor your route ranking and walking comfort. They are not medical diagnoses.',
    interfaceTitle: 'Interface & Communication',
    reviewTitle: 'Review Your Profile',
    saveProfile: 'Save Personalized Profile',
    skip: 'Skip for now',
    next: 'Continue',
    back: 'Back',
  },
};

export type TranslationDictionary = typeof en;
