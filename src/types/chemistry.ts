export type ElectrolyteType = 'strong' | 'weak' | 'none';

export interface ParticleDef {
  label: string;
  type: 'cation' | 'anion' | 'neutral' | 'water';
  color: string;
}

export interface Solution {
  id: string;
  name: string;
  chemicalFormula: string;
  category: ElectrolyteType;
  categoryLabel: string;
  alpha: number; // Degree of ionization
  alphaText: string;
  bulbStatus: 'bright' | 'dim' | 'off';
  bulbLabel: string;
  gasBubbles: 'many' | 'few' | 'none';
  gasBubblesLabel: string;
  ionizationEquation: string;
  scientificExplanation: string;
  particles: {
    cations: string[];
    anions: string[];
    molecules: string[];
  };
  liquidColor: string; // CSS color string for the beaker liquid
  description: string;
  practicalUse: string;
}

export interface MaterialSection {
  id: string;
  title: string;
  content: string[];
  formulaBox?: {
    title: string;
    formula: string;
    description: string;
  };
  keyTakeaway?: string;
  comparisonTable?: {
    headers: string[];
    rows: string[][];
  };
}

export interface MaterialReference {
  id: string;
  author: string;
  year: number | string;
  title: string;
  source: string;
  edition?: string;
  pages?: string;
  category: 'Buku Teks SMA' | 'Buku Teks Universitas' | 'Modul Kemendikbud' | 'Publikasi Ilmiah';
  description?: string;
  link?: string;
}

export interface MaterialModule {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  iconName: string;
  estimatedMinutes: number;
  sections: MaterialSection[];
  summary: string[];
  references?: MaterialReference[];
}

export interface QuizQuestion {
  id: number;
  question: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topic: string;
  difficulty: 'Dasar' | 'Menengah' | 'HOTS';
}

export interface LabObservationRecord {
  id: string;
  timestamp: string;
  solutionId: string;
  solutionName: string;
  chemicalFormula: string;
  concentration: string;
  bulbObservation: string;
  bubbleObservation: string;
  conclusion: string;
}

export interface UserProgress {
  completedModules: string[];
  testedSolutions: string[];
  highestQuizScore: number;
  totalQuizAttempts: number;
  lastQuizResult?: {
    score: number;
    total: number;
    percentage: number;
    date: string;
  };
  observations: LabObservationRecord[];
}

export type UserRole = 'siswa' | 'guru';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  studentClass?: string;
  avatar?: string;
  authProvider: 'email' | 'google';
  createdAt: string;
}

export type AuthModalView = 'login' | 'register' | 'forgot';

export interface UserSession {
  uid?: string;
  role: UserRole;
  name: string;
  email?: string;
  avatar?: string;
  studentClass?: string;
  isLoggedIn: boolean;
  isGuest?: boolean;
  authProvider?: 'email' | 'google';
}

export interface QuizSubmission {
  id: string;
  uid?: string;
  studentName: string;
  studentClass: string;
  userEmail?: string;
  quizTitle?: string;
  score: number;
  totalQuestions: number;
  percentage: number;
  correctCount?: number;
  incorrectCount?: number;
  answers?: Record<number, number>;
  essayAnswers?: Record<number, string>;
  essayFeedback?: Record<number, { score: number; notes: string }>;
  submittedAt: string;
  status: 'Lulus' | 'Remedial';
  attemptNumber?: number;
}

export interface StudentLearningProgressDoc {
  uid: string;
  studentName: string;
  studentEmail?: string;
  studentClass: string;
  completedModules: string[];
  testedSolutions: string[];
  observations: LabObservationRecord[];
  highestQuizScore: number;
  totalQuizAttempts: number;
  lastQuizResult?: {
    score: number;
    total: number;
    percentage: number;
    date: string;
  };
  overallPercentage: number;
  lastActivity: string;
  lastActiveAt?: string;
  updatedAt?: any;
}

export interface StudentProfile {
  uid?: string;
  name: string;
  studentClass: string;
  nisn?: string;
  schoolName?: string;
  email?: string;
  avatar?: string;
  bio?: string;
  updatedAt?: string;
}

export interface QuizDraft {
  userAnswers: Record<number, number>;
  currentIndex: number;
  isSubmitted: boolean;
  score?: number;
  totalQuestions?: number;
  percentage?: number;
  updatedAt?: string;
}


