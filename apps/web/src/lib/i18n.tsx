import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

export type Lang = 'de' | 'en';

const de = {
  'controls.language': 'Sprache',
  'controls.theme': 'Design',
  'controls.light': 'Hell',
  'controls.dark': 'Dunkel',
  'controls.system': 'System',

  'nav.settings': 'Einstellungen',
  'nav.backToMap': 'Zurück zur Karte',
  'nav.backHome': 'Zur Startseite',

  'footer.imprint': 'Impressum',
  'footer.privacy': 'Datenschutz',
  'footer.made': 'Made with <3 by arien-dev',

  'auth.title1': 'Wo ist',
  'auth.title2': 'dein Squad?',
  'auth.lead': 'Live-Standorte für deine Leute. Präzise, pausierbar und ohne Lärm.',
  'auth.tabLogin': 'Anmelden',
  'auth.tabRegister': 'Registrieren',
  'auth.nameLabel': 'Anzeigename',
  'auth.namePlaceholder': 'Wie sollen dich deine Leute sehen?',
  'auth.emailLabel': 'E-Mail',
  'auth.emailPlaceholder': 'du@example.com',
  'auth.passwordLabel': 'Passwort',
  'auth.passwordRegisterLabel': 'Passwort (mind. 8 Zeichen)',
  'auth.waiting': 'Bitte warten…',
  'auth.submitLogin': 'Anmelden',
  'auth.submitRegister': 'Konto erstellen',
  'auth.forgot': 'Passwort vergessen?',
  'auth.or': 'oder',
  'auth.google': 'Mit Google anmelden',
  'auth.note':
    'Dein Standort wird nur mit deinen Squads geteilt. Pausieren stoppt das Teilen sofort. Ohne Update verschwindet dein Standort nach 24 Stunden. In der Web-App kannst du deinen Standort einmalig im Browser teilen – oder die Android- und iOS-App für Live-Teilen nutzen.',
  'auth.loading': 'Anmeldung wird geladen',
  'auth.resetTitle1': 'Neues',
  'auth.resetTitle2': 'Passwort.',
  'auth.resetLead': 'Wähle ein neues Passwort für dein SquadSpot-Konto.',
  'auth.newPasswordLabel': 'Neues Passwort (mind. 8 Zeichen)',
  'auth.repeatPasswordLabel': 'Passwort wiederholen',
  'auth.savePassword': 'Passwort speichern',
  'auth.cancel': 'Abbrechen',
  'auth.resetNote':
    'Tipp: Der Link aus der E-Mail ist nur begrenzt gültig. Falls er abgelaufen ist, fordere auf der Anmeldeseite einfach eine neue E-Mail an.',
  'auth.errEmail': 'Bitte gib eine gültige E-Mail-Adresse ein.',
  'auth.errName': 'Der Anzeigename braucht mindestens 2 Zeichen.',
  'auth.errPasswordLength': 'Das Passwort braucht mindestens 8 Zeichen.',
  'auth.errPasswordEmpty': 'Bitte gib dein Passwort ein.',
  'auth.errEmailFirst': 'Gib zuerst deine E-Mail-Adresse ein.',
  'auth.resetInfo': 'Wenn die Adresse existiert, ist eine Mail zum Zurücksetzen unterwegs.',
  'auth.errPasswordMismatch': 'Die Passwörter stimmen nicht überein.',
  'err.inviteCode': 'Der Invite-Code besteht aus genau 6 Zeichen (A–Z, 0–9).',
  'err.profileLoad': 'Dein Profil konnte nicht geladen werden. Bitte melde dich neu an.',

  'dash.signOut': 'Abmelden',
  'dash.signingOut': 'Wird abgemeldet…',
  'dash.loadingProfile': 'Profil wird geladen…',
  'dash.preparingProfile': 'Profil wird vorbereitet…',

  'squad.noteTitle': 'Standort teilen',
  'squad.noteBody':
    'Für Live-Teilen öffne SquadSpot auf deinem Smartphone. Ohne App kannst du deinen Standort unten einmalig über den Browser teilen.',
  'squad.noSquadEyebrow': 'KEIN SQUAD',
  'squad.noSquadTitle': 'Du bist noch in keinem Squad.',
  'squad.noSquadHint':
    'Erstelle einen Squad oder tritt mit einem 6-stelligen Invite-Code bei. Danach kannst du deinen Standort in der App oder einmalig im Browser teilen.',
  'squad.yourSquads': 'DEINE SQUADS',
  'squad.selected': 'AUSGEWÄHLTER SQUAD',
  'squad.inviteCode': 'Invite-Code',
  'squad.copy': 'Code kopieren',
  'squad.copied': 'Kopiert',
  'squad.hint': 'Freunde treten mit diesem Code in der App oder im Web bei.',
  'squad.member': 'Mitglied',
  'squad.members': 'Mitglieder',
  'squad.live': 'live',
  'squad.leave': 'Squad verlassen',
  'squad.leaveBusy': 'Wird verlassen…',
  'squad.leaveConfirm': 'Wirklich verlassen?',
  'squad.leaveCancel': 'Abbrechen',
  'squad.leaveDone': 'Du hast den Squad verlassen.',
  'squad.rename': 'Umbenennen',
  'squad.renamePlaceholder': 'Neuer Squad-Name',
  'squad.renameSave': 'Speichern',
  'squad.renameBusy': 'Wird gespeichert…',
  'squad.renamed': 'Squad umbenannt.',
  'members.title': 'MITGLIEDER',
  'members.empty': 'Noch keine Mitglieder sichtbar. Sobald jemand beitritt, erscheint die Person hier.',
  'members.you': 'Du',
  'members.paused': 'Teilen pausiert',
  'members.noLocation': 'Kein Standort',
  'members.status': 'Status',
  'members.self': 'Du',
  'members.sharedOnceBy': 'Einmalig im Browser geteilt von {name}',

  'forms.title': 'SQUAD ERSTELLEN ODER BEITRETEN',
  'forms.createTitle': 'Neuen Squad erstellen',
  'forms.createHint':
    'Du bekommst einen 6-stelligen Invite-Code. Freunde treten damit in der App oder im Web bei.',
  'forms.nameLabel': 'Squad-Name',
  'forms.namePlaceholder': 'z. B. Freitagsrunde',
  'forms.create': 'Squad erstellen',
  'forms.creating': 'Wird erstellt…',
  'forms.nameRequired': 'Gib deinem Squad einen Namen.',
  'forms.created': 'Squad „{name}“ erstellt. Teile den Code {code}.',
  'forms.joinTitle': 'Mit Code beitreten',
  'forms.joinLabel': 'Invite-Code',
  'forms.join': 'Beitreten',
  'forms.joining': 'Wird beigetreten…',
  'forms.joined': 'Du bist Squad „{name}“ beigetreten.',

  'once.title': 'Einmalig im Browser teilen',
  'once.hint':
    'Kein App installiert? Der Browser fragt einmal nach deinem Standort und sendet ihn an deine Squads. Es ist ein einzelner Standort, kein dauerhaftes Tracking.',
  'once.button': 'Standort einmalig teilen',
  'once.locating': 'Standort wird ermittelt…',
  'once.success': 'Dein Standort wurde einmalig geteilt.',
  'once.unsupported': 'Dieser Browser unterstützt keine Standortabfrage.',
  'once.denied': 'Standortzugriff wurde abgelehnt. Erlaube den Zugriff in den Browser-Einstellungen.',
  'once.unavailable': 'Dein Standort ist gerade nicht verfügbar. Versuche es erneut.',
  'once.noSquad': 'Tritt zuerst einem Squad bei, um deinen Standort zu teilen.',

  'map.aria': 'Karte',
  'map.webView': 'Web-Ansicht',
  'map.member': 'Mitglied',
  'map.members': 'Mitglieder',
  'map.live': 'live',
  'map.shareOnlyApp': 'Live-Teilen in der App · einmalig im Browser',
  'map.sharedOnce': 'Einmalig im Browser geteilt von {names}',
  'map.noSquadEyebrow': 'KARTE',
  'map.noSquadTitle': 'Noch kein Squad.',
  'map.noSquadHint':
    'Erstelle einen Squad oder tritt mit einem Invite-Code bei. Sobald Mitglieder ihren Standort teilen, siehst du sie hier.',
  'map.noLocationsTitle': 'Noch keine Standorte sichtbar.',
  'map.noLocationsHint':
    'Sobald Mitglieder in der SquadSpot-App oder einmalig im Browser ihren Standort teilen, erscheinen sie hier. Pausierte Mitglieder werden nicht angezeigt.',
  'map.attribution': 'OpenStreetMap-Mitwirkende',

  'settings.title': 'Einstellungen',
  'settings.subtitle': 'Profil, Sicherheit, Design und Rechtliches.',
  'settings.back': 'Zurück zur Karte',
  'settings.languageTitle': 'Sprache',
  'settings.languageHint': 'Sprache der Web-App.',
  'settings.themeTitle': 'Design',
  'settings.themeHint': 'Hell, dunkel oder wie dein System.',
  'settings.profileTitle': 'Profil',
  'settings.nameLabel': 'Anzeigename',
  'settings.namePlaceholder': 'Dein Name',
  'settings.save': 'Speichern',
  'settings.saving': 'Wird gespeichert…',
  'settings.nameSaved': 'Anzeigename gespeichert.',
  'settings.emailLabel': 'E-Mail',
  'settings.passwordTitle': 'Passwort',
  'settings.passwordHint': 'Neues Passwort für die Anmeldung mit E-Mail.',
  'settings.newPassword': 'Neues Passwort (mind. 8 Zeichen)',
  'settings.repeatPassword': 'Passwort wiederholen',
  'settings.passwordSave': 'Passwort ändern',
  'settings.passwordSaved': 'Passwort geändert.',
  'settings.accountTitle': 'Konto',
  'settings.signOut': 'Abmelden',
  'settings.dangerTitle': 'Konto löschen',
  'settings.dangerHint':
    'Dein Profil, dein Standort und deine Squad-Mitgliedschaften werden dauerhaft gelöscht. Bei Squads mit weiteren Mitgliedern geht die Owner-Rolle über. Das kann nicht rückgängig gemacht werden.',
  'settings.delete': 'Konto löschen',
  'settings.deleteConfirmHint': 'Tippe zur Bestätigung LÖSCHEN ein.',
  'settings.deleteConfirmLabel': 'Bestätigung',
  'settings.deleteFinal': 'Endgültig löschen',
  'settings.deleting': 'Wird gelöscht…',
  'settings.legalTitle': 'Rechtliches',
  'settings.legalHint': 'Impressum und Datenschutzerklärung.',
  'settings.aboutTitle': 'Über SquadSpot',
  'settings.made': 'Made with <3 by arien-dev',
  'settings.errName': 'Der Anzeigename muss zwischen 2 und 60 Zeichen lang sein.',
  'settings.errDeleteConfirm': 'Tippe LÖSCHEN ein, um das Konto zu löschen.',
  'settings.errPasswordLength': 'Das Passwort braucht mindestens 8 Zeichen.',
  'settings.errPasswordMismatch': 'Die Passwörter stimmen nicht überein.',
};

