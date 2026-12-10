import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { SleepRecord } from './sleep-record.model';
import { SleepTabComponent } from './sleep-tab.component';
import { NapTabComponent } from './nap-tab.component';
import { StatisticsTabComponent } from './statistics-tab.component';
import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  setDoc,
  writeBatch
} from 'firebase/firestore';

type Language = 'en' | 'de';
type TimeFormat = '24h' | '12h';
type Tab = 'sleep' | 'nap' | 'statistics';
type Page = 'tabs' | 'settings';
type SleepPageState = 'planning' | 'running' | 'morning';
type NapPageState = 'planning' | 'running' | 'rating';
type NapRating = 'groggy' | 'normal' | 'sharp';

interface SleepSession {
  type: 'sleep';
  active: boolean;
  startTime: number;
  alarmTime: number;
  alarmStarted: boolean;
  eveningScore: number;
}

type ConfirmationAction =
  | 'logout'
  | 'cancelSleep'
  | 'cancelNap'
  | 'discardManualNight'
  | 'deleteNight'
  | 'replaceNight';

interface NapSession {
  type: 'nap';
  active: boolean;
  startTime: number;
  alarmTime: number;
  targetMinutes: number;
  alarmStarted: boolean;
}

interface NapRecord {
  date: string;
  targetMinutes: number;
  actualMinutes: number;
  rating: NapRating;
}

interface StoredNapRecord extends NapRecord {
  id: string;
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
}

function dateKeyOffset(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return localDateKey(date);
}

@Component({
  selector: 'app-root',
  templateUrl: './app.html',
  imports: [FormsModule, SleepTabComponent, NapTabComponent, StatisticsTabComponent]
})
export class App implements OnInit, OnDestroy {
  private readonly firebaseApp = initializeApp({
    apiKey: 'AIzaSyDW_1ZUaAoES-8gnuyIes2rfT8D7wGYzR0',
    authDomain: 'nightshift-cfdd9.firebaseapp.com',
    projectId: 'nightshift-cfdd9',
    storageBucket: 'nightshift-cfdd9.firebasestorage.app',
    messagingSenderId: '548931843892',
    appId: '1:548931843892:web:8a916e6b621f9877cd1761'
  });
  private readonly auth = getAuth(this.firebaseApp);
  private readonly firestore = getFirestore(this.firebaseApp);
  private authUnsubscribe?: () => void;

  protected readonly version = '1.0.0';
  protected activeTab: Tab = 'sleep';
  protected currentPage: Page = 'tabs';
  public language: Language = 'en';
  public timeFormat: TimeFormat = '24h';
  protected user: User | null = null;
  protected authLoading = true;
  protected authMode: 'login' | 'register' = 'login';
  protected email = '';
  protected password = '';
  protected authError = '';
  protected authSuccess = '';
  protected confirmationAction: ConfirmationAction | null = null;
  protected pendingNight: SleepRecord | null = null;
  protected pendingManualNight: SleepRecord | null = null;
  protected pendingSleepRecord: SleepRecord | null = null;
  protected showSleepSummary = false;
  protected savedNight: SleepRecord | null = null;
  public sleepState: SleepPageState = 'planning';
  public sleepNeedHours = 8;
  public sleepTargetHours = 8;
  public eveningScore = 7;
  public morningScore = 7;
  public sleepDescription = '';
  public deadlineEnabled = false;
  public deadline = '07:30';
  public bedTimeText = '';
  public alarmTimeText = '';
  public countdownText = '00:00:00';
  public sleepSession: SleepSession | null = null;
  private timer?: ReturnType<typeof setInterval>;
  public napState: NapPageState = 'planning';
  public napTargetMinutes = 20;
  public napSession: NapSession | null = null;
  public napRating: NapRating | null = null;
  public napCountdownText = '00:20:00';
  public napWakeTimeText = '';
  private napTimer?: ReturnType<typeof setInterval>;
  public sleepRecords: SleepRecord[] = [];
  public napRecords: StoredNapRecord[] = [];
  public statsLoading = false;
  public statsError = '';
  public sleepDebtHours = 0;
  public tonightTargetHours = 8;
  public recentRestednessAverage: number | null = null;
  public recentRestednessCount = 0;
  public lastNight: SleepRecord | null = null;
  public recommendedBedTimeText = '';
  public recommendedWakeTimeText = '';
  public recommendationSleepHours = 8;
  public remainingSleepText = '';
  public showSleepHistory = false;
  public showManualNightForm = false;
  public editingNightDate: string | null = null;
  public manualNightDescription = '';
  private swipeStartX: number | null = null;
  public revealedNightDate: string | null = null;
  public get todayDateKey(): string {
    return localDateKey(new Date());
  }
  public get tabContext(): AppTabContext {
    return this;
  }
  public manualNightDate = dateKeyOffset(-1);
  public manualBedtime = '23:00';
  public manualWakeTime = '07:00';
  public manualEveningScore = 7;
  public manualMorningScore = 7;
  public manualNightError = '';
  public savingManualNight = false;

