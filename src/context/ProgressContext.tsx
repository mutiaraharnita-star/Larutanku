import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type {
  LabObservationRecord,
  UserProgress,
  UserRole,
  UserSession,
  QuizSubmission,
  QuizQuestion,
  AuthUser,
  AuthModalView,
  StudentProfile,
  QuizDraft,
  StudentLearningProgressDoc,
} from '../types/chemistry';
import { LEARNING_MODULES } from '../data/materials';
import { QUIZ_QUESTIONS } from '../data/quizQuestions';
import { safeStorage } from '../utils/storage';
import { hashPassword, verifyPassword } from '../utils/crypto';
import {
  auth,
  db,
  googleProvider,
  isFirebaseConfigured,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  serverTimestamp,
} from '../lib/firebase';

const DESIGNATED_TEACHER_EMAILS = [
  'k91714878@gmail.com',
  'k91712878@gmail.com',
];

const DESIGNATED_TEACHER_EMAIL = 'k91714878@gmail.com';

const isDesignatedTeacherEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return DESIGNATED_TEACHER_EMAILS.some((e) => e.toLowerCase() === clean);
};

export type ActiveTab =
  | 'beranda'
  | 'materi'
  | 'lab'
  | 'kuis'
  | 'progres'
  | 'bank-soal'
  | 'rekap-nilai';

interface ProgressContextType {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  progress: UserProgress;
  toggleModuleCompleted: (moduleId: string) => void;
  markSolutionTested: (solutionId: string) => void;
  addLabRecord: (
    record: Omit<LabObservationRecord, 'id' | 'timestamp'>
  ) => void;
  deleteLabRecord: (recordId: string) => void;
  saveQuizResult: (score: number, total: number) => void;
  resetAllProgress: () => void;
  overallPercentage: number;

  // Firebase status
  isFirebaseConfigured: boolean;
  isFirebaseConnected: boolean;

  // Session & Auth
  session: UserSession;
  guruPin: string;
  siswaPin: string;
  authModalOpen: boolean;
  authTargetRole: UserRole;
  authInitialView: AuthModalView;
  authReason: string;
  openAuthModal: (
    targetRoleOrView?: UserRole | AuthModalView,
    reason?: string,
    view?: AuthModalView
  ) => void;
  closeAuthModal: () => void;
  loginWithEmail: (
    email: string,
    password: string
  ) => Promise<{ success: boolean; message: string; user?: AuthUser }>;
  registerWithEmail: (
    name: string,
    email: string,
    password: string,
    role: UserRole,
    studentClass?: string
  ) => Promise<{ success: boolean; message: string; user?: AuthUser }>;
  loginWithGoogle: () => Promise<{ success: boolean; message: string; user?: AuthUser }>;
  resetPasswordWithEmail: (
    email: string,
    newPassword?: string
  ) => Promise<{ success: boolean; message: string }>;
  registeredUsers: AuthUser[];
  continueAsGuest: (targetTab?: ActiveTab) => void;
  switchRole: (targetRole: UserRole, targetTab?: ActiveTab) => void;
  verifyAndSwitchRole: (
    targetRole: UserRole,
    enteredPin?: string,
    name?: string,
    studentClass?: string
  ) => { success: boolean; message: string };
  logout: () => void;
  updateSessionProfile: (name: string, studentClass?: string) => void;
  updateGuruPin: (oldPin: string, newPin: string) => { success: boolean; message: string };
  updateSiswaPin: (oldPin: string, newPin: string) => { success: boolean; message: string };

  // Student Profile Storage System
  studentProfile: StudentProfile;
  updateStudentProfile: (profile: Partial<StudentProfile>) => Promise<void>;

  // Quiz Draft / In-Progress Answers Storage
  quizDraft: QuizDraft | null;
  saveQuizDraft: (draft: Partial<QuizDraft>) => void;
  clearQuizDraft: () => void;

  // Bank Soal
  quizQuestions: QuizQuestion[];
  addQuizQuestion: (question: Omit<QuizQuestion, 'id'>) => void;
  updateQuizQuestion: (question: QuizQuestion) => void;
  deleteQuizQuestion: (id: number) => void;
  resetQuizQuestionsToDefault: () => void;

  // Rekap Nilai & Pemantauan Guru
  quizSubmissions: QuizSubmission[];
  addQuizSubmission: (
    submission: Omit<QuizSubmission, 'id' | 'submittedAt'>
  ) => void;
  deleteQuizSubmission: (id: string) => void;
  resetQuizSubmissionsToDefault: () => void;
  clearAllQuizSubmissions: () => void;

  // Real-time Teacher Monitoring Collections
  allStudentsProgress: StudentLearningProgressDoc[];
  allStudentsUsers: AuthUser[];
  isDataLoading: boolean;
  refreshStudentData: () => Promise<void>;
  gradeEssaySubmission: (
    submissionId: string,
    questionId: number,
    score: number,
    notes: string
  ) => Promise<{ success: boolean; message: string }>;
  cleanBogusData: () => Promise<{ success: boolean; message: string; deletedCount: number }>;
}

const STORAGE_KEY_SESSION = 'chemlearn_xii_session_v1';
const STORAGE_KEY_GURU_PIN = 'chemlearn_xii_guru_pin_v1';
const STORAGE_KEY_SISWA_PIN = 'chemlearn_xii_siswa_pin_v1';
const STORAGE_KEY_QUESTIONS = 'chemlearn_xii_quiz_questions_v1';
const STORAGE_KEY_SUBMISSIONS = 'chemlearn_xii_quiz_submissions_v1';
const STORAGE_KEY_USERS = 'chemlearn_xii_registered_users_v1';
const STORAGE_KEY_STUDENT_PROFILE = 'chemlearn_xii_student_profile_v1';
const STORAGE_KEY_QUIZ_DRAFT = 'chemlearn_xii_quiz_draft_v1';

