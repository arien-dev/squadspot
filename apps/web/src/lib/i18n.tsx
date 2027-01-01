import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Language = 'de' | 'en';

const STORAGE_KEY = 'squadspot-lang';

const de = {
  loadingAuth: 'Anmeldung wird geladen',
  themeToDark: 'Zu dunklem Design wechseln',
  themeToLight: 'Zu hellem Design wechseln',
  langToggleLabel: 'Sprache',
  langGerman: 'Deutsch',
  langEnglish: 'English',
  footerImpressum: 'Impressum',
  footerPrivacy: 'Datenschutz',
  footerLegalNav: 'Rechtliches',

  authHeroLine1: 'Wo ist',
  authHeroLine2: 'dein Squad?',
  authLead: 'Live-Standorte für deine Leute. Präzise, pausierbar und ohne Lärm.',
  tabLogin: 'Anmelden',
  tabRegister: 'Registrieren',
  authModesAria: 'Anmeldemodus',
  displayNameLabel: 'Anzeigename',
  displayNamePlaceholder: 'Wie sollen dich deine Leute sehen?',
  emailLabel: 'E-Mail',
  emailPlaceholder: 'du@example.com',
  passwordLabel: 'Passwort',
  passwordLabelMin: 'Passwort (mind. 8 Zeichen)',
  googleButton: 'Mit Google anmelden',
  authDivider: 'oder mit E-Mail',
  submitLogin: 'Anmelden',
  submitRegister: 'Konto erstellen',
  busy: 'Bitte warten…',
  forgotPassword: 'Passwort vergessen?',
  authNote:
    'Dein Standort wird nur mit deinen Squads geteilt. Pausieren stoppt das Teilen sofort. Ohne Update verschwindet dein Standort nach 24 Stunden. Standort teilen geht in der Android- und iOS-App – oder einmalig im Browser.',
  errInvalidEmail: 'Bitte gib eine gültige E-Mail-Adresse ein.',
  errNameMin2: 'Der Anzeigename braucht mindestens 2 Zeichen.',
  errPasswordMin8: 'Das Passwort braucht mindestens 8 Zeichen.',
  errPasswordMissing: 'Bitte gib dein Passwort ein.',
  errEmailFirst: 'Gib zuerst deine E-Mail-Adresse ein.',
  infoResetSent: 'Wenn die Adresse existiert, ist eine Mail zum Zurücksetzen unterwegs.',

  resetHero1: 'Neues',
  resetHero2: 'Passwort.',
  resetLead: 'Wähle ein neues Passwort für dein SquadSpot-Konto.',
  newPasswordLabelMin: 'Neues Passwort (mind. 8 Zeichen)',
  repeatPasswordLabel: 'Passwort wiederholen',
  resetSave: 'Passwort speichern',
  resetCancel: 'Abbrechen',
  resetNote:
    'Tipp: Der Link aus der E-Mail ist nur begrenzt gültig. Falls er abgelaufen ist, fordere auf der Anmeldeseite einfach eine neue E-Mail an.',
  errPasswordRepeat: 'Die Passwörter stimmen nicht überein.',

  configEyebrow: 'WEB-APP · EINRICHTUNG',
  configTitle1: 'Noch nicht mit',
  configTitle2: 'Supabase verbunden.',
  configLead:
    'Die Web-App braucht zwei Werte aus deinem kostenlosen Supabase-Projekt. Keine Kreditkarte nötig.',
  configNote: 'Die vollständige Anleitung steht in docs/SUPABASE_SETUP.md.',

  headerSettings: 'Einstellungen',
  headerSignOut: 'Abmelden',
  headerSigningOut: 'Wird abgemeldet…',
  loadingProfile: 'Profil wird geladen…',
  preparingProfile: 'Profil wird vorbereitet…',

  settingsTitle: 'Einstellungen',
  settingsSubtitle: 'Profil, Design und Konto.',
  close: 'Schließen',
  profileSection: 'PROFIL',
  saveName: 'Namen speichern',
  saving: 'Speichert…',
  nameSaved: 'Anzeigename gespeichert.',
  appearanceSection: 'DARSTELLUNG',
  languageLabel: 'Sprache',
  themeLabel: 'Design',
  themeLight: 'Hell',
  themeDark: 'Dunkel',
  accountSection: 'KONTO',
  deleteAccount: 'Konto löschen',
  deleteTitle: 'Konto löschen?',
  deleteWarningPassword:
    'Dein Profil, dein Standort und deine Squad-Mitgliedschaften werden dauerhaft gelöscht. Bei Squads mit weiteren Mitgliedern geht die Owner-Rolle über. Das kann nicht rückgängig gemacht werden.',
  deleteWarningOAuth:
    'Dein Google-Konto wird von SquadSpot getrennt. Dein Profil, dein Standort und deine Squad-Mitgliedschaften werden dauerhaft gelöscht. Das kann nicht rückgängig gemacht werden.',
  deletePasswordLabel: 'Passwort bestätigen',
  deleteConfirmHint: 'Tippe DELETE, um zu bestätigen:',
  deleteConfirmWord: 'DELETE',
  deleteConfirm: 'Endgültig löschen',
  deleting: 'Löscht …',
  deleteCancel: 'Abbrechen',
  deleteWrongWord: 'Bitte tippe DELETE, um zu bestätigen.',
  madeWith: 'Made with <3 by arien-dev',

  browserShareTitle: 'Ohne App unterwegs?',
  browserShareText:
    'Du kannst deinen Standort einmalig im Browser teilen. Er ist für deine Squads eine Stunde sichtbar und verschwindet danach automatisch.',
  browserShareButton: 'Standort einmalig teilen',
  browserShareBusy: 'Standort wird ermittelt…',
  browserShareDone:
    'Standort einmalig im Browser geteilt. Er verschwindet nach einer Stunde automatisch.',
  browserShareDenied:
    'Standortfreigabe wurde abgelehnt. Erlaube den Standortzugriff im Browser und versuche es erneut.',
  browserShareUnsupported: 'Dein Browser unterstützt keine Standortfreigabe.',
  browserShareNoSquad: 'Tritt zuerst einem Squad bei, um deinen Standort zu teilen.',
  browserShareFailed: 'Standort konnte nicht geteilt werden. Bitte versuche es erneut.',
  browserShareUnavailable: 'Die Standortfreigabe ist nur über eine sichere HTTPS-Verbindung möglich.',

  noSquadEyebrow: 'KEIN SQUAD',
  noSquadTitle: 'Du bist noch in keinem Squad.',
  noSquadHint:
    'Erstelle einen Squad oder tritt mit einem 6-stelligen Invite-Code bei. Danach siehst du eure Standorte hier.',
  yourSquadsEyebrow: 'DEINE SQUADS',
  selectedSquadEyebrow: 'AUSGEWÄHLTER SQUAD',
  inviteCodeLabel: 'Invite-Code',
  copyCode: 'Code kopieren',
  copied: 'Kopiert',
  inviteHint: 'Freunde treten mit diesem Code in der App oder im Browser bei.',
  memberOne: 'Mitglied',
  memberMany: 'Mitglieder',
  liveLabel: 'live',
  membersEyebrow: 'MITGLIEDER',
  noMembers: 'Noch keine Mitglieder sichtbar. Sobald jemand beitritt, erscheint die Person hier.',
  youSuffix: ' · Du',
  you: 'Du',
  statusSr: 'Status',
  noLocation: 'Kein Standort',
  sharingPaused: 'Teilen pausiert',
  onceSharedBy: 'Einmalig im Browser geteilt von {name}',
  renameButton: 'Umbenennen',
  renameLabel: 'Neuer Squad-Name',
  renameSave: 'Speichern',
  renameCancel: 'Abbrechen',
  renameSuccess: 'Squad umbenannt.',
  leaveButton: 'Squad verlassen',
  leaveConfirm: 'Squad „{name}“ wirklich verlassen?',
  leaveSuccess: 'Du hast den Squad verlassen.',
  actionsEyebrow: 'SQUAD ERSTELLEN ODER BEITRETEN',
  createTitle: 'Neuen Squad erstellen',
  createHint: 'Du bekommst einen 6-stelligen Invite-Code. Freunde treten damit bei.',
  squadNameLabel: 'Squad-Name',
  squadNamePlaceholder: 'z. B. Freitagsrunde',
  createButton: 'Squad erstellen',
  creating: 'Wird erstellt…',
  joinTitle: 'Mit Code beitreten',
  joinButton: 'Beitreten',
  joining: 'Wird beigetreten…',
  infoSquadCreated: 'Squad „{name}“ erstellt. Teile den Code {code}.',
  infoSquadJoined: 'Du bist Squad „{name}“ beigetreten.',
  errSquadNameRequired: 'Gib deinem Squad einen Namen.',
  squadsAria: 'Deine Squads',
  membersAria: 'Mitglieder',
  actionsAria: 'Squad erstellen oder beitreten',
  noSquadAria: 'Kein Squad',
  squadFallback: 'Squad',

  mapAria: 'Karte',
  mapWebView: 'Web-Ansicht',
  mapNote: 'Live-Standorte deines Squads',
  mapNoSquadTitle: 'Noch kein Squad.',
  mapNoSquadHint:
    'Erstelle einen Squad oder tritt mit einem Invite-Code bei. Sobald Mitglieder ihren Standort teilen, siehst du sie hier.',
  mapNoLocationsTitle: 'Noch keine Standorte sichtbar.',
  mapNoLocationsHint:
    'Sobald Mitglieder in der App oder einmalig im Browser ihren Standort teilen, erscheinen sie hier. Pausierte Mitglieder werden nicht angezeigt.',
  osmAttribution: 'OpenStreetMap-Mitwirkende',

  backToApp: 'Zurück zur App',
} as const;