  protected readonly copy = {
    en: {
      settings: 'Settings',
      language: 'Language',
      timeFormat: 'Time format',
      time24Hour: '24-hour',
      time12Hour: '12-hour (AM/PM)',
      back: 'Back',
      logout: 'Log out',
      sleep: 'Sleep',
      nap: 'Nap',
      statistics: 'Statistics',
      goodEvening: 'Good evening',
      recommendationSubtitle: 'Your recommended sleep schedule, based on your recent nights:',
      recommendationNoData: 'Log your first night to see a personalized sleep schedule.',
      sleepNeedLabel: 'Sleep need',
      sleepDebtLabel: 'Sleep debt',
      restednessAverageLabel: 'Restedness · 7-day average',
      lastNightLabel: 'Last night',
      recentWeekLabel: 'This week',
      recentNapsLabel: 'Recent naps',
      historyLabel: 'Sleep history',
      noNights: 'No nights recorded yet. Add a past night to start building your history.',
      noNaps: 'No naps recorded yet.',
      addPastNight: 'Add a past night',
      addNightTitle: 'Log a night',
      saveNight: 'Save night',
      replaceNightConfirm: 'A night for this wake-up date already exists. Replace it?',
      deleteNight: 'Delete',
      deleteNightConfirm: 'Delete this sleep record? This cannot be undone.',
      editNight: 'Edit night',
      description: 'Description (optional)',
      descriptionPlaceholder: 'How was your sleep?',
      descriptionLimit: 'Up to 50 characters',
      cancelSleepQuestion: 'Are you sure you want to cancel this sleep session?',
      cancelNapQuestion: 'Are you sure you want to cancel this nap?',
      discardNightQuestion: 'Discard your unsaved changes?',
      confirmDeleteNight: 'Delete',
      confirmReplaceNight: 'Replace',
      confirmCancel: 'Yes, cancel',
      confirmDiscard: 'Discard',
      confirmTitle: 'Are you sure?',
      invalidNight: 'Check the date and times. The wake-up date must not be in the future, and time in bed must be between 1 and 24 hours.',
      statsLoadError: 'Could not load your sleep history. Please try again.',
      manualSaveError: 'Could not save this night. Please try again.',
      remainingSleep: 'Time left to sleep before wake-up',
      loading: 'Loading…',
      chartLegend: 'Bars show sleep duration · red means a low morning score',
      sleepNeedBaseline: 'Dashed line: sleep need',
      previousWeek: 'Previous week',
      nextWeek: 'Next week',
      mainNavigation: 'Main navigation',
      loginTitle: 'Welcome back',
      registerTitle: 'Create account',
      googleLogin: 'Continue with Google',
      forgotPassword: 'Forgot password?',
      resetSent: 'Password reset email sent.',
      email: 'Email',
      password: 'Password',
      login: 'Log in',
      register: 'Create account',
      needAccount: 'Need an account? Register',
      haveAccount: 'Already have an account? Log in',
      logoutTitle: 'Log out?',
      logoutQuestion: 'Are you sure you want to log out?',
      cancel: 'Cancel',
      confirmLogout: 'Log out',
      nightSaved: 'Night saved',
      nightSavedText: 'Your night has been saved.',
      nightDate: 'Wake-up date',
      bedtime: 'Bedtime',
      wakeTime: 'Wake time',
      duration: 'Time in bed',
      eveningScoreLabel: 'Evening score',
      morningScoreLabel: 'Morning score',
      done: 'Done',
      targetSleep: 'Target sleep',
      goToBed: 'Go to bed',
      alarmNow: 'Alarm if you start now',
      howFeel: 'How do you feel right now?',
      latestWake: 'Latest wake-up',
      goToBedHint: 'Recommended bedtime based on your recent nights.',
      alarmNowHint: 'Target sleep + 10 minutes to fall asleep; earlier if a deadline applies.',
      eveningScoreHint: 'Saved with the night, but not used in calculations; the planned adaptation uses your morning rating.',
      latestWakeHint: 'When enabled, this is the latest wake-up time; the alarm may ring sooner.',
      startSleep: 'Start sleep',
      running: 'Sleep is running',
      wakeAlarm: 'Wake-up',
      imAwake: 'I’m awake',
      cancelSleep: 'Cancel',
      goodMorning: 'Good morning',
      morningFeeling: 'How rested do you feel?',
      saveStop: 'Save and stop alarm',
      noSavedSleep: 'Your sleep need starts at 8 hours. Tonight’s target adjusts for recent sleep debt and morning ratings.',
      napDuration: 'Nap duration',
      napShort: '20 min',
      napLong: '90 min',
      napShortExplanation: 'A brief nap can boost alertness with little grogginess.',
      napLongExplanation: 'A full sleep cycle may support deeper recovery.',
      napWake: 'Wake-up',
      startNap: 'Start nap',
      napRunning: 'Nap is running',
      endNap: 'I’m awake',
      cancelNap: 'Cancel',
      napRatingTitle: 'How do you feel?',
      napGroggy: 'Groggy',
      napNormal: 'Normal',
      napSharp: 'Sharp',
      saveNap: 'Save nap',
      madeBy: 'Made by',
      githubRepository: 'https://github.com/KaanKayali/NightShift'
    },
    de: {
      settings: 'Einstellungen',
      language: 'Sprache',
      timeFormat: 'Zeitformat',
      time24Hour: '24-Stunden',
      time12Hour: '12-Stunden (AM/PM)',
      back: 'Zurück',
      logout: 'Abmelden',
      sleep: 'Schlaf',
      nap: 'Nickerchen',
      statistics: 'Statistik',
      goodEvening: 'Guten Abend',
      recommendationSubtitle: 'Deine empfohlene Schlafenszeit, basierend auf deinen letzten Nächten:',
      recommendationNoData: 'Trage deine erste Nacht ein, um eine persönliche Schlafempfehlung zu sehen.',
      sleepNeedLabel: 'Schlafbedarf',
      sleepDebtLabel: 'Schlafschuld',
      restednessAverageLabel: 'Erholung · 7-Tage-Durchschnitt',
      lastNightLabel: 'Letzte Nacht',
      recentWeekLabel: 'Diese Woche',
      recentNapsLabel: 'Letzte Nickerchen',
      historyLabel: 'Schlafhistorie',
      noNights: 'Noch keine Nächte gespeichert. Trage eine vergangene Nacht ein, um deine Historie zu beginnen.',
      noNaps: 'Noch keine Nickerchen gespeichert.',
      addPastNight: 'Vergangene Nacht eintragen',
      addNightTitle: 'Nacht nachtragen',
      saveNight: 'Nacht speichern',
      replaceNightConfirm: 'Für dieses Aufwachdatum gibt es bereits einen Eintrag. Soll er ersetzt werden?',
      deleteNight: 'Löschen',
      deleteNightConfirm: 'Diesen Schlafeintrag löschen? Das kann nicht rückgängig gemacht werden.',
      editNight: 'Nacht bearbeiten',
      description: 'Beschreibung (optional)',
      descriptionPlaceholder: 'Wie war dein Schlaf?',
      descriptionLimit: 'Bis zu 50 Zeichen',
      cancelSleepQuestion: 'Möchtest du diese Schlafsitzung wirklich abbrechen?',
      cancelNapQuestion: 'Möchtest du dieses Nickerchen wirklich abbrechen?',
      discardNightQuestion: 'Möchtest du deine nicht gespeicherten Änderungen verwerfen?',
      confirmDeleteNight: 'Löschen',
      confirmReplaceNight: 'Ersetzen',
      confirmCancel: 'Ja, abbrechen',
      confirmDiscard: 'Verwerfen',
      confirmTitle: 'Bist du sicher?',
      invalidNight: 'Prüfe Datum und Uhrzeiten. Das Aufwachdatum darf nicht in der Zukunft liegen und die Bettzeit muss zwischen 1 und 24 Stunden betragen.',
      statsLoadError: 'Deine Schlafhistorie konnte nicht geladen werden. Bitte versuche es erneut.',
      manualSaveError: 'Diese Nacht konnte nicht gespeichert werden. Bitte versuche es erneut.',
      remainingSleep: 'Noch mögliche Schlafzeit bis zum Aufwachen',
      loading: 'Wird geladen…',
      chartLegend: 'Balken zeigen Schlafdauer · Rot bei niedrigem Morgenwert',
      sleepNeedBaseline: 'Gestrichelte Linie: Schlafbedarf',
      previousWeek: 'Vorherige Woche',
      nextWeek: 'Nächste Woche',
      mainNavigation: 'Hauptnavigation',
      loginTitle: 'Willkommen zurück',
      registerTitle: 'Konto erstellen',
      googleLogin: 'Mit Google fortfahren',
      forgotPassword: 'Passwort vergessen?',
      resetSent: 'E-Mail zum Zurücksetzen wurde gesendet.',
      email: 'E-Mail',
      password: 'Passwort',
      login: 'Anmelden',
      register: 'Konto erstellen',
      needAccount: 'Noch kein Konto? Registrieren',
      haveAccount: 'Bereits ein Konto? Anmelden',
      logoutTitle: 'Abmelden?',
      logoutQuestion: 'Bist du sicher, dass du dich abmelden möchtest?',
      cancel: 'Abbrechen',
      confirmLogout: 'Abmelden',
      nightSaved: 'Nacht gespeichert',
      nightSavedText: 'Deine Nacht wurde gespeichert.',
      nightDate: 'Aufwachdatum',
      bedtime: 'Bettzeit',
      wakeTime: 'Aufwachzeit',
      duration: 'Zeit im Bett',
      eveningScoreLabel: 'Abendwert',
      morningScoreLabel: 'Morgenwert',
      done: 'Fertig',
      targetSleep: 'Zielschlaf',
      goToBed: 'Ins Bett gehen',
      alarmNow: 'Wecker, wenn du jetzt startest',
      howFeel: 'Wie fühlst du dich gerade?',
      latestWake: 'Spätestens aufstehen',
      goToBedHint: 'Empfohlene Bettzeit basierend auf deinen letzten Nächten.',
      alarmNowHint: 'Zielschlaf + 10 Minuten Einschlafzeit; bei einer Deadline gegebenenfalls früher.',
      eveningScoreHint: 'Wird gespeichert, aber nicht verrechnet; für die geplante Anpassung zählt dein Morgenwert.',
      latestWakeHint: 'Ist die Option aktiv, ist dies die späteste Aufwachzeit; der Wecker kann früher klingeln.',
      startSleep: 'Schlaf starten',
      running: 'Schlaf läuft',
      wakeAlarm: 'Weckzeit',
      imAwake: 'Ich bin wach',
      cancelSleep: 'Abbrechen',
      goodMorning: 'Guten Morgen',
      morningFeeling: 'Wie erholt fühlst du dich?',
      saveStop: 'Speichern und Alarm beenden',
      noSavedSleep: 'Dein Schlafbedarf startet bei 8 Stunden. Das heutige Ziel berücksichtigt Schlafschuld und Morgenwerte.',
      napDuration: 'Nickerchendauer',
      napShort: '20 min',
      napLong: '90 min',
      napShortExplanation: 'Ein kurzes Nickerchen kann wach machen und macht meist nicht benommen.',
      napLongExplanation: 'Ein voller Schlafzyklus kann die Erholung unterstützen.',
      napWake: 'Aufwachen',
      startNap: 'Nickerchen starten',
      napRunning: 'Nickerchen läuft',
      endNap: 'Ich bin wach',
      cancelNap: 'Abbrechen',
      napRatingTitle: 'Wie fühlst du dich?',
      napGroggy: 'Müde',
      napNormal: 'Normal',
      napSharp: 'Wach',
      saveNap: 'Nickerchen speichern',
      madeBy: 'Von',
      githubRepository: 'GitHub-Repository (demnächst)'
    }
  };