const getProgressStorageKey = (email?: string, uid?: string): string => {
  if (uid) return `chemlearn_xii_progress_uid_${uid}`;
  if (email) return `chemlearn_xii_progress_email_${email.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
  return 'chemlearn_xii_progress_guest';
};

const DEFAULT_GURU_PIN = import.meta.env.VITE_DEFAULT_GURU_PIN || '8888';
const DEFAULT_SISWA_PIN = import.meta.env.VITE_DEFAULT_SISWA_PIN || '1234';

const defaultUsers: AuthUser[] = [];

const defaultProgress: UserProgress = {
  completedModules: [],
  testedSolutions: [],
  highestQuizScore: 0,
  totalQuizAttempts: 0,
  observations: [],
};

const defaultSession: UserSession = {
  role: 'siswa',
  name: 'Tamu / Pengunjung',
  studentClass: undefined,
  isLoggedIn: false,
  isGuest: true,
};

const defaultStudentProfile: StudentProfile = {
  name: '',
  studentClass: 'XII MIPA 1',
  schoolName: '',
  nisn: '',
  avatar: '🎒',
  email: '',
  bio: 'Siswa kelas XII yang aktif mempelajari konsep kimia larutan elektrolit.',
  updatedAt: new Date().toISOString().split('T')[0],
};

const isValidStudentEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(clean)) return false;
  if (isDesignatedTeacherEmail(clean)) return false;
  if (clean === 'siswa@chemlearn.id' || clean === 'guru@chemlearn.id') {
    return false;
  }
  return true;
};

const isBogusStudentName = (name?: string | null): boolean => {
  if (!name || !name.trim()) return true;
  const clean = name.trim().toLowerCase();
  const mockNames = [
    'siswa kimia (mode bebas)',
    'tamu / pengunjung',
  ];
  return mockNames.includes(clean);
};

const LEGACY_MOCK_SUBMISSION_IDS = ['sub_1', 'sub_2', 'sub_3', 'sub_4', 'sub_5', 'sub_6', 'sub_7'];

const isBogusSubmission = (sub: QuizSubmission): boolean => {
  if (!sub) return true;
  const id = String(sub.id || '');
  if (LEGACY_MOCK_SUBMISSION_IDS.includes(id)) {
    return true;
  }
  if (sub.userEmail === 'siswa@chemlearn.id' || sub.userEmail === 'guru@chemlearn.id') {
    return true;
  }
  return false;
};

const defaultSubmissions: QuizSubmission[] = [];

const ProgressContext = createContext<ProgressContextType | undefined>(undefined);

export const ProgressProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTabState, setActiveTabState] = useState<ActiveTab>('beranda');

  // Auth & Session State
  const [session, setSession] = useState<UserSession>(() => {
    const saved = safeStorage.getJSON<UserSession>(STORAGE_KEY_SESSION, defaultSession);
    if (
      saved &&
      (saved.email === 'siswa@chemlearn.id' ||
        saved.email === 'guru@chemlearn.id' ||
        saved.name === 'Ahmad Fauzi' ||
        saved.name === 'Dra. Siti Aminah, M.Pd' ||
        saved.name === 'Putri Ayu Wandira')
    ) {
      safeStorage.removeItem(STORAGE_KEY_SESSION);
      return defaultSession;
    }
    return saved || defaultSession;
  });

  const [guruPin, setGuruPin] = useState<string>(() => {
    return safeStorage.getItem(STORAGE_KEY_GURU_PIN) || DEFAULT_GURU_PIN;
  });

  const [siswaPin, setSiswaPin] = useState<string>(() => {
    return safeStorage.getItem(STORAGE_KEY_SISWA_PIN) || DEFAULT_SISWA_PIN;
  });

  // Auth Modal State
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authTargetRole, setAuthTargetRole] = useState<UserRole>('guru');
  const [authInitialView, setAuthInitialView] = useState<AuthModalView>('login');
  const [authReason, setAuthReason] = useState<string>('');

  // Registered Users State (Real registered accounts only, filters out legacy mock accounts)
  const [registeredUsers, setRegisteredUsers] = useState<AuthUser[]>(() => {
    const saved = safeStorage.getJSON<AuthUser[]>(STORAGE_KEY_USERS, defaultUsers);
    if (Array.isArray(saved)) {
      const clean = saved.filter(
        (u) =>
          u.role === 'guru' ||
          (isValidStudentEmail(u.email) && !isBogusStudentName(u.name))
      );
      if (clean.length !== saved.length) {
        safeStorage.setJSON(STORAGE_KEY_USERS, clean);
      }
      return clean;
    }
    return [];
  });

  // Learning Progress State (User-Scoped)
  const [progress, setProgress] = useState<UserProgress>(() => {
    const initialSession = safeStorage.getJSON<UserSession>(STORAGE_KEY_SESSION, defaultSession);
    const key = getProgressStorageKey(initialSession?.email, initialSession?.uid);
    return safeStorage.getJSON<UserProgress>(key, defaultProgress);
  });

  // Quiz Questions State (Bank Soal)
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>(() => {
    const saved = safeStorage.getJSON<QuizQuestion[]>(STORAGE_KEY_QUESTIONS, QUIZ_QUESTIONS);
    return Array.isArray(saved) && saved.length > 0 ? saved : QUIZ_QUESTIONS;
  });

  // Quiz Submissions State (Rekap Nilai)
  const [quizSubmissions, setQuizSubmissions] = useState<QuizSubmission[]>(() => {
    const saved = safeStorage.getJSON<QuizSubmission[]>(STORAGE_KEY_SUBMISSIONS, []);
    if (Array.isArray(saved)) {
      const clean = saved.filter((s) => !isBogusSubmission(s));
      if (clean.length !== saved.length) {
        safeStorage.setJSON(STORAGE_KEY_SUBMISSIONS, clean);
      }
      return clean;
    }
    return [];
  });

  // Student Profile Storage State
  const [studentProfile, setStudentProfile] = useState<StudentProfile>(() => {
    const saved = safeStorage.getJSON<StudentProfile>(STORAGE_KEY_STUDENT_PROFILE, defaultStudentProfile);
    if (saved && (saved.name === 'Ahmad Fauzi' || saved.email === 'siswa@chemlearn.id')) {
      safeStorage.removeItem(STORAGE_KEY_STUDENT_PROFILE);
      return defaultStudentProfile;
    }
    return saved || defaultStudentProfile;
  });

  // Quiz Draft / In-Progress Answers State
  const [quizDraft, setQuizDraft] = useState<QuizDraft | null>(() => {
    return safeStorage.getJSON<QuizDraft | null>(STORAGE_KEY_QUIZ_DRAFT, null);
  });

  // Firebase Connection & Teacher Monitoring State
  const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);
  const [allStudentsProgress, setAllStudentsProgress] = useState<StudentLearningProgressDoc[]>([]);
  const [allStudentsUsers, setAllStudentsUsers] = useState<AuthUser[]>([]);
  const [isDataLoading, setIsDataLoading] = useState<boolean>(true);

  // Load progress when session user changes (Solves: "Progres siswa tercampur antar akun")
  const currentKey = getProgressStorageKey(session.email, session.uid);
  const [prevProgressKey, setPrevProgressKey] = useState(currentKey);

  if (currentKey !== prevProgressKey) {
    setPrevProgressKey(currentKey);
    const userProgress = safeStorage.getJSON<UserProgress>(currentKey, defaultProgress);
    setProgress(userProgress);
  }

  // Sync to safe storage
  useEffect(() => {
    const key = getProgressStorageKey(session.email, session.uid);
    safeStorage.setJSON(key, progress);
  }, [progress, session.email, session.uid]);

  // Bi-directional Student Learning Progress Sync to Cloud Firestore
  const syncProgressToFirestore = useCallback(
    async (newProgress: UserProgress, activityDescription: string) => {
      const currentUid = session.uid || auth?.currentUser?.uid;
      if (!isFirebaseConfigured || !db || !currentUid || session.role === 'guru') return;

      const totalModules = LEARNING_MODULES.length;
      const moduleScore = (newProgress.completedModules.length / totalModules) * 40;
      const labScore = Math.min(30, (newProgress.testedSolutions.length / 5) * 30);
      const quizScore = (newProgress.highestQuizScore / 100) * 30;
      const currentOverall = Math.round(moduleScore + labScore + quizScore);

      try {
        await setDoc(
          doc(db, 'student_progress', currentUid),
          {
            uid: currentUid,
            studentName: session.name || studentProfile.name || 'Siswa',
            studentEmail: session.email || studentProfile.email || '',
            studentClass: session.studentClass || studentProfile.studentClass || 'XII MIPA 1',
            completedModules: newProgress.completedModules,
            testedSolutions: newProgress.testedSolutions,
            observations: newProgress.observations,
            highestQuizScore: newProgress.highestQuizScore,
            totalQuizAttempts: newProgress.totalQuizAttempts,
            lastQuizResult: newProgress.lastQuizResult || null,
            overallPercentage: currentOverall,
            lastActivity: activityDescription,
            lastActiveAt: new Date().toISOString(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        // Update lastActive timestamp on user document
        await setDoc(
          doc(db, 'users', currentUid),
          {
            lastActive: serverTimestamp(),
            lastActiveAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Could not sync student progress to Firestore:', err);
      }
    },
    [session.uid, session.role, session.name, session.email, session.studentClass, studentProfile.name, studentProfile.email, studentProfile.studentClass]
  );

  // Manual Refresh of Teacher Datasets
  const refreshStudentData = useCallback(async () => {
    if (!isFirebaseConfigured || !db) return;
    setIsDataLoading(true);
    try {
      const qSubs = query(collection(db, 'quiz_submissions'), orderBy('timestamp', 'desc'));
      const [subsSnap, progSnap, usersSnap] = await Promise.all([
        getDocs(qSubs),
        getDocs(collection(db, 'student_progress')),
        getDocs(collection(db, 'users')),
      ]);

      const remoteSubs: QuizSubmission[] = subsSnap.docs
        .map((d: any) => {
          const data = d.data();
          return {
            id: d.id,
            uid: data.uid,
            studentName: data.studentName || 'Siswa',
            studentClass: data.studentClass || 'XII MIPA 1',
            userEmail: data.userEmail || '',
            quizTitle: data.quizTitle || 'Kuis Evaluasi Kimia XII',
            score: data.score ?? 0,
            totalQuestions: data.totalQuestions ?? 10,
            percentage: data.percentage ?? 0,
            correctCount: data.correctCount ?? data.score ?? 0,
            incorrectCount: data.incorrectCount ?? ((data.totalQuestions ?? 10) - (data.score ?? 0)),
            answers: data.answers || {},
            essayAnswers: data.essayAnswers || {},
            essayFeedback: data.essayFeedback || {},
            submittedAt: data.submittedAt || '',
            status: data.status || (data.percentage >= 75 ? 'Lulus' : 'Remedial'),
            attemptNumber: data.attemptNumber || 1,
          };
        })
        .filter((s: QuizSubmission) => !isBogusSubmission(s));
      setQuizSubmissions(remoteSubs);

      const pList: StudentLearningProgressDoc[] = progSnap.docs
        .map((d: any) => {
          const pData = d.data();
          return {
            uid: d.id,
            studentName: pData.studentName || 'Siswa',
            studentEmail: pData.studentEmail || '',
            studentClass: pData.studentClass || 'XII MIPA 1',
            completedModules: Array.isArray(pData.completedModules) ? pData.completedModules : [],
            testedSolutions: Array.isArray(pData.testedSolutions) ? pData.testedSolutions : [],
            observations: Array.isArray(pData.observations) ? pData.observations : [],
            highestQuizScore: pData.highestQuizScore ?? 0,
            totalQuizAttempts: pData.totalQuizAttempts ?? 0,
            lastQuizResult: pData.lastQuizResult || undefined,
            overallPercentage: pData.overallPercentage ?? 0,
            lastActivity: pData.lastActivity || 'Belum ada aktivitas',
            lastActiveAt: pData.lastActiveAt || '',
            updatedAt: pData.updatedAt,
          };
        })
        .filter((p: StudentLearningProgressDoc) => isValidStudentEmail(p.studentEmail) && !isBogusStudentName(p.studentName));
      setAllStudentsProgress(pList);

      const userList: AuthUser[] = usersSnap.docs
        .map((d: any) => {
          const dData = d.data();
          return {
            id: d.id,
            name: dData.name || 'Siswa',
            email: dData.email || '',
            role: dData.role || 'siswa',
            studentClass: dData.studentClass || 'XII MIPA 1',
            avatar: dData.avatar || (dData.role === 'guru' ? '👨‍🏫' : '🎒'),
            authProvider: dData.authProvider || 'email',
            createdAt: dData.createdAt
              ? typeof dData.createdAt.toDate === 'function'
                ? dData.createdAt.toDate().toLocaleDateString('id-ID')
                : String(dData.createdAt)
              : '',
          };
        })
        .filter((u: AuthUser) => u.role === 'siswa' && isValidStudentEmail(u.email) && !isBogusStudentName(u.name));
      setAllStudentsUsers(userList);
    } catch (err) {
      console.warn('Manual refresh student data failed:', err);
    } finally {
      setIsDataLoading(false);
    }
  }, []);

  // Real-time synchronization with Firebase Auth & Firestore
  useEffect(() => {
    if (!isFirebaseConfigured) return;

    let unsubscribeAuth = () => {};
    let unsubscribeUsers = () => {};
    let unsubscribeProgress = () => {};
    let unsubscribeSubs = () => {};

    if (auth) {
      unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser: any) => {
        if (firebaseUser) {
          setIsFirebaseConnected(true);
          const isDesignatedTeacher = isDesignatedTeacherEmail(firebaseUser.email);

          let role: UserRole = isDesignatedTeacher ? 'guru' : 'siswa';
          let studentClass = 'XII MIPA 1';
          let name =
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            (isDesignatedTeacher ? 'Guru Kimia Utama' : 'Pengguna');

          if (db) {
            try {
              const userRef = doc(db, 'users', firebaseUser.uid);
              const userDoc = await getDoc(userRef);

              if (userDoc.exists()) {
                const data = userDoc.data();
                role = isDesignatedTeacher ? 'guru' : (data.role as UserRole) || role;
                studentClass = data.studentClass || studentClass;
                name = data.name || name;

                // Sync lastActive
                await setDoc(
                  userRef,
                  { lastActive: serverTimestamp(), lastActiveAt: new Date().toISOString() },
                  { merge: true }
                );

                if (role === 'siswa') {
                  if (data.studentProfile) {
                    setStudentProfile(data.studentProfile);
                  } else {
                    setStudentProfile((prev) => ({
                      ...prev,
                      uid: firebaseUser.uid,
                      name,
                      studentClass,
                      email: firebaseUser.email || prev.email,
                    }));
                  }
                }
              } else {
                // Initialize user profile in Firestore
                await setDoc(userRef, {
                  uid: firebaseUser.uid,
                  name,
                  email: firebaseUser.email,
                  role,
                  studentClass: role === 'siswa' ? studentClass : null,
                  createdAt: serverTimestamp(),
                  lastActive: serverTimestamp(),
                  lastActiveAt: new Date().toISOString(),
                });
              }

              // If student, restore learning progress from Firestore
              if (role === 'siswa') {
                const progDoc = await getDoc(doc(db, 'student_progress', firebaseUser.uid));
                if (progDoc.exists()) {
                  const pData = progDoc.data();
                  setProgress({
                    completedModules: Array.isArray(pData.completedModules) ? pData.completedModules : [],
                    testedSolutions: Array.isArray(pData.testedSolutions) ? pData.testedSolutions : [],
                    highestQuizScore: pData.highestQuizScore ?? 0,
                    totalQuizAttempts: pData.totalQuizAttempts ?? 0,
                    lastQuizResult: pData.lastQuizResult || undefined,
                    observations: Array.isArray(pData.observations) ? pData.observations : [],
                  });
                }
              }
            } catch (err) {
              console.warn('Failed to fetch/sync user doc from Firestore:', err);
            }
          }

          setSession({
            uid: firebaseUser.uid,
            role,
            name,
            email: firebaseUser.email || undefined,
            studentClass: role === 'siswa' ? studentClass : undefined,
            avatar: role === 'guru' ? '👨‍🏫' : '🎒',
            isLoggedIn: true,
            isGuest: false,
            authProvider:
              firebaseUser.providerData[0]?.providerId === 'google.com'
                ? 'google'
                : 'email',
          });

          // Clean up any existing listeners before setting up new ones
          unsubscribeUsers();
          unsubscribeProgress();
          unsubscribeSubs();

          // Setup Teacher Listeners if authenticated as Teacher
          if (db && (role === 'guru' || isDesignatedTeacher)) {
            // 1. Listen to all students
            try {
              unsubscribeUsers = onSnapshot(
                collection(db, 'users'),
                (snap: any) => {
                  const userList: AuthUser[] = snap.docs.map((d: any) => {
                    const dData = d.data();
                    return {
                      id: d.id,
                      name: dData.name || 'Siswa',
                      email: dData.email || '',
                      role: dData.role || 'siswa',
                      studentClass: dData.studentClass || 'XII MIPA 1',
                      avatar: dData.avatar || (dData.role === 'guru' ? '👨‍🏫' : '🎒'),
                      authProvider: dData.authProvider || 'email',
                      createdAt: dData.createdAt
                        ? typeof dData.createdAt.toDate === 'function'
                          ? dData.createdAt.toDate().toLocaleDateString('id-ID')
                          : String(dData.createdAt)
                        : '',
                    };
                  });
                  setAllStudentsUsers(
                    userList.filter(
                      (u: AuthUser) => u.role === 'siswa' && isValidStudentEmail(u.email) && !isBogusStudentName(u.name)
                    )
                  );
                },
                (err: any) => {
                  console.warn('Users onSnapshot error:', err);
                }
              );
            } catch (uErr) {
              console.warn('Could not setup users listener:', uErr);
            }

            // 2. Listen to student_progress
            try {
              unsubscribeProgress = onSnapshot(
                collection(db, 'student_progress'),
                (snap: any) => {
                  const pList: StudentLearningProgressDoc[] = snap.docs.map((d: any) => {
                    const pData = d.data();
                    return {
                      uid: d.id,
                      studentName: pData.studentName || 'Siswa',
                      studentEmail: pData.studentEmail || '',
                      studentClass: pData.studentClass || 'XII MIPA 1',
                      completedModules: Array.isArray(pData.completedModules) ? pData.completedModules : [],
                      testedSolutions: Array.isArray(pData.testedSolutions) ? pData.testedSolutions : [],
                      observations: Array.isArray(pData.observations) ? pData.observations : [],
                      highestQuizScore: pData.highestQuizScore ?? 0,
                      totalQuizAttempts: pData.totalQuizAttempts ?? 0,
                      lastQuizResult: pData.lastQuizResult || undefined,
                      overallPercentage: pData.overallPercentage ?? 0,
                      lastActivity: pData.lastActivity || 'Belum ada aktivitas',
                      lastActiveAt: pData.lastActiveAt || '',
                      updatedAt: pData.updatedAt,
                    };
                  });
                  setAllStudentsProgress(
                    pList.filter(
                      (p: StudentLearningProgressDoc) => isValidStudentEmail(p.studentEmail) && !isBogusStudentName(p.studentName)
                    )
                  );
                },
                (err: any) => {
                  console.warn('Student progress onSnapshot error:', err);
                }
              );
            } catch (pErr) {
              console.warn('Could not setup student_progress listener:', pErr);
            }

            // 3. Teacher listens to ALL quiz_submissions
            try {
              const q = query(collection(db, 'quiz_submissions'), orderBy('timestamp', 'desc'));
              unsubscribeSubs = onSnapshot(
                q,
                (snapshot: any) => {
                  setIsFirebaseConnected(true);
                  setIsDataLoading(false);
                  const remoteSubs: QuizSubmission[] = snapshot.docs.map((d: any) => {
                    const data = d.data();
                    return {
                      id: d.id,
                      uid: data.uid,
                      studentName: data.studentName || 'Siswa',
                      studentClass: data.studentClass || 'XII MIPA 1',
                      userEmail: data.userEmail || '',
                      quizTitle: data.quizTitle || 'Kuis Evaluasi Kimia XII',
                      score: data.score ?? 0,
                      totalQuestions: data.totalQuestions ?? 10,
                      percentage: data.percentage ?? 0,
                      correctCount: data.correctCount ?? data.score ?? 0,
                      incorrectCount: data.incorrectCount ?? ((data.totalQuestions ?? 10) - (data.score ?? 0)),
                      answers: data.answers || {},
                      essayAnswers: data.essayAnswers || {},
                      essayFeedback: data.essayFeedback || {},
                      submittedAt: data.submittedAt || '',
                      status: data.status || (data.percentage >= 75 ? 'Lulus' : 'Remedial'),
                      attemptNumber: data.attemptNumber || 1,
                    };
                  });
                  setQuizSubmissions(remoteSubs.filter((s: QuizSubmission) => !isBogusSubmission(s)));
                },
                (err: any) => {
                  console.warn('Firestore quiz_submissions onSnapshot error (Teacher):', err);
                  setIsDataLoading(false);
                }
              );
            } catch (err) {
              console.warn('Could not setup teacher quiz_submissions listener:', err);
              setIsDataLoading(false);
            }
          } else if (db && role === 'siswa') {
            // Student only listens to their OWN quiz submissions
            try {
              const q = query(
                collection(db, 'quiz_submissions'),
                where('uid', '==', firebaseUser.uid)
              );
              unsubscribeSubs = onSnapshot(
                q,
                (snapshot: any) => {
                  setIsFirebaseConnected(true);
                  setIsDataLoading(false);
                  const remoteSubs: QuizSubmission[] = snapshot.docs.map((d: any) => {
                    const data = d.data();
                    return {
                      id: d.id,
                      uid: data.uid,
                      studentName: data.studentName || 'Siswa',
                      studentClass: data.studentClass || 'XII MIPA 1',
                      userEmail: data.userEmail || '',
                      quizTitle: data.quizTitle || 'Kuis Evaluasi Kimia XII',
                      score: data.score ?? 0,
                      totalQuestions: data.totalQuestions ?? 10,
                      percentage: data.percentage ?? 0,
                      correctCount: data.correctCount ?? data.score ?? 0,
                      incorrectCount: data.incorrectCount ?? ((data.totalQuestions ?? 10) - (data.score ?? 0)),
                      answers: data.answers || {},
                      essayAnswers: data.essayAnswers || {},
                      essayFeedback: data.essayFeedback || {},
                      submittedAt: data.submittedAt || '',
                      status: data.status || (data.percentage >= 75 ? 'Lulus' : 'Remedial'),
                      attemptNumber: data.attemptNumber || 1,
                    };
                  });
                  remoteSubs.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
                  setQuizSubmissions(remoteSubs.filter((s: QuizSubmission) => !isBogusSubmission(s)));
                },
                (err: any) => {
                  console.warn('Firestore quiz_submissions onSnapshot error (Student):', err);
                  setIsDataLoading(false);
                }
              );
            } catch (err) {
              console.warn('Could not setup student quiz_submissions listener:', err);
              setIsDataLoading(false);
            }
          }
        } else {
          // Logged out / guest user: cleanup listeners and reset state
          unsubscribeUsers();
          unsubscribeProgress();
          unsubscribeSubs();
          setAllStudentsUsers([]);
          setAllStudentsProgress([]);
          setIsDataLoading(false);
        }
      });
    } else {
      setTimeout(() => setIsDataLoading(false), 0);
    }

    return () => {
      unsubscribeAuth();
      unsubscribeSubs();
      unsubscribeUsers();
      unsubscribeProgress();
    };
  }, []);

  useEffect(() => {
    safeStorage.setJSON(STORAGE_KEY_SESSION, session);
  }, [session]);

  useEffect(() => {
    safeStorage.setItem(STORAGE_KEY_GURU_PIN, guruPin);
  }, [guruPin]);

  useEffect(() => {
    safeStorage.setItem(STORAGE_KEY_SISWA_PIN, siswaPin);
  }, [siswaPin]);

  useEffect(() => {
    safeStorage.setJSON(STORAGE_KEY_QUESTIONS, quizQuestions);
  }, [quizQuestions]);

  useEffect(() => {
    safeStorage.setJSON(STORAGE_KEY_SUBMISSIONS, quizSubmissions);
  }, [quizSubmissions]);

  useEffect(() => {
    safeStorage.setJSON(STORAGE_KEY_USERS, registeredUsers);
  }, [registeredUsers]);

  useEffect(() => {
    safeStorage.setJSON(STORAGE_KEY_STUDENT_PROFILE, studentProfile);
  }, [studentProfile]);

  useEffect(() => {
    if (quizDraft) {
      safeStorage.setJSON(STORAGE_KEY_QUIZ_DRAFT, quizDraft);
    } else {
      safeStorage.removeItem(STORAGE_KEY_QUIZ_DRAFT);
    }
  }, [quizDraft]);

  // Auth Modal Controls
  const openAuthModal = (
    targetRoleOrView?: UserRole | AuthModalView,
    reason: string = '',
    explicitView?: AuthModalView
  ) => {
    if (targetRoleOrView === 'guru' || targetRoleOrView === 'siswa') {
      setAuthTargetRole(targetRoleOrView);
      setAuthInitialView(explicitView || 'login');
    } else if (
      targetRoleOrView === 'login' ||
      targetRoleOrView === 'register' ||
      targetRoleOrView === 'forgot'
    ) {
      setAuthInitialView(targetRoleOrView);
    } else {
      setAuthInitialView('login');
    }
    setAuthReason(reason);
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
    setAuthReason('');
  };

  // Protected Tab Navigation: Strictly enforce authenticated teacher access
  const setActiveTab = useCallback(
    (tab: ActiveTab) => {
      if (tab === 'bank-soal' || tab === 'rekap-nilai') {
        if (!session.isLoggedIn || session.role !== 'guru') {
          openAuthModal(
            'guru',
            'Akses Terbatas: Anda harus masuk menggunakan akun Guru resmi untuk mengakses Panel Guru.'
          );
          return;
        }
      }
      setActiveTabState(tab);
    },
    [session.isLoggedIn, session.role]
  );

  // Login with Email & Password (Firebase Auth + Fallback)
  const loginWithEmail = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; message: string; user?: AuthUser }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPass = password.trim();

    // 1. Authenticate with Firebase Authentication first if configured
    if (isFirebaseConfigured && auth) {
      try {
        const userCred = await signInWithEmailAndPassword(auth, cleanEmail, cleanPass);
        const firebaseUser = userCred.user;
        const isDesignatedTeacher = isDesignatedTeacherEmail(cleanEmail);
        let role: UserRole = isDesignatedTeacher ? 'guru' : 'siswa';
        let name = firebaseUser.displayName || cleanEmail.split('@')[0];
        let studentClass = 'XII MIPA 1';

        if (db) {
          try {
            const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
            if (userDoc.exists()) {
              const data = userDoc.data();
              role = isDesignatedTeacher ? 'guru' : (data.role as UserRole) || role;
              name = data.name || name;
              studentClass = data.studentClass || studentClass;
            } else if (isDesignatedTeacher) {
              await setDoc(doc(db, 'users', firebaseUser.uid), {
                uid: firebaseUser.uid,
                name: name || 'Guru Kimia Utama',
                email: cleanEmail,
                role: 'guru',
                createdAt: serverTimestamp(),
                lastActive: serverTimestamp(),
              });
            }
          } catch (err) {
            console.warn('Could not read user profile from Firestore:', err);
          }
        }

        const loggedUser: AuthUser = {
          id: firebaseUser.uid,
          name,
          email: cleanEmail,
          role,
          studentClass: role === 'siswa' ? studentClass : undefined,
          avatar: role === 'guru' ? '👨‍🏫' : '🎒',
          authProvider: 'email',
          createdAt: new Date().toISOString().split('T')[0],
        };

        setSession({
          uid: firebaseUser.uid,
          role,
          name,
          email: cleanEmail,
          studentClass: role === 'siswa' ? studentClass : undefined,
          avatar: loggedUser.avatar,
          isLoggedIn: true,
          isGuest: false,
          authProvider: 'email',
        });

        setIsFirebaseConnected(true);
        closeAuthModal();

        if (role === 'guru' && (activeTabState === 'kuis' || activeTabState === 'progres')) {
          setActiveTab('bank-soal');
        }

        return {
          success: true,
          message: `Berhasil masuk! Selamat datang, ${name}.`,
          user: loggedUser,
        };
      } catch (error: any) {
        // If Firebase Auth fails, check if an account exists in registeredUsers (offline/fallback)
        const registeredAccount = registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);
        if (registeredAccount && registeredAccount.password) {
          const isPasswordValid = await verifyPassword(cleanPass, registeredAccount.password);
          if (isPasswordValid) {
            setSession({
              uid: registeredAccount.id,
              role: registeredAccount.role,
              name: registeredAccount.name,
              email: registeredAccount.email,
              studentClass: registeredAccount.studentClass,
              avatar: registeredAccount.avatar,
              isLoggedIn: true,
              isGuest: false,
              authProvider: registeredAccount.authProvider,
            });

            closeAuthModal();

            if (registeredAccount.role === 'guru' && (activeTabState === 'kuis' || activeTabState === 'progres')) {
              setActiveTab('bank-soal');
            }

            return {
              success: true,
              message: `Selamat datang kembali, ${registeredAccount.name}!`,
              user: registeredAccount,
            };
          }
        }

        let msg = 'Gagal masuk. Periksa kembali email dan kata sandi Anda.';
        if (
          error?.code === 'auth/invalid-credential' ||
          error?.code === 'auth/wrong-password' ||
          error?.code === 'auth/user-not-found'
        ) {
          msg = 'Email atau kata sandi tidak sesuai. Silakan periksa kembali.';
        } else if (error?.code === 'auth/invalid-email') {
          msg = 'Format alamat email tidak valid.';
        } else if (error?.code === 'auth/too-many-requests') {
          msg = 'Terlalu banyak percobaan gagal. Silakan coba lagi nanti.';
        }
        return { success: false, message: msg };
      }
    }

    // 2. Fallback when Firebase is not configured
    const registeredAccount = registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    if (registeredAccount && registeredAccount.password) {
      const isPasswordValid = await verifyPassword(cleanPass, registeredAccount.password);
      if (isPasswordValid) {
        if (!registeredAccount.password.startsWith('sha256:') && !registeredAccount.password.startsWith('hash:')) {
          const hashed = await hashPassword(cleanPass);
          setRegisteredUsers((prev) =>
            prev.map((u) => (u.id === registeredAccount.id ? { ...u, password: hashed } : u))
          );
        }

        setSession({
          uid: registeredAccount.id,
          role: registeredAccount.role,
          name: registeredAccount.name,
          email: registeredAccount.email,
          studentClass: registeredAccount.studentClass,
          avatar: registeredAccount.avatar,
          isLoggedIn: true,
          isGuest: false,
          authProvider: registeredAccount.authProvider,
        });

        closeAuthModal();

        if (registeredAccount.role === 'guru' && (activeTabState === 'kuis' || activeTabState === 'progres')) {
          setActiveTab('bank-soal');
        }

        return {
          success: true,
          message: `Selamat datang kembali, ${registeredAccount.name}!`,
          user: registeredAccount,
        };
      }
    }

    return {
      success: false,
      message: 'Email atau kata sandi tidak ditemukan di sistem.',
    };
  };

  // Register new User (Firebase Auth + Firestore Profile + Fallback)
  const registerWithEmail = async (
    name: string,
    email: string,
    password: string,
    role: UserRole,
    studentClass?: string
  ): Promise<{ success: boolean; message: string; user?: AuthUser }> => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanPass = password.trim();

    if (!cleanName || !cleanEmail || !cleanPass) {
      return {
        success: false,
        message: 'Mohon lengkapi semua kolom pendaftaran.',
      };
    }

    if (role === 'guru' && !isDesignatedTeacherEmail(cleanEmail)) {
      return {
        success: false,
        message: `Pendaftaran akun Guru dibatasi. Hanya email resmi terverifikasi (${DESIGNATED_TEACHER_EMAIL}) yang memiliki hak akses Guru.`,
      };
    }

    // 1. Firebase Authentication & Firestore Registration
    if (isFirebaseConfigured && auth) {
      try {
        const userCred = await createUserWithEmailAndPassword(auth, cleanEmail, cleanPass);
        const firebaseUser = userCred.user;
        await updateProfile(firebaseUser, { displayName: cleanName });

        const userProfileData = {
          uid: firebaseUser.uid,
          name: cleanName,
          email: cleanEmail,
          role,
          studentClass: role === 'siswa' ? studentClass || 'XII MIPA 1' : null,
          createdAt: serverTimestamp(),
        };

        if (db) {
          try {
            await setDoc(doc(db, 'users', firebaseUser.uid), userProfileData);
          } catch (err) {
            console.warn('Could not write user profile to Firestore:', err);
          }
        }

        const newUser: AuthUser = {
          id: firebaseUser.uid,
          name: cleanName,
          email: cleanEmail,
          role,
          studentClass: role === 'siswa' ? studentClass || 'XII MIPA 1' : undefined,
          avatar: role === 'guru' ? '👨‍🏫' : '🎒',
          authProvider: 'email',
          createdAt: new Date().toISOString().split('T')[0],
        };

        setRegisteredUsers((prev) => [newUser, ...prev]);

        setSession({
          uid: firebaseUser.uid,
          role: newUser.role,
          name: newUser.name,
          email: newUser.email,
          studentClass: newUser.studentClass,
          avatar: newUser.avatar,
          isLoggedIn: true,
          isGuest: false,
          authProvider: 'email',
        });

        setIsFirebaseConnected(true);
        closeAuthModal();

        if (role === 'guru') {
          setActiveTab('bank-soal');
        }

        return {
          success: true,
          message: `Pendaftaran berhasil! Akun Anda aktif di database Firebase.`,
          user: newUser,
        };
      } catch (error: any) {
        let msg = 'Gagal mendaftar akun di Firebase.';
        if (error?.code === 'auth/email-already-in-use') {
          msg = 'Email ini sudah terdaftar di sistem! Silakan langsung masuk.';
        } else if (error?.code === 'auth/weak-password') {
          msg = 'Kata sandi minimal 6 karakter demi keamanan akun Anda.';
        } else if (error?.code === 'auth/invalid-email') {
          msg = 'Format alamat email tidak valid.';
        }
        return { success: false, message: msg };
      }
    }

    // 2. Fallback to local storage if Firebase is not yet ready
    const existing = registeredUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return {
        success: false,
        message: 'Email ini sudah terdaftar! Silakan langsung masuk.',
      };
    }

    const hashedPassword = await hashPassword(cleanPass);
    const newUser: AuthUser = {
      id: `user_${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      role,
      studentClass: role === 'siswa' ? studentClass || 'XII MIPA 1' : undefined,
      avatar: role === 'guru' ? '👨‍🏫' : '🎒',
      authProvider: 'email',
      createdAt: new Date().toISOString().split('T')[0],
    };

    setRegisteredUsers((prev) => [newUser, ...prev]);

    setSession({
      role: newUser.role,
      name: newUser.name,
      email: newUser.email,
      studentClass: newUser.studentClass,
      avatar: newUser.avatar,
      isLoggedIn: true,
      authProvider: 'email',
    });

    closeAuthModal();

    if (role === 'guru') {
      setActiveTab('bank-soal');
    }

    return {
      success: true,
      message: `Pendaftaran berhasil! Selamat datang, ${newUser.name}.`,
      user: newUser,
    };
  };

  // Login with Google (Real Firebase Google Sign-In Only)
  const loginWithGoogle = async (): Promise<{ success: boolean; message: string; user?: AuthUser }> => {
    // Real Firebase Google Auth Popup
    if (isFirebaseConfigured && auth) {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const firebaseUser = result.user;
        const isDesignatedTeacher = isDesignatedTeacherEmail(firebaseUser.email);
        let role: UserRole = isDesignatedTeacher ? 'guru' : 'siswa';
        let studentClass = 'XII MIPA 1';
        let name = firebaseUser.displayName || firebaseUser.email?.split('@')[0] || (isDesignatedTeacher ? 'Guru Kimia Utama' : 'Pengguna Google');

        if (db) {
          try {
            const userDocRef = doc(db, 'users', firebaseUser.uid);
            const userDoc = await getDoc(userDocRef);
            if (userDoc.exists()) {
              const data = userDoc.data();
              role = isDesignatedTeacher ? 'guru' : (data.role as UserRole) || role;
              studentClass = data.studentClass || studentClass;
              name = data.name || name;
            } else {
              // Create user record in Firestore
              await setDoc(userDocRef, {
                uid: firebaseUser.uid,
                name,
                email: firebaseUser.email,
                role,
                studentClass: role === 'siswa' ? studentClass : null,
                createdAt: serverTimestamp(),
                lastActive: serverTimestamp(),
              });
            }
          } catch (err) {
            console.warn('Could not save google user profile in Firestore:', err);
          }
        }

        const user: AuthUser = {
          id: firebaseUser.uid,
          name,
          email: firebaseUser.email || '',
          role,
          studentClass: role === 'siswa' ? studentClass : undefined,
          avatar: role === 'guru' ? '👩‍🏫' : '👨‍🎓',
          authProvider: 'google',
          createdAt: new Date().toISOString().split('T')[0],
        };

        setSession({
          uid: firebaseUser.uid,
          role: user.role,
          name: user.name,
          email: user.email,
          studentClass: user.studentClass,
          avatar: user.avatar,
          isLoggedIn: true,
          isGuest: false,
          authProvider: 'google',
        });

        setIsFirebaseConnected(true);
        closeAuthModal();

        if (role === 'guru') {
          setActiveTab('bank-soal');
        }

        return {
          success: true,
          message: `Berhasil masuk dengan akun Google: ${firebaseUser.email}`,
          user,
        };
      } catch (error: any) {
        if (
          error?.code === 'auth/popup-closed-by-user' ||
          error?.code === 'auth/cancelled-popup-request'
        ) {
          return { success: false, message: 'Jendela login Google ditutup sebelum selesai.' };
        }
        console.warn('Google Sign-In popup error:', error);
        return { success: false, message: error?.message || 'Gagal masuk dengan Google.' };
      }
    }

    return {
      success: false,
      message: 'Layanan Google Sign-In memerlukan konfigurasi Firebase aktif. Silakan daftar atau masuk menggunakan formulir email akun asli Anda.',
    };
  };

  // Reset Password with Email (Firebase sendPasswordResetEmail + Fallback)
  const resetPasswordWithEmail = async (
    email: string,
    newPassword?: string
  ): Promise<{ success: boolean; message: string }> => {
    const cleanEmail = email.trim().toLowerCase();

    // 1. Firebase Password Reset Email
    if (isFirebaseConfigured && auth) {
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        return {
          success: true,
          message: `Link reset kata sandi telah dikirimkan ke email ${cleanEmail}. Silakan periksa inbox/spam.`,
        };
      } catch (error: any) {
        if (error?.code === 'auth/user-not-found') {
          return { success: false, message: 'Email tidak ditemukan di sistem Firebase.' };
        } else if (error?.code === 'auth/invalid-email') {
          return { success: false, message: 'Format alamat email tidak valid.' };
        }
        console.warn('Firebase sendPasswordResetEmail error:', error);
      }
    }

    // 2. Local Fallback for mock accounts
    const cleanPass = newPassword ? newPassword.trim() : '';
    if (cleanPass && cleanPass.length < 6) {
      return {
        success: false,
        message: 'Kata sandi baru minimal 6 karakter!',
      };
    }

    const index = registeredUsers.findIndex((u) => u.email.toLowerCase() === cleanEmail);
    if (index === -1) {
      return {
        success: false,
        message: 'Email tidak ditemukan di sistem! Pastikan email sudah terdaftar.',
      };
    }

    if (cleanPass) {
      const hashedPassword = await hashPassword(cleanPass);
      setRegisteredUsers((prev) => {
        const updated = [...prev];
        updated[index] = {
          ...updated[index],
          password: hashedPassword,
        };
        return updated;
      });
    }

    return {
      success: true,
      message: 'Kata sandi berhasil diperbarui! Silakan masuk menggunakan kata sandi baru Anda.',
    };
  };

  // Role switcher: Protected teacher access
  const switchRole = (targetRole: UserRole, targetTab?: ActiveTab) => {
    if (targetRole === 'guru') {
      if (!session.isLoggedIn || session.role !== 'guru') {
        openAuthModal('guru', 'Akses Bank Soal dan Rekap Nilai memerlukan login akun Guru resmi.');
        return;
      }
    }

    setSession((prev) => {
      const defaultName =
        targetRole === 'guru' ? 'Guru Kimia' : 'Siswa Kimia (Mode Bebas)';
      return {
        ...prev,
        role: targetRole,
        name: prev.isLoggedIn ? prev.name : defaultName,
        studentClass: targetRole === 'guru' ? undefined : (prev.studentClass || 'XII MIPA 1'),
      };
    });

    if (targetTab) {
      setActiveTab(targetTab);
    } else if (targetRole === 'guru' && (activeTabState === 'kuis' || activeTabState === 'progres')) {
      setActiveTabState('bank-soal');
    } else if (targetRole === 'siswa' && (activeTabState === 'bank-soal' || activeTabState === 'rekap-nilai')) {
      setActiveTabState('beranda');
    }
  };

  // Verifiable verifyAndSwitchRole with teacher login requirement
  const verifyAndSwitchRole = (
    targetRole: UserRole,
    _enteredPin?: string,
    name?: string,
    studentClass?: string
  ): { success: boolean; message: string } => {
    if (targetRole === 'guru') {
      if (!session.isLoggedIn || session.role !== 'guru') {
        openAuthModal(
          'guru',
          'Akses Terbatas: Masuk menggunakan akun Guru resmi untuk mengakses Panel Guru.'
        );
        return {
          success: false,
          message: 'Akses ditolak: Masuk menggunakan akun Guru resmi.',
        };
      }
    }

    setSession((prev) => ({
      ...prev,
      role: targetRole,
      name: name?.trim() || prev.name,
      studentClass: targetRole === 'guru' ? undefined : (studentClass?.trim() || prev.studentClass),
    }));

    if (name && name.trim()) {
      updateSessionProfile(name.trim(), studentClass);
    }
    closeAuthModal();

    return {
      success: true,
      message: `Berhasil beralih ke peran ${targetRole === 'guru' ? 'Guru Kimia' : 'Siswa'}!`,
    };
  };

  const continueAsGuest = (targetTab?: ActiveTab) => {
    setSession({
      role: 'siswa',
      name: 'Tamu / Pengunjung',
      studentClass: undefined,
      isLoggedIn: false,
      isGuest: true,
    });
    if (targetTab) {
      setActiveTab(targetTab);
    }
  };

  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      try {
        await signOut(auth);
      } catch (e) {
        console.warn('Firebase signOut error:', e);
      }
    }
    setSession({
      role: 'siswa',
      name: 'Tamu / Pengunjung',
      studentClass: undefined,
      isLoggedIn: false,
      isGuest: true,
    });
    setActiveTabState('beranda');
  };

  const updateStudentProfile = async (profileData: Partial<StudentProfile>) => {
    const updated: StudentProfile = {
      ...studentProfile,
      ...profileData,
      updatedAt: new Date().toISOString(),
    };
    setStudentProfile(updated);

    if (session.role === 'siswa') {
      setSession((prev) => ({
        ...prev,
        name: updated.name || prev.name,
        studentClass: updated.studentClass !== undefined ? updated.studentClass : prev.studentClass,
        avatar: updated.avatar || prev.avatar,
      }));
    }

    const currentUid = session.uid || auth?.currentUser?.uid;
    if (isFirebaseConfigured && db && currentUid) {
      try {
        await setDoc(
          doc(db, 'users', currentUid),
          {
            name: updated.name,
            studentClass: updated.studentClass,
            schoolName: updated.schoolName || null,
            nisn: updated.nisn || null,
            avatar: updated.avatar || null,
            bio: updated.bio || null,
            studentProfile: updated,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch (err) {
        console.warn('Failed to sync student profile to Firestore:', err);
      }
    }
  };

  const saveQuizDraft = useCallback((draftUpdate: Partial<QuizDraft>) => {
    setQuizDraft((prev) => {
      const merged: QuizDraft = {
        userAnswers: draftUpdate.userAnswers !== undefined ? draftUpdate.userAnswers : (prev?.userAnswers || {}),
        currentIndex: draftUpdate.currentIndex !== undefined ? draftUpdate.currentIndex : (prev?.currentIndex || 0),
        isSubmitted: draftUpdate.isSubmitted !== undefined ? draftUpdate.isSubmitted : (prev?.isSubmitted || false),
        score: draftUpdate.score !== undefined ? draftUpdate.score : prev?.score,
        totalQuestions: draftUpdate.totalQuestions !== undefined ? draftUpdate.totalQuestions : prev?.totalQuestions,
        percentage: draftUpdate.percentage !== undefined ? draftUpdate.percentage : prev?.percentage,
        updatedAt: new Date().toISOString(),
      };
      return merged;
    });
  }, []);

  const clearQuizDraft = useCallback(() => {
    setQuizDraft(null);
  }, []);

  const updateSessionProfile = (name: string, studentClass?: string) => {
    const cleanName = name.trim();
    const cleanClass = studentClass !== undefined ? studentClass.trim() : undefined;
    setSession((prev) => ({
      ...prev,
      name: cleanName || prev.name,
      studentClass: cleanClass !== undefined ? cleanClass : prev.studentClass,
    }));

    if (session.role === 'siswa') {
      updateStudentProfile({
        name: cleanName || studentProfile.name,
        studentClass: cleanClass !== undefined ? cleanClass : studentProfile.studentClass,
      });
    }
  };

  const updateGuruPin = (oldPin: string, newPin: string): { success: boolean; message: string } => {
    if (oldPin.trim() !== guruPin.trim()) {
      return { success: false, message: 'PIN lama Guru tidak sesuai!' };
    }
    if (newPin.trim().length < 4) {
      return { success: false, message: 'PIN baru minimal 4 karakter/angka!' };
    }
    setGuruPin(newPin.trim());
    return { success: true, message: 'PIN Guru berhasil diperbarui!' };
  };

  const updateSiswaPin = (oldPin: string, newPin: string): { success: boolean; message: string } => {
    if (oldPin.trim() !== siswaPin.trim()) {
      return { success: false, message: 'PIN lama Siswa tidak sesuai!' };
    }
    if (newPin.trim().length < 4) {
      return { success: false, message: 'PIN baru minimal 4 karakter/angka!' };
    }
    setSiswaPin(newPin.trim());
    return { success: true, message: 'PIN Siswa berhasil diperbarui!' };
  };

  // Learning Progress Handlers with Cloud Firestore Real-Time Sync
  const toggleModuleCompleted = (moduleId: string) => {
    const mod = LEARNING_MODULES.find((m) => m.id === moduleId);
    const modTitle = mod ? mod.title : moduleId;

    setProgress((prev) => {
      const exists = prev.completedModules.includes(moduleId);
      const nextModules = exists
        ? prev.completedModules.filter((id) => id !== moduleId)
        : [...prev.completedModules, moduleId];
      const updated: UserProgress = { ...prev, completedModules: nextModules };

      const desc = exists
        ? `Membatalkan tanda selesai: ${modTitle}`
        : `Menyelesaikan bab materi: ${modTitle}`;
      syncProgressToFirestore(updated, desc);
      return updated;
    });
  };

  const markSolutionTested = (solutionId: string) => {
    setProgress((prev) => {
      if (prev.testedSolutions.includes(solutionId)) return prev;
      const updated: UserProgress = {
        ...prev,
        testedSolutions: [...prev.testedSolutions, solutionId],
      };
      syncProgressToFirestore(updated, `Menguji larutan di lab virtual: ${solutionId}`);
      return updated;
    });
  };

  const addLabRecord = (record: Omit<LabObservationRecord, 'id' | 'timestamp'>) => {
    const newRecord: LabObservationRecord = {
      ...record,
      id: 'rec_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };
    setProgress((prev) => {
      const updated: UserProgress = {
        ...prev,
        observations: [newRecord, ...prev.observations],
        testedSolutions: prev.testedSolutions.includes(record.solutionId)
          ? prev.testedSolutions
          : [...prev.testedSolutions, record.solutionId],
      };
      syncProgressToFirestore(
        updated,
        `Mencatat jurnal praktikum larutan ${record.solutionName} (${record.bulbObservation})`
      );
      return updated;
    });
  };

  const deleteLabRecord = (recordId: string) => {
    setProgress((prev) => {
      const updated: UserProgress = {
        ...prev,
        observations: prev.observations.filter((r) => r.id !== recordId),
      };
      syncProgressToFirestore(updated, 'Menghapus catatan pengamatan lab');
      return updated;
    });
  };

  const saveQuizResult = (score: number, total: number) => {
    const percentage = Math.round((score / total) * 100);
    try {
      setProgress((prev) => {
        const newHighest = Math.max(prev.highestQuizScore, percentage);
        const updated: UserProgress = {
          ...prev,
          highestQuizScore: newHighest,
          totalQuizAttempts: prev.totalQuizAttempts + 1,
          lastQuizResult: {
            score,
            total,
            percentage,
            date: new Date().toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            }),
          },
        };
        syncProgressToFirestore(
          updated,
          `Menyelesaikan kuis evaluasi: Nilai ${percentage} (${score}/${total} benar)`
        );
        return updated;
      });
    } catch (e) {
      console.warn('Failed to update quiz progress state:', e);
    }

    // Emergency backup in safeSession to guarantee no data loss
    try {
      safeStorage.setJSON('chemlearn_last_quiz_backup', {
        score,
        total,
        percentage,
        timestamp: new Date().toISOString(),
      });
    } catch {
      // Ignore
    }
  };

  const resetAllProgress = () => {
    setProgress(defaultProgress);
    const key = getProgressStorageKey(session.email, session.uid);
    safeStorage.removeItem(key);
  };

  // Bank Soal Management (Guru) - Protected operations
  const addQuizQuestion = (question: Omit<QuizQuestion, 'id'>) => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk menambah soal.');
      return;
    }
    const newId = quizQuestions.length > 0 ? Math.max(...quizQuestions.map((q) => q.id)) + 1 : 1;
    const newQuestion: QuizQuestion = {
      ...question,
      id: newId,
    };
    setQuizQuestions((prev) => [...prev, newQuestion]);
  };

  const updateQuizQuestion = (question: QuizQuestion) => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk memperbarui soal.');
      return;
    }
    setQuizQuestions((prev) => prev.map((q) => (q.id === question.id ? question : q)));
  };

  const deleteQuizQuestion = (id: number) => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk menghapus soal.');
      return;
    }
    setQuizQuestions((prev) => prev.filter((q) => q.id !== id));
  };

  const resetQuizQuestionsToDefault = () => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk mereset bank soal.');
      return;
    }
    setQuizQuestions(QUIZ_QUESTIONS);
    safeStorage.removeItem(STORAGE_KEY_QUESTIONS);
  };

  // Rekap Nilai Management (Guru) - Local + Cloud Firestore Sync
  const addQuizSubmission = async (
    submission: Omit<QuizSubmission, 'id' | 'submittedAt'>
  ) => {
    const now = new Date();
    const formattedDate = `${now.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}, ${now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;

    const currentUid = session.uid || auth?.currentUser?.uid || undefined;
    const localId = 'sub_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const newSub: QuizSubmission = {
      ...submission,
      id: localId,
      uid: currentUid,
      userEmail: submission.userEmail || session.email || undefined,
      submittedAt: formattedDate,
    };
    setQuizSubmissions((prev) => [newSub, ...prev]);

    // Cloud Firestore Persistence
    if (isFirebaseConfigured && db) {
      try {
        await addDoc(collection(db, 'quiz_submissions'), {
          studentName: submission.studentName,
          studentClass: submission.studentClass,
          userEmail: submission.userEmail || session.email || '',
          uid: currentUid || 'guest',
          quizTitle: submission.quizTitle || 'Kuis Evaluasi Kimia XII',
          score: submission.score,
          totalQuestions: submission.totalQuestions,
          percentage: submission.percentage,
          correctCount: submission.correctCount ?? submission.score,
          incorrectCount: submission.incorrectCount ?? (submission.totalQuestions - submission.score),
          answers: submission.answers || {},
          essayAnswers: submission.essayAnswers || {},
          status: submission.status,
          attemptNumber: submission.attemptNumber ?? 1,
          submittedAt: formattedDate,
          timestamp: serverTimestamp(),
        });

        // Also update student's activity progress log in student_progress
        if (currentUid && session.role !== 'guru') {
          syncProgressToFirestore(
            progress,
            `Mengerjakan kuis evaluasi: Nilai ${submission.percentage}% (${submission.score}/${submission.totalQuestions} Benar)`
          );
        }
      } catch (err) {
        console.warn('Could not save submission to Firestore:', err);
      }
    }
  };

  const deleteQuizSubmission = async (id: string) => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk menghapus rekap nilai.');
      return;
    }
    setQuizSubmissions((prev) => prev.filter((s) => s.id !== id));
    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, 'quiz_submissions', id));
      } catch (err) {
        console.warn('Could not delete submission from Firestore:', err);
      }
    }
  };

  const resetQuizSubmissionsToDefault = () => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk mereset data nilai.');
      return;
    }
    setQuizSubmissions(defaultSubmissions);
  };

  const clearAllQuizSubmissions = () => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      openAuthModal('guru', 'Operasi ditolak. Masuk sebagai Guru untuk mengosongkan nilai.');
      return;
    }
    setQuizSubmissions([]);
  };

  const gradeEssaySubmission = async (
    submissionId: string,
    questionId: number,
    score: number,
    notes: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      return { success: false, message: 'Hanya akun Guru yang dapat menilai jawaban essay.' };
    }
    if (isFirebaseConfigured && db) {
      try {
        const subRef = doc(db, 'quiz_submissions', submissionId);
        await updateDoc(subRef, {
          [`essayFeedback.${questionId}`]: {
            score,
            notes,
            gradedAt: new Date().toISOString(),
            gradedBy: session.name || 'Guru',
          },
        });
        return { success: true, message: 'Nilai dan evaluasi essay berhasil disimpan ke Firestore!' };
      } catch (err: any) {
        console.warn('Failed to grade essay submission in Firestore:', err);
        return { success: false, message: 'Gagal memperbarui nilai di Firestore: ' + (err.message || '') };
      }
    }
    return { success: false, message: 'Layanan Firestore tidak aktif.' };
  };

  // Bersihkan data akun bodong dan sampel dummy dari storage lokal dan Firestore
  const cleanBogusData = async (): Promise<{ success: boolean; message: string; deletedCount: number }> => {
    if (!session.isLoggedIn || session.role !== 'guru') {
      return { success: false, message: 'Hanya akun Guru yang berhak membersihkan data.', deletedCount: 0 };
    }

    let deleted = 0;

    // 1. Bersihkan cache lokal
    safeStorage.removeItem(STORAGE_KEY_SUBMISSIONS);
    safeStorage.removeItem('chemlearn_last_quiz_backup');
    const localUsers = safeStorage.getJSON<AuthUser[]>(STORAGE_KEY_USERS, []);
    const cleanLocalUsers = localUsers.filter((u) => isValidStudentEmail(u.email) && !isBogusStudentName(u.name));
    safeStorage.setJSON(STORAGE_KEY_USERS, cleanLocalUsers);
    setRegisteredUsers(cleanLocalUsers);

    // 2. Bersihkan dari Cloud Firestore jika terhubung
    if (isFirebaseConfigured && db) {
      try {
        const subSnap = await getDocs(collection(db, 'quiz_submissions'));
        for (const d of subSnap.docs) {
          const data = d.data();
          const isMockId = LEGACY_MOCK_SUBMISSION_IDS.includes(d.id);
          const isMock = isMockId || data.userEmail === 'siswa@chemlearn.id' || data.userEmail === 'guru@chemlearn.id' || isBogusStudentName(data.studentName);
          if (isMock) {
            await deleteDoc(doc(db, 'quiz_submissions', d.id));
            deleted++;
          }
        }

        const progSnap = await getDocs(collection(db, 'student_progress'));
        for (const d of progSnap.docs) {
          const data = d.data();
          const isMock = data.studentEmail === 'siswa@chemlearn.id' || data.studentEmail === 'guru@chemlearn.id' || isBogusStudentName(data.studentName);
          if (isMock) {
            await deleteDoc(doc(db, 'student_progress', d.id));
            deleted++;
          }
        }

        const usersSnap = await getDocs(collection(db, 'users'));
        for (const d of usersSnap.docs) {
          const data = d.data();
          if (!isDesignatedTeacherEmail(data.email)) {
            const isMock = data.email === 'siswa@chemlearn.id' || data.email === 'guru@chemlearn.id' || isBogusStudentName(data.name);
            if (isMock) {
              await deleteDoc(doc(db, 'users', d.id));
              deleted++;
            }
          }
        }
      } catch (err: any) {
        console.warn('Error purging bogus data from Firestore:', err);
      }
    }

    await refreshStudentData();
    return {
      success: true,
      message: `Pembersihan selesai. Seluruh data akun bodong dan sampel dummy telah dibersihkan (${deleted} entri dihapus).`,
      deletedCount: deleted,
    };
  };

  // Overall progress percentage calculation
  const totalModules = LEARNING_MODULES.length;
  const moduleScore = (progress.completedModules.length / totalModules) * 40;
  const labScore = Math.min(30, (progress.testedSolutions.length / 5) * 30);
  const quizScore = (progress.highestQuizScore / 100) * 30;
  const overallPercentage = Math.round(moduleScore + labScore + quizScore);

  return (
    <ProgressContext.Provider
      value={{
        activeTab: activeTabState,
        setActiveTab,
        progress,
        toggleModuleCompleted,
        markSolutionTested,
        addLabRecord,
        deleteLabRecord,
        saveQuizResult,
        resetAllProgress,
        overallPercentage,

        isFirebaseConfigured,
        isFirebaseConnected,

        session,
        guruPin,
        siswaPin,
        authModalOpen,
        authTargetRole,
        authInitialView,
        authReason,
        openAuthModal,
        closeAuthModal,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        resetPasswordWithEmail,
        registeredUsers,
        continueAsGuest,
        switchRole,
        verifyAndSwitchRole,
        logout,
        updateSessionProfile,
        updateGuruPin,
        updateSiswaPin,

        studentProfile,
        updateStudentProfile,
        quizDraft,
        saveQuizDraft,
        clearQuizDraft,

        quizQuestions,
        addQuizQuestion,
        updateQuizQuestion,
        deleteQuizQuestion,
        resetQuizQuestionsToDefault,

        quizSubmissions,
        addQuizSubmission,
        deleteQuizSubmission,
        resetQuizSubmissionsToDefault,
        clearAllQuizSubmissions,

        allStudentsProgress,
        allStudentsUsers,
        isDataLoading,
        refreshStudentData,
        gradeEssaySubmission,
        cleanBogusData,
      }}
    >
      {children}
    </ProgressContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useProgress = () => {
  const context = useContext(ProgressContext);
  if (!context) {
    throw new Error('useProgress must be used within a ProgressProvider');
  }
  return context;
};