export type MessageKey = keyof typeof de;

const en: Record<MessageKey, string> = {
  'controls.language': 'Language',
  'controls.theme': 'Theme',
  'controls.light': 'Light',
  'controls.dark': 'Dark',
  'controls.system': 'System',

  'nav.settings': 'Settings',
  'nav.backToMap': 'Back to map',
  'nav.backHome': 'Back to home',

  'footer.imprint': 'Imprint',
  'footer.privacy': 'Privacy',
  'footer.made': 'Made with <3 by arien-dev',

  'auth.title1': 'Where is',
  'auth.title2': 'your squad?',
  'auth.lead': 'Live locations for your people. Precise, pausable and quiet.',
  'auth.tabLogin': 'Sign in',
  'auth.tabRegister': 'Sign up',
  'auth.nameLabel': 'Display name',
  'auth.namePlaceholder': 'How should your people see you?',
  'auth.emailLabel': 'E-mail',
  'auth.emailPlaceholder': 'you@example.com',
  'auth.passwordLabel': 'Password',
  'auth.passwordRegisterLabel': 'Password (at least 8 characters)',
  'auth.waiting': 'Please wait…',
  'auth.submitLogin': 'Sign in',
  'auth.submitRegister': 'Create account',
  'auth.forgot': 'Forgot password?',
  'auth.or': 'or',
  'auth.google': 'Continue with Google',
  'auth.note':
    'Your location is shared only with your squads. Pausing stops sharing immediately. Without an update your location disappears after 24 hours. In the web app you can share your location once from the browser – or use the Android and iOS app for live sharing.',
  'auth.loading': 'Loading sign-in',
  'auth.resetTitle1': 'New',
  'auth.resetTitle2': 'password.',
  'auth.resetLead': 'Choose a new password for your SquadSpot account.',
  'auth.newPasswordLabel': 'New password (at least 8 characters)',
  'auth.repeatPasswordLabel': 'Repeat password',
  'auth.savePassword': 'Save password',
  'auth.cancel': 'Cancel',
  'auth.resetNote':
    'Tip: the link in the e-mail is valid for a limited time. If it expired, request a new e-mail on the sign-in page.',
  'auth.errEmail': 'Please enter a valid e-mail address.',
  'auth.errName': 'The display name needs at least 2 characters.',
  'auth.errPasswordLength': 'The password needs at least 8 characters.',
  'auth.errPasswordEmpty': 'Please enter your password.',
  'auth.errEmailFirst': 'Enter your e-mail address first.',
  'auth.resetInfo': 'If the address exists, a reset e-mail is on its way.',
  'auth.errPasswordMismatch': 'The passwords do not match.',
  'err.inviteCode': 'The invite code has exactly 6 characters (A–Z, 0–9).',
  'err.profileLoad': 'Your profile could not be loaded. Please sign in again.',

  'dash.signOut': 'Sign out',
  'dash.signingOut': 'Signing out…',
  'dash.loadingProfile': 'Loading profile…',
  'dash.preparingProfile': 'Preparing profile…',

  'squad.noteTitle': 'Share location',
  'squad.noteBody':
    'For live sharing, open SquadSpot on your phone. Without the app you can share your location once from the browser below.',
  'squad.noSquadEyebrow': 'NO SQUAD',
  'squad.noSquadTitle': 'You are not in a squad yet.',
  'squad.noSquadHint':
    'Create a squad or join with a 6-character invite code. Then you can share your location in the app or once from the browser.',
  'squad.yourSquads': 'YOUR SQUADS',
  'squad.selected': 'SELECTED SQUAD',
  'squad.inviteCode': 'Invite code',
  'squad.copy': 'Copy code',
  'squad.copied': 'Copied',
  'squad.hint': 'Friends join with this code in the app or on the web.',
  'squad.member': 'member',
  'squad.members': 'members',
  'squad.live': 'live',
  'squad.leave': 'Leave squad',
  'squad.leaveBusy': 'Leaving…',
  'squad.leaveConfirm': 'Really leave?',
  'squad.leaveCancel': 'Cancel',
  'squad.leaveDone': 'You left the squad.',
  'squad.rename': 'Rename',
  'squad.renamePlaceholder': 'New squad name',
  'squad.renameSave': 'Save',
  'squad.renameBusy': 'Saving…',
  'squad.renamed': 'Squad renamed.',
  'members.title': 'MEMBERS',
  'members.empty': 'No members visible yet. As soon as someone joins, they appear here.',
  'members.you': 'You',
  'members.paused': 'Sharing paused',
  'members.noLocation': 'No location',
  'members.status': 'Status',
  'members.self': 'You',
  'members.sharedOnceBy': 'Shared once in the browser by {name}',

  'forms.title': 'CREATE OR JOIN A SQUAD',
  'forms.createTitle': 'Create a new squad',
  'forms.createHint':
    'You get a 6-character invite code. Friends join with it in the app or on the web.',
  'forms.nameLabel': 'Squad name',
  'forms.namePlaceholder': 'e.g. Friday crew',
  'forms.create': 'Create squad',
  'forms.creating': 'Creating…',
  'forms.nameRequired': 'Give your squad a name.',
  'forms.created': 'Squad “{name}” created. Share the code {code}.',
  'forms.joinTitle': 'Join with code',
  'forms.joinLabel': 'Invite code',
  'forms.join': 'Join',
  'forms.joining': 'Joining…',
  'forms.joined': 'You joined squad “{name}”.',

  'once.title': 'Share once in the browser',
  'once.hint':
    'No app installed? The browser asks once for your location and sends it to your squads. It is a single location, not continuous tracking.',
  'once.button': 'Share location once',
  'once.locating': 'Getting your location…',
  'once.success': 'Your location was shared once.',
  'once.unsupported': 'This browser does not support location access.',
  'once.denied': 'Location access was denied. Allow access in your browser settings.',
  'once.unavailable': 'Your location is not available right now. Try again.',
  'once.noSquad': 'Join a squad first to share your location.',

  'map.aria': 'Map',
  'map.webView': 'Web view',
  'map.member': 'member',
  'map.members': 'members',
  'map.live': 'live',
  'map.shareOnlyApp': 'Live sharing in the app · once in the browser',
  'map.sharedOnce': 'Shared once in the browser by {names}',
  'map.noSquadEyebrow': 'MAP',
  'map.noSquadTitle': 'No squad yet.',
  'map.noSquadHint':
    'Create a squad or join with an invite code. As soon as members share their location, you see them here.',
  'map.noLocationsTitle': 'No locations visible yet.',
  'map.noLocationsHint':
    'As soon as members share their location in the SquadSpot app or once in the browser, they appear here. Paused members are not shown.',
  'map.attribution': 'OpenStreetMap contributors',

  'settings.title': 'Settings',
  'settings.subtitle': 'Profile, security, theme and legal information.',
  'settings.back': 'Back to map',
  'settings.languageTitle': 'Language',
  'settings.languageHint': 'Language of the web app.',
  'settings.themeTitle': 'Theme',
  'settings.themeHint': 'Light, dark or match your system.',
  'settings.profileTitle': 'Profile',
  'settings.nameLabel': 'Display name',
  'settings.namePlaceholder': 'Your name',
  'settings.save': 'Save',
  'settings.saving': 'Saving…',
  'settings.nameSaved': 'Display name saved.',
  'settings.emailLabel': 'E-mail',
  'settings.passwordTitle': 'Password',
  'settings.passwordHint': 'New password for signing in with e-mail.',
  'settings.newPassword': 'New password (at least 8 characters)',
  'settings.repeatPassword': 'Repeat password',
  'settings.passwordSave': 'Change password',
  'settings.passwordSaved': 'Password changed.',
  'settings.accountTitle': 'Account',
  'settings.signOut': 'Sign out',
  'settings.dangerTitle': 'Delete account',
  'settings.dangerHint':
    'Your profile, your location and your squad memberships are deleted permanently. In squads with other members the owner role transfers. This cannot be undone.',
  'settings.delete': 'Delete account',
  'settings.deleteConfirmHint': 'Type DELETE to confirm.',
  'settings.deleteConfirmLabel': 'Confirmation',
  'settings.deleteFinal': 'Delete permanently',
  'settings.deleting': 'Deleting…',
  'settings.legalTitle': 'Legal',
  'settings.legalHint': 'Imprint and privacy policy.',
  'settings.aboutTitle': 'About SquadSpot',
  'settings.made': 'Made with <3 by arien-dev',
  'settings.errName': 'The display name must be between 2 and 60 characters.',
  'settings.errDeleteConfirm': 'Type DELETE to delete the account.',
  'settings.errPasswordLength': 'The password needs at least 8 characters.',
  'settings.errPasswordMismatch': 'The passwords do not match.',
};

const DICTIONARIES: Record<Lang, Record<MessageKey, string>> = { de, en };
const LANG_KEY = 'squadspot.lang';

export function detectLanguage(): Lang {
  try {
    const stored = window.localStorage.getItem(LANG_KEY);
    if (stored === 'de' || stored === 'en') return stored;
  } catch {
    // Storage can be unavailable (private mode, blocked cookies).
  }
  const browser = (navigator.language || 'de').toLowerCase();
  return browser.startsWith('de') ? 'de' : 'en';
}

export function translate(
  lang: Lang,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const template = DICTIONARIES[lang][key] ?? DICTIONARIES.de[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) =>
    name in vars ? String(vars[name]) : `{${name}}`,
  );
}

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue>({
  lang: 'de',
  setLang: () => {},
  t: (key, vars) => translate('de', key, vars),
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Ignore unavailable storage.
    }
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