export type MessageKey = keyof typeof de;

const en: Record<MessageKey, string> = {
  loadingAuth: 'Loading sign-in',
  themeToDark: 'Switch to dark theme',
  themeToLight: 'Switch to light theme',
  langToggleLabel: 'Language',
  langGerman: 'Deutsch',
  langEnglish: 'English',
  footerImpressum: 'Legal notice',
  footerPrivacy: 'Privacy',
  footerLegalNav: 'Legal',

  authHeroLine1: 'Where is',
  authHeroLine2: 'your squad?',
  authLead: 'Live locations for your people. Precise, pausable and quiet.',
  tabLogin: 'Sign in',
  tabRegister: 'Sign up',
  authModesAria: 'Sign-in mode',
  displayNameLabel: 'Display name',
  displayNamePlaceholder: 'How should your people see you?',
  emailLabel: 'Email',
  emailPlaceholder: 'you@example.com',
  passwordLabel: 'Password',
  passwordLabelMin: 'Password (at least 8 characters)',
  googleButton: 'Continue with Google',
  authDivider: 'or with email',
  submitLogin: 'Sign in',
  submitRegister: 'Create account',
  busy: 'Please wait…',
  forgotPassword: 'Forgot password?',
  authNote:
    'Your location is shared only with your squads. Pausing stops sharing immediately. Without an update your location disappears after 24 hours. You can share from the Android and iOS app – or once in the browser.',
  errInvalidEmail: 'Please enter a valid email address.',
  errNameMin2: 'The display name needs at least 2 characters.',
  errPasswordMin8: 'The password needs at least 8 characters.',
  errPasswordMissing: 'Please enter your password.',
  errEmailFirst: 'Enter your email address first.',
  infoResetSent: 'If the address exists, a reset email is on its way.',

  resetHero1: 'New',
  resetHero2: 'password.',
  resetLead: 'Choose a new password for your SquadSpot account.',
  newPasswordLabelMin: 'New password (at least 8 characters)',
  repeatPasswordLabel: 'Repeat password',
  resetSave: 'Save password',
  resetCancel: 'Cancel',
  resetNote:
    'Tip: The email link is valid for a limited time only. If it expired, request a new email on the sign-in page.',
  errPasswordRepeat: 'The passwords do not match.',

  configEyebrow: 'WEB APP · SETUP',
  configTitle1: 'Not connected',
  configTitle2: 'to Supabase yet.',
  configLead:
    'The web app needs two values from your free Supabase project. No credit card needed.',
  configNote: 'The full guide is in docs/SUPABASE_SETUP.md.',

  headerSettings: 'Settings',
  headerSignOut: 'Sign out',
  headerSigningOut: 'Signing out…',
  loadingProfile: 'Loading profile…',
  preparingProfile: 'Preparing profile…',

  settingsTitle: 'Settings',
  settingsSubtitle: 'Profile, theme and account.',
  close: 'Close',
  profileSection: 'PROFILE',
  saveName: 'Save name',
  saving: 'Saving…',
  nameSaved: 'Display name saved.',
  appearanceSection: 'APPEARANCE',
  languageLabel: 'Language',
  themeLabel: 'Theme',
  themeLight: 'Light',
  themeDark: 'Dark',
  accountSection: 'ACCOUNT',
  deleteAccount: 'Delete account',
  deleteTitle: 'Delete account?',
  deleteWarningPassword:
    'Your profile, your location and your squad memberships will be deleted permanently. In squads with other members the owner role passes on. This cannot be undone.',
  deleteWarningOAuth:
    'Your Google account will be disconnected from SquadSpot. Your profile, your location and your squad memberships will be deleted permanently. This cannot be undone.',
  deletePasswordLabel: 'Confirm password',
  deleteConfirmHint: 'Type DELETE to confirm:',
  deleteConfirmWord: 'DELETE',
  deleteConfirm: 'Delete permanently',
  deleting: 'Deleting…',
  deleteCancel: 'Cancel',
  deleteWrongWord: 'Please type DELETE to confirm.',
  madeWith: 'Made with <3 by arien-dev',

  browserShareTitle: 'No app at hand?',
  browserShareText:
    'You can share your location once in the browser. It stays visible to your squads for one hour and then disappears automatically.',
  browserShareButton: 'Share location once',
  browserShareBusy: 'Getting your location…',
  browserShareDone: 'Location shared once in the browser. It disappears automatically after one hour.',
  browserShareDenied:
    'Location access was denied. Allow location access in your browser and try again.',
  browserShareUnsupported: 'Your browser does not support location sharing.',
  browserShareNoSquad: 'Join a squad first to share your location.',
  browserShareFailed: 'Could not share the location. Please try again.',
  browserShareUnavailable: 'Location sharing only works over a secure HTTPS connection.',

  noSquadEyebrow: 'NO SQUAD',
  noSquadTitle: 'You are not in a squad yet.',
  noSquadHint:
    'Create a squad or join with a 6-character invite code. Then you will see your locations here.',
  yourSquadsEyebrow: 'YOUR SQUADS',
  selectedSquadEyebrow: 'SELECTED SQUAD',
  inviteCodeLabel: 'Invite code',
  copyCode: 'Copy code',
  copied: 'Copied',
  inviteHint: 'Friends join with this code in the app or in the browser.',
  memberOne: 'member',
  memberMany: 'members',
  liveLabel: 'live',
  membersEyebrow: 'MEMBERS',
  noMembers: 'No members visible yet. As soon as someone joins, they appear here.',
  youSuffix: ' · you',
  you: 'You',
  statusSr: 'Status',
  noLocation: 'No location',
  sharingPaused: 'Sharing paused',
  onceSharedBy: 'Shared once in the browser by {name}',
  renameButton: 'Rename',
  renameLabel: 'New squad name',
  renameSave: 'Save',
  renameCancel: 'Cancel',
  renameSuccess: 'Squad renamed.',
  leaveButton: 'Leave squad',
  leaveConfirm: 'Really leave the squad “{name}”?',
  leaveSuccess: 'You left the squad.',
  actionsEyebrow: 'CREATE OR JOIN A SQUAD',
  createTitle: 'Create a new squad',
  createHint: 'You get a 6-character invite code. Friends join with it.',
  squadNameLabel: 'Squad name',
  squadNamePlaceholder: 'e.g. Friday crew',
  createButton: 'Create squad',
  creating: 'Creating…',
  joinTitle: 'Join with code',
  joinButton: 'Join',
  joining: 'Joining…',
  infoSquadCreated: 'Squad “{name}” created. Share the code {code}.',
  infoSquadJoined: 'You joined the squad “{name}”.',
  errSquadNameRequired: 'Give your squad a name.',
  squadsAria: 'Your squads',
  membersAria: 'Members',
  actionsAria: 'Create or join a squad',
  noSquadAria: 'No squad',
  squadFallback: 'Squad',

  mapAria: 'Map',
  mapWebView: 'Web view',
  mapNote: 'Live locations of your squad',
  mapNoSquadTitle: 'No squad yet.',
  mapNoSquadHint:
    'Create a squad or join with an invite code. As soon as members share their location, you see them here.',
  mapNoLocationsTitle: 'No locations visible yet.',
  mapNoLocationsHint:
    'As soon as members share their location in the app or once in the browser, they appear here. Paused members are not shown.',
  osmAttribution: 'OpenStreetMap contributors',

  backToApp: 'Back to the app',
};

export const messages: Record<Language, Record<MessageKey, string>> = { de, en };

export function translate(lang: Language, key: MessageKey, vars?: Record<string, string>): string {
  let text = messages[lang][key];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, value);
    }
  }
  return text;
}

function detectLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // Storage may be unavailable (private mode, blocked cookies).
  }
  const browser = (navigator.language || 'de').toLowerCase();
  return browser.startsWith('de') ? 'de' : 'en';
}

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: MessageKey, vars?: Record<string, string>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(detectLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nContextValue>(() => {
    return {
      lang,
      setLang: (next) => {
        setLangState(next);
        try {
          window.localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // Ignore storage failures; the language still changes for this session.
        }
      },
      t: (key, vars) => translate(lang, key, vars),
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside LanguageProvider');
  return value;
}