  public get text() {
    return this.copy[this.language];
  }

  protected get confirmationTitle(): string {
    return this.confirmationAction === 'logout' ? this.text.logoutTitle : this.text.confirmTitle;
  }

  protected get confirmationQuestion(): string {
    switch (this.confirmationAction) {
      case 'logout':
        return this.text.logoutQuestion;
      case 'cancelSleep':
        return this.text.cancelSleepQuestion;
      case 'cancelNap':
        return this.text.cancelNapQuestion;
      case 'discardManualNight':
        return this.text.discardNightQuestion;
      case 'deleteNight':
        return this.text.deleteNightConfirm;
      case 'replaceNight':
        return this.text.replaceNightConfirm;
      default:
        return '';
    }
  }

  protected get confirmationLabel(): string {
    switch (this.confirmationAction) {
      case 'logout':
        return this.text.confirmLogout;
      case 'cancelSleep':
      case 'cancelNap':
        return this.text.confirmCancel;
      case 'discardManualNight':
        return this.text.confirmDiscard;
      case 'deleteNight':
        return this.text.confirmDeleteNight;
      case 'replaceNight':
        return this.text.confirmReplaceNight;
      default:
        return '';
    }
  }

  public get greeting(): string {
    const name = this.user?.displayName?.trim() || this.user?.email?.split('@')[0];
    return name ? `${this.text.goodEvening}, ${name}!` : `${this.text.goodEvening}!`;
  }

  public get restednessMood(): 'good' | 'neutral' | 'low' {
    if (this.recentRestednessAverage === null) {
      return 'neutral';
    }
    if (this.recentRestednessAverage >= 7) {
      return 'good';
    }
    return this.recentRestednessAverage >= 5 ? 'neutral' : 'low';
  }

