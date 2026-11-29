import React, { useState, useMemo } from 'react';
import {
  GraduationCap,
  Printer,
  Search,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Trash2,
  TrendingUp,
  Award,
  Users,
  AlertTriangle,
  X,
  FileSpreadsheet,
  PlusCircle,
  BookOpen,
  FlaskConical,
  Eye,
  RefreshCw,
  Clock,
  Mail,
  UserCheck,
  ClipboardList,
  Check,
  Save,
  Activity,
} from 'lucide-react';
import { useProgress } from '../../context/ProgressContext';
import { useAccessibleDialog } from '../../hooks/useAccessibleDialog';
import { LEARNING_MODULES } from '../../data/materials';
import type { QuizSubmission, StudentLearningProgressDoc } from '../../types/chemistry';

const KKM_SCORE = 75;

const isValidStudentEmail = (email?: string | null): boolean => {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!emailRegex.test(clean)) return false;
  if (clean === 'k91714878@gmail.com' || clean === 'k91712878@gmail.com') return false;
  if (
    clean.endsWith('@chemlearn.id') ||
    clean.endsWith('@example.com') ||
    clean.endsWith('@test.com') ||
    clean.endsWith('@mock.com')
  ) {
    return false;
  }
  return true;
};

const isBogusStudentName = (name?: string | null): boolean => {
  if (!name) return true;
  const clean = name.trim().toLowerCase();
  const mockNames = [
    'budi santoso',
    'bella safitri',
    'dimas pratama',
    'siti nurhaliza',
    'rizky ramadhan',
    'nabila putri',
    'fajar hidayat',
    'ahmad fauzi',
    'dra. siti aminah, m.pd',
    'putri ayu wandira',
    'siswa kimia (mode bebas)',
    'tamu / pengunjung',
    'pengguna google',
  ];
  return mockNames.includes(clean);
};

interface AggregatedStudent {
  uid: string;
  name: string;
  email: string;
  studentClass: string;
  avatar: string;
  completedModules: string[];
  testedSolutions: string[];
  observations: any[];
  highestQuizScore: number;
  totalQuizAttempts: number;
  overallPercentage: number;
  lastActivity: string;
  lastActiveAt: string;
  submissions: QuizSubmission[];
}

export const GradeRecapSection: React.FC = () => {
  const {
    quizSubmissions,
    deleteQuizSubmission,
    clearAllQuizSubmissions,
    addQuizSubmission,
    quizQuestions,
    allStudentsProgress,
    allStudentsUsers,
    isDataLoading,
    refreshStudentData,
    gradeEssaySubmission,
    cleanBogusData,
    isFirebaseConnected,
  } = useProgress();

  // Active view switcher
  const [activeView, setActiveView] = useState<'ringkasan' | 'daftar-murid' | 'rekap-kuis'>('ringkasan');

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Lulus' | 'Remedial'>('all');
  const [studentProgressFilter, setStudentProgressFilter] = useState<'all' | 'selesai' | 'progres' | 'belum'>('all');
  const [sortBy, setSortBy] = useState<'date' | 'score-desc' | 'score-asc' | 'name'>('date');

  // Modals state
  const [showClearModal, setShowClearModal] = useState<boolean>(false);
  const clearDialogRef = useAccessibleDialog(showClearModal, () => setShowClearModal(false));

  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const addDialogRef = useAccessibleDialog(showAddModal, () => setShowAddModal(false));

  // Purge bogus / mock data state
  const [isCleaning, setIsCleaning] = useState<boolean>(false);

  // Student Detail Modal state
  const [selectedStudent, setSelectedStudent] = useState<AggregatedStudent | null>(null);
  const studentDetailDialogRef = useAccessibleDialog(Boolean(selectedStudent), () => setSelectedStudent(null));

  // Quiz Per-Question Review Modal state
  const [reviewSubmission, setReviewSubmission] = useState<QuizSubmission | null>(null);
  const reviewDialogRef = useAccessibleDialog(Boolean(reviewSubmission), () => setReviewSubmission(null));

  // Manual essay grading state
  const [essayScores, setEssayScores] = useState<Record<number, number>>({});
  const [essayNotes, setEssayNotes] = useState<Record<number, string>>({});
  const [isSavingGrade, setIsSavingGrade] = useState<boolean>(false);
  const [gradeSuccessMsg, setGradeSuccessMsg] = useState<string>('');

  // Simulated student entry state
  const [newSimName, setNewSimName] = useState<string>('');
  const [newSimClass, setNewSimClass] = useState<string>('XII MIPA 1');
  const [newSimScore, setNewSimScore] = useState<number>(8);
  const [newSimTotal, setNewSimTotal] = useState<number>(10);

  // Aggregate student data across Users, Student Progress, and Quiz Submissions
  // STRICT FILTER: Only show legitimate students with valid non-mock emails and non-bogus names
  const aggregatedStudents: AggregatedStudent[] = useMemo(() => {
    const studentMap = new Map<string, AggregatedStudent>();

    // 1. Process all registered users with role 'siswa'
    allStudentsUsers.forEach((user) => {
      if (!isValidStudentEmail(user.email) || isBogusStudentName(user.name)) {
        return;
      }
      studentMap.set(user.id, {
        uid: user.id,
        name: user.name || 'Siswa Kimia',
        email: user.email || '',
        studentClass: user.studentClass || 'XII MIPA 1',
        avatar: user.avatar || '🎒',
        completedModules: [],
        testedSolutions: [],
        observations: [],
        highestQuizScore: 0,
        totalQuizAttempts: 0,
        overallPercentage: 0,
        lastActivity: 'Akun terdaftar di sistem',
        lastActiveAt: user.createdAt || '',
        submissions: [],
      });
    });

    // 2. Merge progress data from student_progress collection
    allStudentsProgress.forEach((prog: StudentLearningProgressDoc) => {
      if (!isValidStudentEmail(prog.studentEmail) || isBogusStudentName(prog.studentName)) {
        return;
      }
      const existing = studentMap.get(prog.uid);
      if (existing) {
        existing.completedModules = prog.completedModules || [];
        existing.testedSolutions = prog.testedSolutions || [];
        existing.observations = prog.observations || [];
        existing.highestQuizScore = Math.max(existing.highestQuizScore, prog.highestQuizScore || 0);
        existing.totalQuizAttempts = Math.max(existing.totalQuizAttempts, prog.totalQuizAttempts || 0);
        existing.overallPercentage = prog.overallPercentage || 0;
        existing.lastActivity = prog.lastActivity || existing.lastActivity;
        existing.lastActiveAt = prog.lastActiveAt || existing.lastActiveAt;
      } else {
        studentMap.set(prog.uid, {
          uid: prog.uid,
          name: prog.studentName || 'Siswa Kimia',
          email: prog.studentEmail || '',
          studentClass: prog.studentClass || 'XII MIPA 1',
          avatar: '🎒',
          completedModules: prog.completedModules || [],
          testedSolutions: prog.testedSolutions || [],
          observations: prog.observations || [],
          highestQuizScore: prog.highestQuizScore || 0,
          totalQuizAttempts: prog.totalQuizAttempts || 0,
          overallPercentage: prog.overallPercentage || 0,
          lastActivity: prog.lastActivity || 'Aktivitas belajar tercatat',
          lastActiveAt: prog.lastActiveAt || '',
          submissions: [],
        });
      }
    });

    // 3. Merge submissions and attach to corresponding student
    quizSubmissions.forEach((sub) => {
      if (isBogusStudentName(sub.studentName)) return;

      const matchKey =
        (sub.uid && studentMap.has(sub.uid) && sub.uid) ||
        Array.from(studentMap.keys()).find((k) => {
          const s = studentMap.get(k);
          return (
            (sub.userEmail && s?.email && sub.userEmail.toLowerCase() === s.email.toLowerCase()) ||
            (s?.name && sub.studentName && s.name.trim().toLowerCase() === sub.studentName.trim().toLowerCase())
          );
        });

      if (matchKey) {
        const student = studentMap.get(matchKey)!;
        student.submissions.push(sub);
        student.totalQuizAttempts = Math.max(student.totalQuizAttempts, student.submissions.length);
        student.highestQuizScore = Math.max(student.highestQuizScore, sub.percentage);
        if (!student.lastActiveAt || sub.submittedAt) {
          student.lastActiveAt = sub.submittedAt;
        }
      } else if (isValidStudentEmail(sub.userEmail)) {
        // Only include if submission is tied to a valid registered student email
        const fallbackId = sub.uid || `sub_${(sub.userEmail || '').replace(/[^a-zA-Z0-9]/g, '_')}`;
        studentMap.set(fallbackId, {
          uid: sub.uid || fallbackId,
          name: sub.studentName || 'Siswa Kimia',
          email: sub.userEmail || '',
          studentClass: sub.studentClass || 'XII MIPA 1',
          avatar: '🎒',
          completedModules: [],
          testedSolutions: [],
          observations: [],
          highestQuizScore: sub.percentage,
          totalQuizAttempts: 1,
          overallPercentage: Math.round((sub.percentage / 100) * 30),
          lastActivity: `Mengerjakan Kuis (${sub.percentage}%)`,
          lastActiveAt: sub.submittedAt || '',
          submissions: [sub],
        });
      }
    });

    return Array.from(studentMap.values());
  }, [allStudentsUsers, allStudentsProgress, quizSubmissions]);

  // Overall statistics for Executive Summary
  const totalRegisteredStudents = aggregatedStudents.length;
  const activeStudentsCount = aggregatedStudents.filter(
    (s) => s.completedModules.length > 0 || s.testedSolutions.length > 0 || s.submissions.length > 0
  ).length;
  const fullyCompletedStudents = aggregatedStudents.filter((s) => s.overallPercentage >= 80).length;
  const uncompletedStudents = Math.max(0, totalRegisteredStudents - fullyCompletedStudents);

  const totalQuizSubmissionsCount = quizSubmissions.length;
  const averageQuizScore =
    totalQuizSubmissionsCount > 0
      ? Math.round(quizSubmissions.reduce((acc, curr) => acc + curr.percentage, 0) / totalQuizSubmissionsCount)
      : 0;

  const highestQuizScore =
    totalQuizSubmissionsCount > 0 ? Math.max(...quizSubmissions.map((s) => s.percentage)) : 0;
  const lowestQuizScore =
    totalQuizSubmissionsCount > 0 ? Math.min(...quizSubmissions.map((s) => s.percentage)) : 0;

  const passedSubmissionsCount = quizSubmissions.filter((s) => s.percentage >= KKM_SCORE).length;
  const passRate =
    totalQuizSubmissionsCount > 0 ? Math.round((passedSubmissionsCount / totalQuizSubmissionsCount) * 100) : 0;

  // Filtered Students List
  const filteredStudents = aggregatedStudents
    .filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.studentClass.toLowerCase().includes(searchTerm.toLowerCase());

      let matchFilter = true;
      if (studentProgressFilter === 'selesai') {
        matchFilter = s.overallPercentage >= 80;
      } else if (studentProgressFilter === 'progres') {
        matchFilter = s.overallPercentage > 0 && s.overallPercentage < 80;
      } else if (studentProgressFilter === 'belum') {
        matchFilter = s.overallPercentage === 0;
      }

      return matchSearch && matchFilter;
    })
    .sort((a, b) => {
      if (sortBy === 'score-desc') return b.highestQuizScore - a.highestQuizScore;
      if (sortBy === 'score-asc') return a.highestQuizScore - b.highestQuizScore;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return b.overallPercentage - a.overallPercentage;
    });

  // Filtered Quiz Submissions List (Real Students Only)
  const filteredSubmissions = quizSubmissions
    .filter((s) => {
      if (isBogusStudentName(s.studentName)) return false;
      if (s.userEmail && !isValidStudentEmail(s.userEmail)) return false;

      const matchSearch =
        s.studentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        s.studentClass.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (s.userEmail && s.userEmail.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchStatus = statusFilter === 'all' || s.status === statusFilter;
      return matchSearch && matchStatus;
    })
    .sort((a, b) => {
      if (sortBy === 'score-desc') return b.percentage - a.percentage;
      if (sortBy === 'score-asc') return a.percentage - b.percentage;
      if (sortBy === 'name') return a.studentName.localeCompare(b.studentName);
      return 0; // default insertion order (newest first)
    });

  // Action to purge bogus/dummy accounts
  const handleCleanBogus = async () => {
    if (!window.confirm('Bersihkan seluruh data akun bodong, entri dummy, dan sesi tamu tanpa email dari sistem dan Cloud Firestore?')) {
      return;
    }
    setIsCleaning(true);
    try {
      const res = await cleanBogusData();
      alert(res.message);
    } catch (e: any) {
      alert('Gagal membersihkan data: ' + (e?.message || 'Terjadi kesalahan'));
    } finally {
      setIsCleaning(false);
    }
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (quizSubmissions.length === 0) {
      alert('Tidak ada data nilai untuk diekspor.');
      return;
    }

    const headers = [
      'No',
      'Nama Siswa',
      'Email Siswa',
      'UID Firebase',
      'Kelas',
      'Waktu Pengumpulan',
      'Benar',
      'Total Soal',
      'Nilai Akhir',
      'Status (KKM 75)',
    ];
    const rows = quizSubmissions.map((s, idx) => [
      idx + 1,
      `"${s.studentName.replace(/"/g, '""')}"`,
      `"${(s.userEmail || '').replace(/"/g, '""')}"`,
      `"${(s.uid || '').replace(/"/g, '""')}"`,
      `"${s.studentClass.replace(/"/g, '""')}"`,
      `"${s.submittedAt}"`,
      s.score,
      s.totalQuestions,
      s.percentage,
      s.status,
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `Rekapitulasi_Aktivitas_Kimia_XII_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleAddSimulated = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSimName.trim()) return;

    const percentage = Math.round((newSimScore / newSimTotal) * 100);
    addQuizSubmission({
      studentName: newSimName.trim(),
      studentClass: newSimClass.trim() || 'XII MIPA 1',
      score: newSimScore,
      totalQuestions: newSimTotal,
      percentage,
      status: percentage >= KKM_SCORE ? 'Lulus' : 'Remedial',
    });

    setNewSimName('');
    setShowAddModal(false);
  };

  const handleSaveEssayGrade = async (questionId: number) => {
    if (!reviewSubmission) return;
    const scoreVal = essayScores[questionId] ?? 100;
    const notesVal = essayNotes[questionId] ?? '';

    setIsSavingGrade(true);
    const res = await gradeEssaySubmission(reviewSubmission.id, questionId, scoreVal, notesVal);
    setIsSavingGrade(false);

    if (res.success) {
      setGradeSuccessMsg(`Nilai soal #${questionId} berhasil disimpan ke Firebase.`);
      setTimeout(() => setGradeSuccessMsg(''), 4000);
    } else {
      alert(res.message);
    }
  };

  return (
    <div className="teacher-section-container" id="rekap-nilai-section">
      {/* Header Banner */}
      <div className="section-header-compact">
        <div className="section-pill teacher-pill">
          <GraduationCap size={14} />
          <span>Dashboard Pemantauan & Rekap Guru</span>
        </div>
        <h1 className="page-main-title">Rekapitulasi Aktivitas & Hasil Belajar Siswa</h1>
        <p className="page-main-desc">
          Pantau progres materi, pengujian laboratorium virtual, dan riwayat evaluasi kuis seluruh
          murid secara real-time yang terhubung langsung dengan database Cloud Firestore Firebase.
        </p>

        {/* Live Firebase Connection Status Bar */}
        <div className="teacher-firebase-bar">
          <div className="tf-status">
            <span className="tf-pulse-dot" />
            <span>
              Status Database: <strong>{isFirebaseConnected ? 'Terhubung ke Firebase (larutanku-ed1ee)' : 'Menghubungkan ke Firebase...'}</strong>
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={refreshStudentData}
              disabled={isDataLoading}
              title="Perbarui data murid dari Firestore"
            >
              <RefreshCw size={14} className={isDataLoading ? 'spin-icon' : ''} />
              <span>{isDataLoading ? 'Memuat Data...' : 'Segarkan Data'}</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleCleanBogus}
              disabled={isCleaning || isDataLoading}
              title="Hapus data akun dummy / bodong dan guest session tanpa email"
              style={{ color: '#ef4444', borderColor: '#fca5a5' }}
            >
              <Trash2 size={14} className={isCleaning ? 'spin-icon' : ''} />
              <span>{isCleaning ? 'Membersihkan...' : 'Bersihkan Akun Bodong'}</span>
            </button>
          </div>
        </div>

        {/* Global Summary Metrics Cards */}
        <div className="rekap-metrics-grid">
          <div className="rekap-metric-card metric-primary">
            <div className="rm-icon-box">
              <Users size={22} />
            </div>
            <div className="rm-data">
              <span className="rm-val">{totalRegisteredStudents}</span>
              <span className="rm-lbl">Total Siswa Terdaftar</span>
            </div>
          </div>

          <div className="rekap-metric-card metric-info">
            <div className="rm-icon-box">
              <Activity size={22} />
            </div>
            <div className="rm-data">
              <span className="rm-val">{activeStudentsCount}</span>
              <span className="rm-lbl">Siswa Aktif Belajar</span>
            </div>
          </div>

          <div className="rekap-metric-card metric-success">
            <div className="rm-icon-box">
              <CheckCircle2 size={22} />
            </div>
            <div className="rm-data">
              <span className="rm-val">{passRate}%</span>
              <span className="rm-lbl">Kelulusan KKM ({passedSubmissionsCount} Tuntas)</span>
            </div>
          </div>

          <div className="rekap-metric-card metric-warning">
            <div className="rm-icon-box">
              <Award size={22} />
            </div>
            <div className="rm-data">
              <span className="rm-val">{averageQuizScore}</span>
              <span className="rm-lbl">Rata-Rata Nilai Kuis</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main View Switcher Tabs */}
      <div className="teacher-view-switcher">
        <button
          type="button"
          className={`teacher-view-tab ${activeView === 'ringkasan' ? 'active' : ''}`}
          onClick={() => setActiveView('ringkasan')}
        >
          <TrendingUp size={16} />
          <span>Ringkasan Aktivitas</span>
        </button>

        <button
          type="button"
          className={`teacher-view-tab ${activeView === 'daftar-murid' ? 'active' : ''}`}
          onClick={() => setActiveView('daftar-murid')}
        >
          <UserCheck size={16} />
          <span>Daftar & Progres Murid ({totalRegisteredStudents})</span>
        </button>

        <button
          type="button"
          className={`teacher-view-tab ${activeView === 'rekap-kuis' ? 'active' : ''}`}
          onClick={() => setActiveView('rekap-kuis')}
        >
          <ClipboardList size={16} />
          <span>Rekap Hasil Kuis ({totalQuizSubmissionsCount})</span>
        </button>
      </div>

      {/* =========================================================================
          VIEW 1: RINGKASAN AKTIVITAS (EXECUTIVE SUMMARY)
          ========================================================================= */}
      {activeView === 'ringkasan' && (
        <div className="teacher-summary-view" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: '20px',
            }}
          >
            {/* Progress Completion Overview Card */}
            <div className="sd-section-card">
              <h3 className="sd-section-title">
                <BookOpen size={18} className="text-primary" />
                <span>Ringkasan Progres Pembelajaran Siswa</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '6px' }}>
                    <span>Siswa Selesai Pembelajaran (&ge;80%)</span>
                    <span>{fullyCompletedStudents} / {totalRegisteredStudents} Siswa</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${totalRegisteredStudents > 0 ? (fullyCompletedStudents / totalRegisteredStudents) * 100 : 0}%`,
                        height: '100%',
                        background: '#10b981',
                        borderRadius: '5px',
                        transition: 'width 0.4s ease',
                      }}
                    />
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 600, marginBottom: '6px' }}>
                    <span>Siswa Dalam Proses / Belum Tuntas</span>
                    <span>{uncompletedStudents} Siswa</span>
                  </div>
                  <div style={{ width: '100%', height: '10px', background: '#e2e8f0', borderRadius: '5px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${totalRegisteredStudents > 0 ? (uncompletedStudents / totalRegisteredStudents) * 100 : 0}%`,
                        height: '100%',
                        background: '#f59e0b',
                        borderRadius: '5px',
                        transition: 'width 0.4s ease',
                      }}
                    />
                  </div>
                </div>

                <div style={{ marginTop: '10px', padding: '12px', background: '#f8fafc', borderRadius: '8px', fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5 }}>
                  <p style={{ margin: 0 }}>
                    💡 <strong>Catatan Evaluasi Guru:</strong> Progres siswa dihitung otomatis dari
                    penyelesaian 5 modul materi (bobot 40%), eksperimen lab virtual (bobot 30%), dan
                    hasil kuis evaluasi (bobot 30%).
                  </p>
                </div>
              </div>
            </div>

            {/* Quiz Performance Summary Card */}
            <div className="sd-section-card">
              <h3 className="sd-section-title">
                <Award size={18} className="text-warning" />
                <span>Statistik Hasil Pengerjaan Kuis</span>
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#f8fafc', borderRadius: '6px' }}>
                  <span style={{ fontSize: '0.85rem', color: '#475569' }}>Total Percobaan Kuis</span>
                  <strong style={{ fontSize: '1rem', color: '#0f172a' }}>{totalQuizSubmissionsCount} Kali</strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#f0fdf4', borderRadius: '6px' }}>
                  <span style={{ fontSize: '0.85rem', color: '#166534' }}>Lulus KKM (&ge;75)</span>
                  <strong style={{ fontSize: '1rem', color: '#15803d' }}>{passedSubmissionsCount} Percobaan ({passRate}%)</strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#fffbeb', borderRadius: '6px' }}>
                  <span style={{ fontSize: '0.85rem', color: '#92400e' }}>Perlu Remedial (&lt;75)</span>
                  <strong style={{ fontSize: '1rem', color: '#b45309' }}>{Math.max(0, totalQuizSubmissionsCount - passedSubmissionsCount)} Percobaan</strong>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 12px', background: '#eff6ff', borderRadius: '6px' }}>
                  <span style={{ fontSize: '0.85rem', color: '#1e40af' }}>Nilai Tertinggi / Terendah</span>
                  <strong style={{ fontSize: '1rem', color: '#1d4ed8' }}>{highestQuizScore} / {lowestQuizScore}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Action to Student Roster */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>Lihat Seluruh Riwayat Siswa</h4>
              <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                Buka daftar detail untuk melihat materi yang sudah/belum dipelajari, riwayat jawaban kuis, dan praktikum lab per siswa.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setActiveView('daftar-murid')}
            >
              <span>Buka Daftar Murid</span>
              <span>&rarr;</span>
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 2: DAFTAR & PROGRES MURID
          ========================================================================= */}
      {activeView === 'daftar-murid' && (
        <div className="teacher-roster-view" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Controls Bar */}
          <div className="rekap-controls-bar">
            <div className="rekap-search-box">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Cari murid berdasarkan nama, email, atau kelas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button type="button" className="clear-search-btn" onClick={() => setSearchTerm('')}>
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="rekap-actions-row">
              <div className="rekap-filter-group">
                <button
                  type="button"
                  className={`filter-btn ${studentProgressFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setStudentProgressFilter('all')}
                >
                  Semua ({totalRegisteredStudents})
                </button>
                <button
                  type="button"
                  className={`filter-btn filter-lulus ${studentProgressFilter === 'selesai' ? 'active' : ''}`}
                  onClick={() => setStudentProgressFilter('selesai')}
                >
                  Tuntas (&ge;80%)
                </button>
                <button
                  type="button"
                  className={`filter-btn ${studentProgressFilter === 'progres' ? 'active' : ''}`}
                  onClick={() => setStudentProgressFilter('progres')}
                >
                  Sedang Berjalan
                </button>
                <button
                  type="button"
                  className={`filter-btn filter-remedial ${studentProgressFilter === 'belum' ? 'active' : ''}`}
                  onClick={() => setStudentProgressFilter('belum')}
                >
                  Belum Ada Progres
                </button>
              </div>

              <select
                className="rekap-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
              >
                <option value="score-desc">Urutan: Skor Kuis Tertinggi</option>
                <option value="score-asc">Urutan: Skor Kuis Terendah</option>
                <option value="name">Urutan: Nama Siswa (A - Z)</option>
              </select>
            </div>
          </div>

          {/* Student Roster Table Card */}
          <div className="rekap-table-card">
            <div className="table-responsive">
              <table className="rekap-table">
                <thead>
                  <tr>
                    <th style={{ width: '50px' }}>No</th>
                    <th>Identitas Siswa (Nama & Email)</th>
                    <th>Kelas</th>
                    <th>Progres Belajar</th>
                    <th>Nilai Kuis</th>
                    <th>Aktivitas Terakhir</th>
                    <th style={{ width: '130px', textAlign: 'center' }}>Detail Aktivitas</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="table-empty-cell">
                        <div className="table-empty-content">
                          <Users size={40} className="empty-icon" />
                          <p className="empty-title">Belum ada data aktivitas murid dari Firebase</p>
                          <span className="empty-sub">
                            Siswa yang mendaftar atau melakukan aktivitas belajar akan otomatis tampil di sini secara real-time.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((student, index) => {
                      const isCompleted = student.overallPercentage >= 80;
                      return (
                        <tr key={student.uid || index} className={isCompleted ? 'row-passed' : ''}>
                          <td className="cell-num">{index + 1}</td>
                          <td className="cell-name">
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span style={{ fontSize: '1.4rem' }}>{student.avatar || '🎒'}</span>
                              <div>
                                <strong style={{ display: 'block', fontSize: '0.92rem', color: '#0f172a' }}>
                                  {student.name}
                                </strong>
                                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                  {student.email || 'Email belum terdaftar'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="cell-class">
                            <span className="class-badge">{student.studentClass}</span>
                          </td>
                          <td style={{ minWidth: '150px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ flex: 1, height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                                <div
                                  style={{
                                    width: `${student.overallPercentage}%`,
                                    height: '100%',
                                    background: isCompleted ? '#10b981' : '#3b82f6',
                                    borderRadius: '4px',
                                  }}
                                />
                              </div>
                              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155', minWidth: '36px' }}>
                                {student.overallPercentage}%
                              </span>
                            </div>
                            <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                              {student.completedModules.length} dari {LEARNING_MODULES.length} Bab Selesai
                            </span>
                          </td>
                          <td className="cell-score">
                            {student.highestQuizScore > 0 ? (
                              <span className={`score-badge ${student.highestQuizScore >= KKM_SCORE ? 'score-high' : 'score-low'}`}>
                                {student.highestQuizScore}
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Belum Kuis</span>
                            )}
                          </td>
                          <td className="cell-date">
                            <div style={{ maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              <span style={{ fontWeight: 600, color: '#334155' }}>{student.lastActivity}</span>
                            </div>
                            <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{student.lastActiveAt || '-'}</span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => setSelectedStudent(student)}
                              style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                            >
                              <Eye size={14} />
                              <span>Lihat Detail</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="rekap-table-footer">
              <span>Menampilkan <strong>{filteredStudents.length}</strong> dari <strong>{totalRegisteredStudents}</strong> murid</span>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 3: REKAP HASIL KUIS
          ========================================================================= */}
      {activeView === 'rekap-kuis' && (
        <div className="teacher-quiz-view" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Controls Bar */}
          <div className="rekap-controls-bar">
            <div className="rekap-search-box">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Cari submission berdasarkan nama siswa atau kelas..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button type="button" className="clear-search-btn" onClick={() => setSearchTerm('')}>
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="rekap-actions-row">
              <div className="rekap-filter-group">
                <button
                  type="button"
                  className={`filter-btn ${statusFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('all')}
                >
                  Semua ({totalQuizSubmissionsCount})
                </button>
                <button
                  type="button"
                  className={`filter-btn filter-lulus ${statusFilter === 'Lulus' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('Lulus')}
                >
                  Lulus KKM ({passedSubmissionsCount})
                </button>
                <button
                  type="button"
                  className={`filter-btn filter-remedial ${statusFilter === 'Remedial' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('Remedial')}
                >
                  Remedial ({Math.max(0, totalQuizSubmissionsCount - passedSubmissionsCount)})
                </button>
              </div>

              <select
                className="rekap-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
              >
                <option value="date">Urutan: Waktu Pengerjaan Terbaru</option>
                <option value="score-desc">Urutan: Nilai Tertinggi</option>
                <option value="score-asc">Urutan: Nilai Terendah</option>
                <option value="name">Urutan: Nama Siswa (A - Z)</option>
              </select>

              <div className="rekap-btn-group">
                <button type="button" className="btn btn-outline btn-sm" onClick={handleExportCSV} title="Ekspor CSV">
                  <FileSpreadsheet size={15} />
                  <span>Ekspor CSV</span>
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={handlePrint} title="Cetak Rekap">
                  <Printer size={15} />
                  <span>Cetak Rekap</span>
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAddModal(true)} title="Tambah Nilai Manual">
                  <PlusCircle size={15} />
                  <span>+ Entri Siswa</span>
                </button>
                <button type="button" className="btn btn-outline btn-sm btn-danger-tone" onClick={() => setShowClearModal(true)} title="Reset Rekap">
                  <RotateCcw size={15} />
                  <span>Reset Data</span>
                </button>
              </div>
            </div>
          </div>

          {/* Submissions Table Card */}
          <div className="rekap-table-card">
            <div className="table-responsive">
              <table className="rekap-table">
                <thead>
                  <tr>
                    <th style={{ width: '50px' }}>No</th>
                    <th>Nama Lengkap Siswa</th>
                    <th>Kelas</th>
                    <th>Waktu Pengumpulan</th>
                    <th>Jawaban Benar</th>
                    <th>Nilai Akhir</th>
                    <th>Status (KKM {KKM_SCORE})</th>
                    <th style={{ width: '130px', textAlign: 'center' }}>Tinjau Jawaban</th>
                    <th style={{ width: '60px', textAlign: 'center' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSubmissions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="table-empty-cell">
                        <div className="table-empty-content">
                          <GraduationCap size={40} className="empty-icon" />
                          <p className="empty-title">Belum ada data pengerjaan kuis dari Firebase</p>
                          <span className="empty-sub">
                            Hasil pengerjaan kuis siswa akan otomatis tersimpan dan ditampilkan di sini.
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredSubmissions.map((sub, index) => {
                      const isPassed = sub.percentage >= KKM_SCORE;
                      return (
                        <tr key={sub.id} className={isPassed ? 'row-passed' : 'row-remedial'}>
                          <td className="cell-num">{index + 1}</td>
                          <td className="cell-name">
                            <strong>{sub.studentName}</strong>
                            {sub.userEmail && (
                              <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                                {sub.userEmail}
                              </span>
                            )}
                          </td>
                          <td className="cell-class">
                            <span className="class-badge">{sub.studentClass}</span>
                          </td>
                          <td className="cell-date">{sub.submittedAt}</td>
                          <td className="cell-raw-score">
                            {sub.score} / {sub.totalQuestions} Soal
                          </td>
                          <td className="cell-score">
                            <span className={`score-badge ${isPassed ? 'score-high' : 'score-low'}`}>
                              {sub.percentage}
                            </span>
                          </td>
                          <td className="cell-status">
                            <span className={`status-pill ${isPassed ? 'status-pass' : 'status-remedial'}`}>
                              {isPassed ? (
                                <>
                                  <CheckCircle2 size={13} /> Tuntas
                                </>
                              ) : (
                                <>
                                  <XCircle size={13} /> Remedial
                                </>
                              )}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setReviewSubmission(sub)}
                              style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            >
                              <Eye size={13} />
                              <span>Tinjau Butir</span>
                            </button>
                          </td>
                          <td className="cell-actions">
                            <button
                              type="button"
                              className="btn-delete-row"
                              onClick={() => deleteQuizSubmission(sub.id)}
                              title="Hapus rekaman nilai ini"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="rekap-table-footer">
              <span>Menampilkan <strong>{filteredSubmissions.length}</strong> dari <strong>{totalQuizSubmissionsCount}</strong> hasil pengerjaan kuis</span>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 1: DETAIL AKTIVITAS LENGKAP SISWA
          ========================================================================= */}
      {selectedStudent && (
        <div className="modal-backdrop" onClick={() => setSelectedStudent(null)}>
          <div
            ref={studentDetailDialogRef}
            className="teacher-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {/* Modal Header */}
            <div className="student-detail-header-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <div className="sd-avatar-wrap">
                  {selectedStudent.avatar || '🎒'}
                </div>
                <div className="sd-info-col">
                  <div className="sd-name-row">
                    <h2 className="sd-name">{selectedStudent.name}</h2>
                    <span className="class-badge">{selectedStudent.studentClass}</span>
                  </div>
                  <div className="sd-meta-row">
                    <span className="sd-meta-item">
                      <Mail size={13} />
                      <span>{selectedStudent.email || 'Email belum diisi'}</span>
                    </span>
                    <span className="sd-meta-item">
                      <Clock size={13} />
                      <span>Aktivitas Terakhir: {selectedStudent.lastActiveAt || '-'}</span>
                    </span>
                    <span className="sd-meta-item">
                      <span>UID: <code style={{ fontSize: '0.75rem', background: '#e2e8f0', padding: '1px 5px', borderRadius: '4px' }}>{selectedStudent.uid}</code></span>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="auth-modal-close"
                onClick={() => setSelectedStudent(null)}
                aria-label="Tutup detail siswa"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="student-detail-body">
              {/* Progress Summary Card */}
              <div className="sd-section-card">
                <h3 className="sd-section-title">
                  <TrendingUp size={18} className="text-primary" />
                  <span>Pencapaian & Progres Belajar ({selectedStudent.overallPercentage}%)</span>
                </h3>

                <div style={{ width: '100%', height: '12px', background: '#e2e8f0', borderRadius: '6px', overflow: 'hidden', marginBottom: '12px' }}>
                  <div
                    style={{
                      width: `${selectedStudent.overallPercentage}%`,
                      height: '100%',
                      background: selectedStudent.overallPercentage >= 80 ? '#10b981' : '#3b82f6',
                      borderRadius: '6px',
                    }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', marginTop: '12px' }}>
                  <div style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Materi Selesai</span>
                    <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>
                      {selectedStudent.completedModules.length} / {LEARNING_MODULES.length} Bab
                    </strong>
                  </div>

                  <div style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Pengujian Lab Virtual</span>
                    <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>
                      {selectedStudent.testedSolutions.length} Larutan Diuji
                    </strong>
                  </div>

                  <div style={{ padding: '10px 14px', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>Skor Kuis Tertinggi</span>
                    <strong style={{ fontSize: '1.05rem', color: selectedStudent.highestQuizScore >= KKM_SCORE ? '#15803d' : '#b45309' }}>
                      {selectedStudent.highestQuizScore > 0 ? `${selectedStudent.highestQuizScore} / 100` : 'Belum Kuis'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Learning Modules Checklist */}
              <div className="sd-section-card">
                <h3 className="sd-section-title">
                  <BookOpen size={18} className="text-primary" />
                  <span>Status Penyelesaian Materi Kimia XII ({LEARNING_MODULES.length} Bab)</span>
                </h3>

                <div className="module-progress-grid">
                  {LEARNING_MODULES.map((mod) => {
                    const isDone = selectedStudent.completedModules.includes(mod.id);
                    return (
                      <div key={mod.id} className={`module-progress-chip ${isDone ? 'completed' : ''}`}>
                        <div className="module-chip-left">
                          <span className="module-chip-num">
                            {isDone ? <Check size={14} /> : mod.number}
                          </span>
                          <span className="module-chip-title" title={mod.title}>
                            Bab {mod.number}: {mod.title}
                          </span>
                        </div>
                        <span className={`module-chip-status ${isDone ? 'status-tuntas' : 'status-belum'}`}>
                          {isDone ? 'Tuntas' : 'Belum'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quiz Attempts History */}
              <div className="sd-section-card">
                <h3 className="sd-section-title">
                  <Award size={18} className="text-warning" />
                  <span>Riwayat Pengerjaan Kuis Siswa ({selectedStudent.submissions.length} Percobaan)</span>
                </h3>

                {selectedStudent.submissions.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px' }}>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>Siswa ini belum pernah mengerjakan kuis evaluasi.</p>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {selectedStudent.submissions.map((sub, sIdx) => {
                      const isPassed = sub.percentage >= KKM_SCORE;
                      return (
                        <div
                          key={sub.id || sIdx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '12px 16px',
                            background: '#f8fafc',
                            borderRadius: '8px',
                            border: '1px solid #e2e8f0',
                            flexWrap: 'wrap',
                            gap: '10px',
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                                Percobaan #{sub.attemptNumber || sIdx + 1}
                              </strong>
                              <span className={`status-pill ${isPassed ? 'status-pass' : 'status-remedial'}`}>
                                {isPassed ? 'Tuntas KKM' : 'Remedial'}
                              </span>
                            </div>
                            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                              Waktu Pengumpulan: {sub.submittedAt}
                            </span>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                            <div style={{ textAlign: 'right' }}>
                              <span style={{ fontSize: '1.15rem', fontWeight: 800, color: isPassed ? '#15803d' : '#b45309' }}>
                                {sub.percentage}
                              </span>
                              <span style={{ fontSize: '0.75rem', color: '#64748b', display: 'block' }}>
                                {sub.score} / {sub.totalQuestions} Benar
                              </span>
                            </div>

                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setReviewSubmission(sub)}
                              title="Tinjau jawaban butir soal siswa"
                            >
                              <Eye size={14} />
                              <span>Tinjau Jawaban</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Virtual Lab Observations Journal */}
              <div className="sd-section-card">
                <h3 className="sd-section-title">
                  <FlaskConical size={18} className="text-info" />
                  <span>Jurnal Praktikum Laboratorium Virtual ({selectedStudent.observations.length} Catatan)</span>
                </h3>

                {selectedStudent.observations.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px' }}>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.88rem' }}>Siswa ini belum menyimpan catatan hasil eksperimen di laboratorium virtual.</p>
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="rekap-table">
                      <thead>
                        <tr>
                          <th>Waktu</th>
                          <th>Larutan Yang Diuji</th>
                          <th>Nyala Lampu</th>
                          <th>Gelembung Gas</th>
                          <th>Kesimpulan Siswa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedStudent.observations.map((obs, oIdx) => (
                          <tr key={obs.id || oIdx}>
                            <td className="cell-date">{obs.timestamp}</td>
                            <td>
                              <strong>{obs.solutionName}</strong>
                              <span style={{ display: 'block', fontSize: '0.75rem', color: '#64748b' }}>
                                {obs.chemicalFormula} ({obs.concentration})
                              </span>
                            </td>
                            <td>{obs.bulbObservation}</td>
                            <td>{obs.bubbleObservation}</td>
                            <td style={{ fontSize: '0.82rem', color: '#334155' }}>{obs.conclusion}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div style={{ padding: '16px 24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedStudent(null)}
              >
                Tutup Panel Detail
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          MODAL 2: TINJAU HASIL & BUTIR SOAL KUIS
          ========================================================================= */}
      {reviewSubmission && (
        <div className="modal-backdrop" onClick={() => setReviewSubmission(null)}>
          <div
            ref={reviewDialogRef}
            className="teacher-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {/* Header */}
            <div className="student-detail-header-card">
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h2 className="sd-name">Tinjau Hasil Kuis: {reviewSubmission.studentName}</h2>
                  <span className="class-badge">{reviewSubmission.studentClass}</span>
                </div>
                <div className="sd-meta-row" style={{ marginTop: '4px' }}>
                  <span>Waktu Submit: {reviewSubmission.submittedAt}</span>
                  <span>Skor: <strong>{reviewSubmission.percentage}/100</strong> ({reviewSubmission.score} dari {reviewSubmission.totalQuestions} Benar)</span>
                  <span className={`status-pill ${reviewSubmission.percentage >= KKM_SCORE ? 'status-pass' : 'status-remedial'}`}>
                    {reviewSubmission.percentage >= KKM_SCORE ? 'Tuntas' : 'Remedial'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="auth-modal-close"
                onClick={() => setReviewSubmission(null)}
                aria-label="Tutup peninjauan kuis"
              >
                <X size={20} />
              </button>
            </div>

            {/* Questions Review List */}
            <div className="student-detail-body">
              {gradeSuccessMsg && (
                <div style={{ padding: '12px 16px', background: '#f0fdf4', color: '#166534', borderRadius: '8px', border: '1px solid #86efac', fontWeight: 600, fontSize: '0.88rem' }}>
                  ✓ {gradeSuccessMsg}
                </div>
              )}

              <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                Berikut adalah butir-butir pertanyaan kuis, kunci jawaban sistem, pilihan yang dipilih oleh murid, serta pembahasan ilmiah:
              </p>

              {quizQuestions.map((q, qIdx) => {
                const userChoiceIndex =
                  reviewSubmission.answers && typeof reviewSubmission.answers[q.id] === 'number'
                    ? reviewSubmission.answers[q.id]
                    : undefined;

                const isCorrect = userChoiceIndex === q.correctIndex;
                const isSkipped = userChoiceIndex === undefined;

                // Check for essay answer
                const essayAnswerText =
                  reviewSubmission.essayAnswers && reviewSubmission.essayAnswers[q.id]
                    ? reviewSubmission.essayAnswers[q.id]
                    : undefined;

                return (
                  <div key={q.id} className="review-modal-question-card">
                    <div className="rmq-header">
                      <span className="rmq-num">Soal #{qIdx + 1} — Topik: {q.topic || 'Kimia Larutan'}</span>
                      <span className={`status-pill ${isCorrect ? 'status-pass' : isSkipped ? 'status-remedial' : 'status-remedial'}`}>
                        {isCorrect ? 'Jawaban Benar' : isSkipped ? 'Tidak Dijawab' : 'Jawaban Salah'}
                      </span>
                    </div>

                    <p style={{ fontSize: '0.92rem', fontWeight: 600, color: '#0f172a', margin: '6px 0 12px' }}>
                      {q.question}
                    </p>

                    {/* Multiple choice options comparison */}
                    <div className="rmq-opt-list">
                      {q.options.map((opt, optIdx) => {
                        const isStudentChoice = userChoiceIndex === optIdx;
                        const isKey = q.correctIndex === optIdx;

                        let optClass = '';
                        if (isKey) optClass = 'opt-correct';
                        else if (isStudentChoice && !isCorrect) optClass = 'opt-student-wrong';

                        return (
                          <div key={optIdx} className={`rmq-opt-item ${optClass}`}>
                            <span>
                              <strong>{String.fromCharCode(65 + optIdx)}.</strong> {opt}
                            </span>
                            <div>
                              {isKey && (
                                <span style={{ fontSize: '0.72rem', background: '#22c55e', color: '#fff', padding: '2px 6px', borderRadius: '4px', marginRight: '6px' }}>
                                  Kunci Jawaban
                                </span>
                              )}
                              {isStudentChoice && (
                                <span style={{ fontSize: '0.72rem', background: isCorrect ? '#16a34a' : '#dc2626', color: '#fff', padding: '2px 6px', borderRadius: '4px' }}>
                                  Pilihan Siswa
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Scientific explanation */}
                    <div className="rmq-explanation">
                      <strong>Pembahasan Ilmiah:</strong> {q.explanation}
                    </div>

                    {/* Essay answer and manual grading if applicable */}
                    {essayAnswerText !== undefined && (
                      <div style={{ marginTop: '14px', padding: '14px', background: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                        <h5 style={{ margin: '0 0 8px', fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>
                          Jawaban Essay Siswa (Lengkap Tanpa Pemotongan):
                        </h5>
                        <p style={{ whiteSpace: 'pre-wrap', fontSize: '0.88rem', color: '#334155', background: '#f8fafc', padding: '10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                          {essayAnswerText || '(Jawaban essay kosong)'}
                        </p>

                        <div style={{ marginTop: '10px', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Nilai Essay (0-100):</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              style={{ width: '70px', padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                              value={essayScores[q.id] ?? (reviewSubmission.essayFeedback?.[q.id]?.score ?? 100)}
                              onChange={(e) => setEssayScores({ ...essayScores, [q.id]: Number(e.target.value) })}
                            />
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: 1, minWidth: '200px' }}>
                            <input
                              type="text"
                              placeholder="Catatan / Umpan balik guru..."
                              style={{ flex: 1, padding: '4px 8px', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                              value={essayNotes[q.id] ?? (reviewSubmission.essayFeedback?.[q.id]?.notes ?? '')}
                              onChange={(e) => setEssayNotes({ ...essayNotes, [q.id]: e.target.value })}
                            />
                          </div>

                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={isSavingGrade}
                            onClick={() => handleSaveEssayGrade(q.id)}
                          >
                            <Save size={13} />
                            <span>Simpan Nilai</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div style={{ padding: '16px 24px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setReviewSubmission(null)}
              >
                Tutup Tinjauan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Entry Modal */}
      {showAddModal && (
        <div className="modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div
            ref={addDialogRef}
            className="auth-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="auth-modal-header header-guru">
              <div className="auth-header-icon-wrapper">
                <PlusCircle size={28} />
              </div>
              <div className="auth-header-text">
                <h3 className="auth-modal-title">Tambah Entri Nilai Manual</h3>
                <span className="auth-modal-intro" style={{ margin: 0 }}>
                  Masukkan nilai hasil tugas atau evaluasi susulan siswa
                </span>
              </div>
              <button type="button" className="auth-modal-close" onClick={() => setShowAddModal(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddSimulated} className="auth-modal-body">
              <div className="form-group">
                <label className="form-label">Nama Lengkap Siswa</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Contoh: Muhammad Rayhan"
                  value={newSimName}
                  onChange={(e) => setNewSimName(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label className="form-label">Kelas / Rombel</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Contoh: XII MIPA 2"
                  value={newSimClass}
                  onChange={(e) => setNewSimClass(e.target.value)}
                  required
                />
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label className="form-label">Jumlah Benar</label>
                  <input
                    type="number"
                    min={0}
                    max={newSimTotal}
                    className="form-control"
                    value={newSimScore}
                    onChange={(e) => setNewSimScore(Number(e.target.value))}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Total Soal</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    className="form-control"
                    value={newSimTotal}
                    onChange={(e) => setNewSimTotal(Number(e.target.value))}
                    required
                  />
                </div>
              </div>

              <div className="auth-security-notice" style={{ marginTop: '4px' }}>
                <Award size={14} />
                <span>
                  Estimasi Nilai Akhir: <strong>{Math.round((newSimScore / newSimTotal) * 100)}</strong>{' '}
                  ({Math.round((newSimScore / newSimTotal) * 100) >= KKM_SCORE ? 'Lulus KKM' : 'Remedial'})
                </span>
              </div>

              <div className="auth-modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  Simpan ke Rekap
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Clear / Reset Modal */}
      {showClearModal && (
        <div className="modal-backdrop" onClick={() => setShowClearModal(false)}>
          <div
            ref={clearDialogRef}
            className="confirm-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
          >
            <div className="confirm-icon-wrapper danger-tone">
              <AlertTriangle size={32} />
            </div>
            <h3 className="confirm-title">Kelola Rekapitulasi Data Siswa</h3>
            <p className="confirm-desc">
              Pilih tindakan pembersihan data untuk Dashboard Guru.
            </p>
            <div className="confirm-actions" style={{ flexDirection: 'column', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-warning"
                onClick={async () => {
                  setShowClearModal(false);
                  await handleCleanBogus();
                }}
              >
                Bersihkan Akun Bodong & Data Dummy
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  clearAllQuizSubmissions();
                  setShowClearModal(false);
                }}
              >
                Kosongkan Semua Riwayat Kuis
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowClearModal(false)}>
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