  public formatRestednessAverage(): string {
    if (this.recentRestednessAverage === null) {
      return '—';
    }
    const average = new Intl.NumberFormat(this.language === 'de' ? 'de-DE' : 'en-US', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }).format(this.recentRestednessAverage);
    return `${average}/10`;
  }

  ngOnInit(): void {
    this.updateSleepTimes();
    this.updateNapWakeTime();
    this.authUnsubscribe = onAuthStateChanged(this.auth, async (user) => {
      this.user = user;
      this.authLoading = false;

      if (user) {
        await this.loadProfile();
      }
    });
  }

  ngOnDestroy(): void {
    this.authUnsubscribe?.();
    this.timer && clearInterval(this.timer);
    this.napTimer && clearInterval(this.napTimer);
  }

  protected async loginWithEmail(): Promise<void> {
    this.authError = '';
    this.authSuccess = '';
    this.authLoading = true;

    try {
      if (this.authMode === 'register') {
        await createUserWithEmailAndPassword(this.auth, this.email.trim(), this.password);
      } else {
        await signInWithEmailAndPassword(this.auth, this.email.trim(), this.password);
      }
      this.password = '';
    } catch (error) {
      this.authError = this.firebaseAuthError(error);
    } finally {
      this.authLoading = false;
    }
  }

  protected async loginWithGoogle(): Promise<void> {
    this.authError = '';
    this.authSuccess = '';
    this.authLoading = true;

    try {
      await signInWithPopup(this.auth, new GoogleAuthProvider());
    } catch (error) {
      this.authError = this.firebaseAuthError(error);
    } finally {
      this.authLoading = false;
    }
  }

  protected setAuthMode(mode: 'login' | 'register'): void {
    this.authMode = mode;
    this.authError = '';
    this.authSuccess = '';
  }

  protected async resetPassword(): Promise<void> {
    this.authError = '';
    this.authSuccess = '';

    if (!this.email.trim()) {
      this.authError = this.language === 'de'
        ? 'Bitte gib zuerst deine E-Mail-Adresse ein.'
        : 'Please enter your email address first.';
      return;
    }

    try {
      await sendPasswordResetEmail(this.auth, this.email.trim());
      this.authSuccess = this.text.resetSent;
    } catch (error) {
      this.authError = this.firebaseAuthError(error);
    }
  }

  protected openLogoutDialog(): void {
    this.confirmationAction = 'logout';
  }

  protected closeLogoutDialog(): void {
    this.closeConfirmationDialog();
  }

  protected async logout(): Promise<void> {
    await signOut(this.auth);
    this.confirmationAction = null;
  }

  protected closeConfirmationDialog(): void {
    this.confirmationAction = null;
    this.pendingNight = null;
    this.pendingManualNight = null;
    this.pendingSleepRecord = null;
  }

  protected async confirmAction(): Promise<void> {
    const action = this.confirmationAction;
    this.confirmationAction = null;
    switch (action) {
      case 'logout':
        await this.logout();
        break;
      case 'cancelSleep':
        await this.cancelSleep();
        break;
      case 'cancelNap':
        this.cancelNap();
        break;
      case 'discardManualNight':
        this.showManualNightForm = false;
        this.manualNightError = '';
        this.editingNightDate = null;
        break;
      case 'deleteNight': {
        const record = this.pendingNight;
        this.pendingNight = null;
        if (record) {
          await this.removeNight(record);
        }
        break;
      }
      case 'replaceNight': {
        const sleepRecord = this.pendingSleepRecord;
        this.pendingSleepRecord = null;
        if (sleepRecord) {
          await this.persistFinishedSleep(sleepRecord);
          break;
        }
        const record = this.pendingManualNight;
        this.pendingManualNight = null;
        if (record) {
          await this.persistManualNight(record);
        }
        break;
      }
    }
  }

  protected async setLanguage(language: Language): Promise<void> {
    this.language = language;
    this.updateRecommendationTimes();

    if (this.user) {
      await setDoc(doc(this.firestore, 'users', this.user.uid), {
        profile: { language }
      }, { merge: true });
    }
  }

  protected async setTimeFormat(timeFormat: TimeFormat): Promise<void> {
    this.timeFormat = timeFormat;
    this.updateSleepTimes();
    this.updateNapWakeTime();

    if (this.user) {
      await setDoc(doc(this.firestore, 'users', this.user.uid), {
        profile: { timeFormat }
      }, { merge: true });
    }
  }

  private async loadProfile(): Promise<void> {
    if (!this.user) {
      return;
    }

    const profile = await getDoc(doc(this.firestore, 'users', this.user.uid));
    const language = profile.data()?.['profile']?.language;

    if (language === 'en' || language === 'de') {
      this.language = language;
    }

    const timeFormat = profile.data()?.['profile']?.timeFormat;
    if (timeFormat === '24h' || timeFormat === '12h') {
      this.timeFormat = timeFormat;
    }

    const activeSleep = profile.data()?.['activeSleep'];
    if (activeSleep?.active === true) {
      this.sleepSession = activeSleep as SleepSession;
      if (Date.now() >= this.sleepSession.alarmTime) {
        this.sleepState = 'morning';
      } else {
        this.sleepState = 'running';
        this.startSleepTimer();
      }
    }

    const activeNap = profile.data()?.['activeNap'];
    if (activeNap?.active === true) {
      this.napSession = activeNap as NapSession;
      this.napTargetMinutes = this.napSession.targetMinutes;
      if (Date.now() >= this.napSession.alarmTime) {
        this.napState = 'rating';
      } else {
        this.napState = 'running';
        this.startNapTimer();
      }
    }

    await this.loadStatistics();
  }

  private firebaseAuthError(error: unknown): string {
    const code = error && typeof error === 'object' && 'code' in error
      ? String(error.code)
      : '';

    switch (code) {
      case 'auth/email-already-in-use':
        return 'Diese E-Mail-Adresse wird bereits verwendet.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
        return 'E-Mail-Adresse oder Passwort ist falsch.';
      case 'auth/invalid-email':
        return 'Bitte gib eine gültige E-Mail-Adresse ein.';
      case 'auth/user-not-found':
        return 'Zu dieser E-Mail-Adresse wurde kein Konto gefunden.';
      case 'auth/weak-password':
        return 'Das Passwort muss mindestens 6 Zeichen haben.';
      case 'auth/popup-closed-by-user':
        return 'Die Google-Anmeldung wurde abgebrochen.';
      case 'auth/popup-blocked':
        return 'Bitte erlaube Popups für die Google-Anmeldung.';
      default:
        return 'Anmeldung fehlgeschlagen. Bitte versuche es erneut.';
    }
  }

  public formatTarget(): string {
    const hours = Math.floor(this.sleepTargetHours);
    const minutes = Math.round((this.sleepTargetHours - hours) * 60);
    return `${hours} h ${minutes.toString().padStart(2, '0')}`;
  }

  public formatTime(timestamp: number): string {
    return new Intl.DateTimeFormat(this.language === 'de' ? 'de-DE' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: this.timeFormat === '24h' ? 'h23' : 'h12'
    }).format(timestamp);
  }

  public formatStoredTime(value: string): string {
    const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(value.trim());
    if (!match) {
      return value;
    }

    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const period = match[3]?.toUpperCase();
    if (period) {
      hours = (hours % 12) + (period === 'PM' ? 12 : 0);
    }

    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    return this.formatTime(date.getTime());
  }

  private formatStoredTimeValue(timestamp: number): string {
    const date = new Date(timestamp);
    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`;
  }

  public updateSleepTimes(): void {
    const now = Date.now();
    const targetMs = this.sleepTargetHours * 60 * 60 * 1000;
    let alarm = now + targetMs + 10 * 60 * 1000;

    if (this.deadlineEnabled) {
      const [hour, minute] = this.deadline.split(':').map(Number);
      const deadline = new Date();
      deadline.setHours(hour, minute, 0, 0);
      if (deadline.getTime() <= now) {
        deadline.setDate(deadline.getDate() + 1);
      }
      alarm = Math.min(alarm, deadline.getTime());
    }

    this.bedTimeText = this.formatTime(now);
    this.alarmTimeText = this.formatTime(alarm);
    this.updateRecommendationTimes();
    if (this.sleepRecords.length > 0) {
      this.bedTimeText = this.recommendedBedTimeText;
    }
  }

  public startSleep(): void {
    this.sleepDescription = '';
    this.updateSleepTimes();
    const alarm = this.getAlarmTimestamp();
    this.sleepSession = {
      type: 'sleep',
      active: true,
      startTime: Date.now(),
      alarmTime: alarm,
      alarmStarted: false,
      eveningScore: this.eveningScore
    };
    this.sleepState = 'running';
    this.saveSleepSession();
    this.startSleepTimer();
  }

  private getAlarmTimestamp(): number {
    const now = Date.now();
    let alarm = now + this.sleepTargetHours * 60 * 60 * 1000 + 10 * 60 * 1000;

    if (this.deadlineEnabled) {
      const [hour, minute] = this.deadline.split(':').map(Number);
      const deadline = new Date();
      deadline.setHours(hour, minute, 0, 0);
      if (deadline.getTime() <= now) {
        deadline.setDate(deadline.getDate() + 1);
      }
      alarm = Math.min(alarm, deadline.getTime());
    }

    return alarm;
  }

  private startSleepTimer(): void {
    this.timer && clearInterval(this.timer);
    this.timer = setInterval(() => {
      if (!this.sleepSession) {
        return;
      }

      const remaining = this.sleepSession.alarmTime - Date.now();
      if (remaining <= 0) {
        this.triggerAlarm();
      } else {
        const totalSeconds = Math.max(0, Math.floor(remaining / 1000));
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        this.countdownText = [hours, minutes, seconds]
          .map(value => value.toString().padStart(2, '0'))
          .join(':');
      }
    }, 1000);
  }

  private triggerAlarm(): void {
    if (!this.sleepSession || this.sleepSession.alarmStarted) {
      return;
    }
    this.sleepSession.alarmStarted = true;
    this.sleepSession.active = false;
    this.sleepState = 'morning';
    this.saveSleepSession();
  }

  public wakeNow(): void {
    this.triggerAlarm();
  }

  public requestCancelSleep(): void {
    this.confirmationAction = 'cancelSleep';
  }

  protected async cancelSleep(): Promise<void> {
    this.sleepSession = null;
    this.sleepState = 'planning';
    this.timer && clearInterval(this.timer);
    await this.saveSleepSession();
  }

  public async saveAndStopAlarm(): Promise<void> {
    if (!this.sleepSession) {
      return;
    }

    const started = this.sleepSession.startTime;
    const awakened = Date.now();
    const durationHours = Math.max(0, (awakened - started) / 3600000);
    const wakeDate = new Date(awakened);
    const date = `${wakeDate.getFullYear()}-${(wakeDate.getMonth() + 1).toString().padStart(2, '0')}-${wakeDate.getDate().toString().padStart(2, '0')}`;

    if (durationHours >= 1 && this.user) {
      const record: SleepRecord = {
        date,
        bedtime: this.formatStoredTimeValue(started),
        wakeTime: this.formatStoredTimeValue(awakened),
        durationHours: Math.round(durationHours * 100) / 100,
        eveningScore: this.sleepSession.eveningScore,
        morningScore: this.morningScore,
        description: this.sleepDescription.trim().slice(0, 50)
      };

      if (this.sleepRecords.some(existing => existing.date === date)) {
        this.pendingSleepRecord = record;
        this.confirmationAction = 'replaceNight';
        return;
      }

      await this.persistFinishedSleep(record);
      return;
    }

    this.sleepSession = null;
    this.sleepState = 'planning';
    this.timer && clearInterval(this.timer);
    await this.saveSleepSession();
  }

  private async persistFinishedSleep(record: SleepRecord): Promise<void> {
    if (!this.user) {
      return;
    }

    await setDoc(doc(this.firestore, 'users', this.user.uid, 'nights', record.date), record);
    this.savedNight = record;
    this.showSleepSummary = true;
    this.sleepSession = null;
    this.sleepState = 'planning';
    this.timer && clearInterval(this.timer);
    await this.saveSleepSession();
  }

  public formatDuration(hours: number): string {
    const wholeHours = Math.floor(hours);
    const minutes = Math.round((hours - wholeHours) * 60);
    return `${wholeHours} h ${minutes.toString().padStart(2, '0')} min`;
  }

  protected closeSleepSummary(): void {
    this.showSleepSummary = false;
  }

  private async saveSleepSession(): Promise<void> {
    if (!this.user) {
      return;
    }

    await setDoc(doc(this.firestore, 'users', this.user.uid), {
      activeSleep: this.sleepSession
    }, { merge: true });
  }

  public selectNapDuration(minutes: number): void {
    this.napTargetMinutes = minutes;
    this.updateNapWakeTime();
  }

  protected updateNapWakeTime(): void {
    const alarm = Date.now() + this.napTargetMinutes * 60 * 1000;
    this.napWakeTimeText = this.formatTime(alarm);
    this.napCountdownText = this.formatNapCountdown(this.napTargetMinutes * 60);
  }

  public startNap(): void {
    const startTime = Date.now();
    const alarmTime = startTime + this.napTargetMinutes * 60 * 1000;
    this.napSession = {
      type: 'nap',
      active: true,
      startTime,
      alarmTime,
      targetMinutes: this.napTargetMinutes,
      alarmStarted: false
    };
    this.napRating = null;
    this.napState = 'running';
    this.saveNapSession();
    this.startNapTimer();
  }

  private startNapTimer(): void {
    this.napTimer && clearInterval(this.napTimer);
    this.napTimer = setInterval(() => {
      if (!this.napSession) {
        return;
      }

      const remainingSeconds = Math.max(0, Math.ceil((this.napSession.alarmTime - Date.now()) / 1000));
      this.napCountdownText = this.formatNapCountdown(remainingSeconds);
      if (remainingSeconds === 0) {
        this.triggerNapAlarm();
      }
    }, 1000);
  }

  private formatNapCountdown(totalSeconds: number): string {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  private triggerNapAlarm(): void {
    if (!this.napSession || this.napSession.alarmStarted) {
      return;
    }
    this.napSession.alarmStarted = true;
    this.napState = 'rating';
    this.napTimer && clearInterval(this.napTimer);
    this.saveNapSession();
  }

  public wakeNapNow(): void {
    this.triggerNapAlarm();
  }

  public requestCancelNap(): void {
    this.confirmationAction = 'cancelNap';
  }

  protected cancelNap(): void {
    this.napSession = null;
    this.napRating = null;
    this.napState = 'planning';
    this.napTimer && clearInterval(this.napTimer);
    this.updateNapWakeTime();
    this.saveNapSession();
  }

  public selectNapRating(rating: NapRating): void {
    this.napRating = rating;
  }

  public async saveNap(): Promise<void> {
    if (!this.napSession || !this.napRating) {
      return;
    }

    const now = Date.now();
    const actualMinutes = Math.max(0, Math.round((now - this.napSession.startTime) / 60000));
    const date = new Date(now);
    const dateKey = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}-${date.getDate().toString().padStart(2, '0')}`;
    const recordId = `${dateKey}-${now}`;
    const record: NapRecord = {
      date: dateKey,
      targetMinutes: this.napSession.targetMinutes,
      actualMinutes,
      rating: this.napRating
    };

    if (this.user) {
      await setDoc(doc(this.firestore, 'users', this.user.uid, 'naps', recordId), record);
    }

    this.napSession = null;
    this.napRating = null;
    this.napState = 'planning';
    this.updateNapWakeTime();
    await this.saveNapSession();
  }

  private async saveNapSession(): Promise<void> {
    if (!this.user) {
      return;
    }

    await setDoc(doc(this.firestore, 'users', this.user.uid), {
      activeNap: this.napSession
    }, { merge: true });
  }

  private async loadStatistics(): Promise<void> {
    if (!this.user || this.statsLoading) {
      return;
    }

    this.statsLoading = true;
    this.statsError = '';
    try {
      const [nightSnapshot, napSnapshot] = await Promise.all([
        getDocs(collection(this.firestore, 'users', this.user.uid, 'nights')),
        getDocs(collection(this.firestore, 'users', this.user.uid, 'naps'))
      ]);

      this.sleepRecords = nightSnapshot.docs
        .map(snapshot => this.parseSleepRecord(snapshot.data()))
        .filter((record): record is SleepRecord => record !== null)
        .sort((left, right) => right.date.localeCompare(left.date));
      this.napRecords = napSnapshot.docs
        .map(snapshot => {
          const record = this.parseNapRecord(snapshot.data());
          return record ? { ...record, id: snapshot.id } : null;
        })
        .filter((record): record is StoredNapRecord => record !== null)
        .sort((left, right) => right.id.localeCompare(left.id));

      this.lastNight = this.sleepRecords[0] ?? null;
      this.sleepDebtHours = this.calculateSleepDebt();
      this.tonightTargetHours = this.calculateTonightTarget();
      this.sleepTargetHours = this.tonightTargetHours;
      this.updateRestednessAverage();
      this.updateSleepTimes();
    } catch {
      this.statsError = this.text.statsLoadError;
    } finally {
      this.statsLoading = false;
    }
  }

  private parseSleepRecord(value: unknown): SleepRecord | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const record = value as Partial<SleepRecord>;
    if (
      typeof record.date !== 'string' ||
      !this.isValidDateKey(record.date) ||
      typeof record.bedtime !== 'string' ||
      this.parseClockMinutes(record.bedtime) === null ||
      typeof record.wakeTime !== 'string' ||
      this.parseClockMinutes(record.wakeTime) === null ||
      typeof record.durationHours !== 'number' ||
      !Number.isFinite(record.durationHours) ||
      record.durationHours <= 0 ||
      typeof record.eveningScore !== 'number' ||
      !Number.isInteger(record.eveningScore) ||
      record.eveningScore < 1 ||
      record.eveningScore > 10 ||
      typeof record.morningScore !== 'number' ||
      !Number.isInteger(record.morningScore) ||
      record.morningScore < 1 ||
      record.morningScore > 10
    ) {
      return null;
    }

    return {
      date: record.date,
      bedtime: record.bedtime,
      wakeTime: record.wakeTime,
      durationHours: record.durationHours,
      eveningScore: record.eveningScore,
      morningScore: record.morningScore,
      description: typeof record.description === 'string' ? record.description.slice(0, 50) : ''
    };
  }

  private parseNapRecord(value: unknown): NapRecord | null {
    if (!value || typeof value !== 'object') {
      return null;
    }

    const record = value as Partial<NapRecord>;
    if (
      typeof record.date !== 'string' ||
      !this.isValidDateKey(record.date) ||
      typeof record.targetMinutes !== 'number' ||
      !Number.isFinite(record.targetMinutes) ||
      typeof record.actualMinutes !== 'number' ||
      !Number.isFinite(record.actualMinutes) ||
      (record.rating !== 'groggy' && record.rating !== 'normal' && record.rating !== 'sharp')
    ) {
      return null;
    }

    return {
      date: record.date,
      targetMinutes: record.targetMinutes,
      actualMinutes: record.actualMinutes,
      rating: record.rating
    };
  }

  private isValidDateKey(value: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) {
      return false;
    }
    return localDateKey(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))) === value;
  }

  private parseClockMinutes(value: string): number | null {
    const match = /^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i.exec(value.trim());
    if (!match) {
      return null;
    }

    let hours = Number(match[1]);
    const minutes = Number(match[2]);
    const period = match[3]?.toUpperCase();
    if (minutes > 59 || hours > (period ? 12 : 23) || (period && hours === 0)) {
      return null;
    }
    if (period) {
      hours = (hours % 12) + (period === 'PM' ? 12 : 0);
    }
    return hours * 60 + minutes;
  }

  private daysAgo(dateKey: string): number {
    const [year, month, day] = dateKey.split('-').map(Number);
    const [todayYear, todayMonth, todayDay] = localDateKey(new Date()).split('-').map(Number);
    const recordDay = Date.UTC(year, month - 1, day);
    const today = Date.UTC(todayYear, todayMonth - 1, todayDay);
    return Math.round((today - recordDay) / 86400000) + 1;
  }

  private getWeightedNights(): Array<{ record: SleepRecord; daysAgo: number; sleepHours: number; weight: number }> {
    const recent = this.sleepRecords
      .map(record => ({
        record,
        daysAgo: this.daysAgo(record.date),
        sleepHours: Math.max(0, record.durationHours - 10 / 60)
      }))
      .filter(night => night.daysAgo >= 1 && night.daysAgo <= 14);
    const weighted = recent.map(night => ({
      ...night,
      weight: Math.exp(-Math.LN2 / 4 * (night.daysAgo - 1))
    }));
    const totalWeight = weighted.reduce((sum, night) => sum + night.weight, 0);
    return totalWeight === 0
      ? []
      : weighted.map(night => ({ ...night, weight: night.weight / totalWeight }));
  }

  private calculateSleepDebt(): number {
    const nights = this.getWeightedNights();
    if (nights.length === 0) {
      return 0;
    }

    const debt = nights.reduce((sum, night) => {
      const difference = this.sleepNeedHours - night.sleepHours;
      return sum + night.weight * (difference >= 0 ? difference : 0.35 * difference);
    }, 0);
    return Math.max(-0.5, debt);
  }

  private updateRestednessAverage(): void {
    const recentScores = this.sleepRecords
      .filter(record => {
        const age = this.daysAgo(record.date);
        return age >= 1 && age <= 7;
      })
      .map(record => record.morningScore);
    this.recentRestednessCount = recentScores.length;
    this.recentRestednessAverage = recentScores.length > 0
      ? recentScores.reduce((total, score) => total + score, 0) / recentScores.length
      : null;
  }

  private calculateTonightTarget(): number {
    const nights = this.getWeightedNights();
    if (this.sleepRecords.length === 0) {
      return Math.max(7, this.sleepNeedHours);
    }

    const repayment = this.sleepDebtHours > 0.5
      ? 0.5 + 0.33 * (this.sleepDebtHours - 0.5)
      : this.sleepDebtHours >= 0
        ? this.sleepDebtHours
        : 0.33 * this.sleepDebtHours;
    let correction = nights.reduce((sum, night) => {
      const score = night.record.morningScore;
      const deficit = score <= 5 ? (6 - score) / 5 : score === 9 ? -0.25 : score === 10 ? -0.5 : 0;
      return sum + night.weight * deficit;
    }, 0) * 0.6;

    const previousNight = nights.find(night => night.daysAgo === 1);
    if (previousNight) {
      const fitness = Math.max(1, Math.min(5, Math.round(previousNight.record.morningScore / 2)));
      if (this.sleepDebtHours > 1 && fitness >= 4) {
        correction = Math.max(0, correction);
      }
      if (previousNight.sleepHours >= this.sleepNeedHours + 1 && fitness <= 2) {
        correction = Math.min(0.25, correction);
      }
    }

    const lowerBound = Math.max(7, this.sleepNeedHours - 0.5);
    const upperBound = Math.min(10, this.sleepNeedHours + 1.25);
    const raw = this.sleepNeedHours + repayment + correction;
    const bounded = Math.max(lowerBound, Math.min(upperBound, raw));
    return Math.round(bounded * 4) / 4;
  }

  public formatDate(dateKey: string): string {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Intl.DateTimeFormat(this.language === 'de' ? 'de-DE' : 'en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    }).format(new Date(year, month - 1, day));
  }

  public formatSleepDebt(hours: number): string {
    const sign = hours > 0.005 ? '+' : hours < -0.005 ? '−' : '';
    return `${sign}${this.formatDuration(Math.abs(hours))}`;
  }

  private median(values: number[]): number | null {
    if (values.length === 0) {
      return null;
    }
    const sorted = [...values].sort((left, right) => left - right);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
      ? (sorted[middle - 1] + sorted[middle]) / 2
      : sorted[middle];
  }

  private updateRecommendationTimes(): void {
    if (this.sleepRecords.length === 0) {
      this.recommendedBedTimeText = '—';
      this.recommendedWakeTimeText = '—';
      this.recommendationSleepHours = this.sleepNeedHours;
      this.remainingSleepText = '';
      return;
    }

    const now = new Date();
    let wakeTime = new Date(now);
    if (this.deadlineEnabled) {
      const deadlineMinutes = this.parseClockMinutes(this.deadline) ?? 7 * 60;
      wakeTime.setHours(Math.floor(deadlineMinutes / 60), deadlineMinutes % 60, 0, 0);
      if (wakeTime.getTime() <= now.getTime()) {
        wakeTime.setDate(wakeTime.getDate() + 1);
      }
    } else {
      const recent = this.sleepRecords
        .filter(record => {
          const age = this.daysAgo(record.date);
          const bedtime = this.parseClockMinutes(record.bedtime);
          return age >= 1 && age <= 28 && bedtime !== null && !(bedtime >= 12 * 60 && bedtime < 18 * 60);
        });
      const workdays = recent.filter(record => {
        const [year, month, day] = record.date.split('-').map(Number);
        const weekday = new Date(year, month - 1, day).getDay();
        return weekday >= 1 && weekday <= 5;
      }).slice(0, 10);
      const freeDays = recent.filter(record => {
        const [year, month, day] = record.date.split('-').map(Number);
        const weekday = new Date(year, month - 1, day).getDay();
        return weekday === 0 || weekday === 6;
      }).slice(0, 10);
      const workMedian = workdays.length >= 3
        ? this.median(workdays.map(record => this.parseClockMinutes(record.wakeTime) ?? 420))
        : null;
      const todayIsWorkday = now.getDay() >= 1 && now.getDay() <= 5;
      const matchingNights = todayIsWorkday ? workdays : freeDays;
      let wakeMinutes = matchingNights.length >= 3
        ? this.median(matchingNights.map(record => this.parseClockMinutes(record.wakeTime) ?? 420))
        : this.median(recent.map(record => this.parseClockMinutes(record.wakeTime) ?? 420));
      if (!todayIsWorkday && wakeMinutes !== null && workMedian !== null) {
        wakeMinutes = Math.min(wakeMinutes, workMedian + 60);
      }
      wakeMinutes = wakeMinutes ?? 7 * 60;
      wakeTime.setHours(Math.floor(wakeMinutes / 60), Math.round(wakeMinutes % 60), 0, 0);
      const minutesUntilWake = (wakeTime.getTime() - now.getTime()) / 60000;
      if (minutesUntilWake <= 0 || (now.getHours() >= 5 && minutesUntilWake < 180)) {
        wakeTime.setDate(wakeTime.getDate() + 1);
      }
    }

    const recentBedtimes = this.sleepRecords
      .filter(record => {
        const bedtime = this.parseClockMinutes(record.bedtime);
        return bedtime !== null && !(bedtime >= 12 * 60 && bedtime < 18 * 60);
      })
      .slice(0, 7)
      .map(record => {
        const minutes = this.parseClockMinutes(record.bedtime) ?? 0;
        return minutes < 12 * 60 ? minutes + 1440 : minutes;
      });
    const habitualBedtime = this.median(recentBedtimes);
    const idealBedtime = new Date(wakeTime.getTime() - (this.sleepTargetHours * 60 + 10) * 60000);
    let bedtimeMinutes = idealBedtime.getHours() * 60 + idealBedtime.getMinutes();
    if (bedtimeMinutes < 12 * 60) {
      bedtimeMinutes += 1440;
    }
    if (habitualBedtime !== null) {
      bedtimeMinutes = habitualBedtime + Math.max(-45, Math.min(60, bedtimeMinutes - habitualBedtime));
    }
    bedtimeMinutes = (Math.round(bedtimeMinutes / 5) * 5) % 1440;

    const bedtime = new Date(wakeTime);
    bedtime.setHours(Math.floor(bedtimeMinutes / 60), bedtimeMinutes % 60, 0, 0);
    if (bedtime.getTime() > wakeTime.getTime()) {
      bedtime.setDate(bedtime.getDate() - 1);
    }

    this.recommendedBedTimeText = this.formatTime(bedtime.getTime());
    this.recommendedWakeTimeText = this.formatTime(wakeTime.getTime());
    this.recommendationSleepHours = this.sleepTargetHours;
    this.remainingSleepText = bedtime.getTime() <= now.getTime()
      ? this.formatDuration(Math.max(0, (wakeTime.getTime() - now.getTime()) / 3600000))
      : '';
  }

  public openManualNightForm(): void {
    this.editingNightDate = null;
    this.manualNightDate = dateKeyOffset(-1);
    this.manualBedtime = '23:00';
    this.manualWakeTime = '07:00';
    this.manualEveningScore = 7;
    this.manualMorningScore = 7;
    this.manualNightDescription = '';
    this.manualNightError = '';
    this.showManualNightForm = true;
    this.showSleepHistory = true;
  }

  public editNight(record: SleepRecord): void {
    this.editingNightDate = record.date;
    this.manualNightDate = record.date;
    this.manualBedtime = record.bedtime;
    this.manualWakeTime = record.wakeTime;
    this.manualEveningScore = record.eveningScore;
    this.manualMorningScore = record.morningScore;
    this.manualNightDescription = record.description ?? '';
    this.manualNightError = '';
    this.revealedNightDate = null;
    this.showManualNightForm = true;
    this.showSleepHistory = true;
  }

  public onSleepHistoryToggle(event: Event): void {
    const history = event.currentTarget as HTMLDetailsElement;
    if (this.showManualNightForm) {
      history.open = true;
      return;
    }
    this.showSleepHistory = history.open;
  }

  public requestDiscardManualNight(): void {
    this.confirmationAction = 'discardManualNight';
  }

  protected closeManualNightForm(): void {
    this.showManualNightForm = false;
    this.manualNightError = '';
    this.editingNightDate = null;
  }

  public async saveManualNight(): Promise<void> {
    if (!this.user) {
      this.manualNightError = this.text.manualSaveError;
      return;
    }

    const bedtimeMinutes = this.parseClockMinutes(this.manualBedtime);
    const wakeMinutes = this.parseClockMinutes(this.manualWakeTime);
    if (
      !this.isValidDateKey(this.manualNightDate) ||
      this.manualNightDate > this.todayDateKey ||
      bedtimeMinutes === null ||
      wakeMinutes === null ||
      !Number.isInteger(this.manualEveningScore) ||
      this.manualEveningScore < 1 ||
      this.manualEveningScore > 10 ||
      !Number.isInteger(this.manualMorningScore) ||
      this.manualMorningScore < 1 ||
      this.manualMorningScore > 10
    ) {
      this.manualNightError = this.text.invalidNight;
      return;
    }

    const wakeDateParts = this.manualNightDate.split('-').map(Number);
    const wakeDate = new Date(wakeDateParts[0], wakeDateParts[1] - 1, wakeDateParts[2]);
    wakeDate.setHours(Math.floor(wakeMinutes / 60), wakeMinutes % 60, 0, 0);
    const bedtimeDate = new Date(wakeDate);
    if (bedtimeMinutes > wakeMinutes) {
      bedtimeDate.setDate(bedtimeDate.getDate() - 1);
    }
    bedtimeDate.setHours(Math.floor(bedtimeMinutes / 60), bedtimeMinutes % 60, 0, 0);
    const durationHours = (wakeDate.getTime() - bedtimeDate.getTime()) / 3600000;
    if (durationHours < 1 || durationHours > 24) {
      this.manualNightError = this.text.invalidNight;
      return;
    }

    const record: SleepRecord = {
      date: this.manualNightDate,
      bedtime: this.manualBedtime,
      wakeTime: this.manualWakeTime,
      durationHours: Math.round(durationHours * 100) / 100,
      eveningScore: this.manualEveningScore,
      morningScore: this.manualMorningScore,
      description: this.manualNightDescription.trim().slice(0, 50)
    };
    const conflictingRecord = this.sleepRecords.find(existing =>
      existing.date === record.date && existing.date !== this.editingNightDate
    );
    if (conflictingRecord) {
      this.pendingManualNight = record;
      this.confirmationAction = 'replaceNight';
      return;
    }

    await this.persistManualNight(record);
  }

  private async persistManualNight(record: SleepRecord): Promise<void> {
    if (!this.user) {
      return;
    }

    this.savingManualNight = true;
    this.manualNightError = '';
    try {
      if (this.editingNightDate && this.editingNightDate !== record.date) {
        const batch = writeBatch(this.firestore);
        batch.set(doc(this.firestore, 'users', this.user.uid, 'nights', record.date), record);
        batch.delete(doc(this.firestore, 'users', this.user.uid, 'nights', this.editingNightDate));
        await batch.commit();
      } else {
        await setDoc(doc(this.firestore, 'users', this.user.uid, 'nights', record.date), record);
      }
      this.closeManualNightForm();
      await this.loadStatistics();
    } catch {
      this.manualNightError = this.text.manualSaveError;
    } finally {
      this.savingManualNight = false;
    }
  }

  public deleteNight(record: SleepRecord): void {
    this.pendingNight = record;
    this.confirmationAction = 'deleteNight';
    this.revealedNightDate = null;
  }

  private async removeNight(record: SleepRecord): Promise<void> {
    if (!this.user) {
      return;
    }

    this.statsError = '';
    try {
      await deleteDoc(doc(this.firestore, 'users', this.user.uid, 'nights', record.date));
      await this.loadStatistics();
    } catch {
      this.statsError = this.text.statsLoadError;
    }
  }

  public startNightSwipe(event: PointerEvent): void {
    if (event.pointerType === 'touch' || event.pointerType === 'pen') {
      this.swipeStartX = event.clientX;
    }
  }

  public endNightSwipe(event: PointerEvent, record: SleepRecord): void {
    if (this.swipeStartX === null) {
      return;
    }
    const delta = event.clientX - this.swipeStartX;
    this.swipeStartX = null;
    if (delta < -45) {
      this.revealedNightDate = record.date;
    } else if (delta > 45) {
      this.revealedNightDate = null;
    }
  }

  public cancelNightSwipe(): void {
    this.swipeStartX = null;
  }

  protected setTab(tab: Tab): void {
    this.activeTab = tab;
    if (tab === 'statistics') {
      void this.loadStatistics();
    }
  }

  protected openSettings(): void {
    this.currentPage = 'settings';
  }

  protected closeSettings(): void {
    this.currentPage = 'tabs';
  }
}

export type AppTabContext = Pick<
  App,
  | 'text'
  | 'language'
  | 'timeFormat'
  | 'sleepState'
  | 'sleepSession'
  | 'sleepDescription'
  | 'sleepRecords'
  | 'sleepNeedHours'
  | 'sleepDebtHours'
  | 'eveningScore'
  | 'morningScore'
  | 'deadlineEnabled'
  | 'deadline'
  | 'bedTimeText'
  | 'alarmTimeText'
  | 'countdownText'
  | 'napState'
  | 'napTargetMinutes'
  | 'napSession'
  | 'napRating'
  | 'napCountdownText'
  | 'napWakeTimeText'
  | 'napRecords'
  | 'statsLoading'
  | 'statsError'
  | 'lastNight'
  | 'recommendedBedTimeText'
  | 'recommendedWakeTimeText'
  | 'recommendationSleepHours'
  | 'remainingSleepText'
  | 'showSleepHistory'
  | 'showManualNightForm'
  | 'editingNightDate'
  | 'manualNightDescription'
  | 'revealedNightDate'
  | 'todayDateKey'
  | 'manualNightDate'
  | 'manualBedtime'
  | 'manualWakeTime'
  | 'manualEveningScore'
  | 'manualMorningScore'
  | 'manualNightError'
  | 'savingManualNight'
  | 'greeting'
  | 'restednessMood'
  | 'formatRestednessAverage'
  | 'formatTarget'
  | 'formatTime'
  | 'updateSleepTimes'
  | 'startSleep'
  | 'wakeNow'
  | 'requestCancelSleep'
  | 'saveAndStopAlarm'
  | 'formatDuration'
  | 'selectNapDuration'
  | 'startNap'
  | 'wakeNapNow'
  | 'requestCancelNap'
  | 'selectNapRating'
  | 'saveNap'
  | 'formatDate'
  | 'formatSleepDebt'
  | 'formatStoredTime'
  | 'openManualNightForm'
  | 'editNight'
  | 'onSleepHistoryToggle'
  | 'requestDiscardManualNight'
  | 'saveManualNight'
  | 'deleteNight'
  | 'startNightSwipe'
  | 'endNightSwipe'
  | 'cancelNightSwipe'
>;
