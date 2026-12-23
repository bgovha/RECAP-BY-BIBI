/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  GraduationCap,
  LayoutDashboard,
  LayoutGrid,
  List,
  LogOut,
  MessageSquare,
  Plus,
  Radio,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import { deriveForumBadgeId } from './lib/accessCode';
import { fetchOpenForumReports } from './lib/forumDb';
import {
  createStudent,
  fetchAllLessons,
  fetchLessonsForStudent,
  fetchMyStudentProfiles,
  fetchPortalByAccessCode,
  fetchPortalSuggestionIfAny,
  fetchSharedLessonsForStudent,
  fetchStudents,
  generateStudentAccessCode,
  removeLesson,
  removeStudent,
  renameLesson,
  revokeStudentAccessCode,
  saveLessonForStudent,
  savePortalSuggestionByCode,
  saveStudentSuggestion,
  syncForumMembersForTutor,
  syncStudentPortalMirror,
  updateLessonContent,
  updateLessonStatus,
  updateStudentProfile,
  type EditableLessonUpdates,
} from './lib/workspaceDb';
import { FERNANDO_SAMPLE_LESSON } from './data/lessonNotes';
import { generateMonthlyReportPdf } from './utils/generateLessonPdf';
import { RecapLogo } from './components/RecapLogo';
import { AddStudentModal } from './components/AddStudentModal';
import { NewLessonModal } from './components/NewLessonModal';
import { RecordLessonModal } from './components/RecordLessonModal';
import { OverviewDashboardView } from './components/OverviewDashboardView';
import { StudentProfileView } from './components/StudentProfileView';
import { StudentPortalView } from './components/StudentPortalView';
import { StudentForumView } from './components/StudentForumView';
import { LessonsDashboardView } from './components/LessonsDashboardView';
import { LessonDocumentView } from './components/LessonDocumentView';
import { TeflGuideView } from './components/TeflGuideView';
import type {
  AnalyzedLessonResponse,
  EnglishVariant,
  FocusItem,
  LessonNoteRecord,
  LessonStatus,
  LessonWithStudent,
  StudentRecord,
} from './types';

type ActiveSection = 'overview' | 'students' | 'lessons' | 'forum' | 'tefl';
const ALLOWED_TUTOR_EMAIL = 'brendagovha1@gmail.com';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeSection, setActiveSection] = useState<ActiveSection>('overview');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [studentLessons, setStudentLessons] = useState<LessonNoteRecord[]>([]);
  const [allLessons, setAllLessons] = useState<LessonWithStudent[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<LessonNoteRecord | null>(null);
  const [lessonOrigin, setLessonOrigin] = useState<'overview' | 'student' | 'lessons'>('overview');

  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [attentionFilter, setAttentionFilter] = useState<'all' | 'needs-focus' | 'check-due'>('all');
  const [rosterView, setRosterView] = useState<'cards' | 'table'>('cards');
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [loadingStudentLessons, setLoadingStudentLessons] = useState(false);
  const [loadingAllLessons, setLoadingAllLessons] = useState(false);
  const [isImportingFernando, setIsImportingFernando] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [showAddStudent, setShowAddStudent] = useState(false);
  const [showNewLesson, setShowNewLesson] = useState(false);
  const [newLessonInitialMode, setNewLessonInitialMode] = useState<'audio' | 'text' | 'manual'>('audio');
  const [showRecordLesson, setShowRecordLesson] = useState(false);
  const [newLessonTargetStudentId, setNewLessonTargetStudentId] = useState<string | null>(null);

  const [portalStudent, setPortalStudent] = useState<StudentRecord | null>(null);
  const [portalLessons, setPortalLessons] = useState<LessonNoteRecord[]>([]);
  const [portalCodeHash, setPortalCodeHash] = useState<string | null>(null);
  const [portalBadgeId, setPortalBadgeId] = useState<string | null>(null);
  const [openForumReportsCount, setOpenForumReportsCount] = useState(0);
  const [accessCodeInput, setAccessCodeInput] = useState('');
  const [accessCodeLoading, setAccessCodeLoading] = useState(false);
  const [loadingPortal, setLoadingPortal] = useState(false);
  const [roleChecked, setRoleChecked] = useState(false);

  const tutorName = useMemo(() => {
    if (!user?.displayName) return 'Brenda';
    return user.displayName.split(' ')[0] || 'Brenda';
  }, [user]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadStudents = useCallback(async () => {
    setLoadingStudents(true);
    setErrorBanner(null);
    try {
      const list = await fetchStudents();
      setStudents(list);
      return list;
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load students.');
      return [];
    } finally {
      setLoadingStudents(false);
    }
  }, []);

  const loadAllLessons = useCallback(async (studentList: StudentRecord[]) => {
    if (studentList.length === 0) {
      setAllLessons([]);
      return;
    }
    setLoadingAllLessons(true);
    try {
      const list = await fetchAllLessons(studentList);
      setAllLessons(list);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load lessons.');
    } finally {
      setLoadingAllLessons(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setStudents([]);
      setSelectedStudentId(null);
      setStudentLessons([]);
      setAllLessons([]);
      setSelectedLesson(null);
      setPortalStudent(null);
      setPortalLessons([]);
      setRoleChecked(false);
      return;
    }
    void (async () => {
      setRoleChecked(false);
      const userEmailLower = (user.email ?? '').trim().toLowerCase();
      if (userEmailLower === ALLOWED_TUTOR_EMAIL) {
        setPortalStudent(null);
        const list = await loadStudents();
        setRoleChecked(true);
        if (list.length > 0) {
          void loadAllLessons(list);
          void syncForumMembersForTutor(list);
        }
        void fetchOpenForumReports()
          .then((reports) => setOpenForumReportsCount(reports.length))
          .catch(() => {});
        return;
      }

      // Non-tutor accounts may only ever access their matched student profile.
      setStudents([]);
      setAllLessons([]);
      try {
        const matches = await fetchMyStudentProfiles();
        if (matches.length > 0) {
          const matched = matches[0];
          setPortalStudent(matched);
          setLoadingPortal(true);
          try {
            const shared = await fetchSharedLessonsForStudent(matched.id);
            setPortalLessons(shared);
          } finally {
            setLoadingPortal(false);
          }
        } else {
          setPortalStudent(null);
        }
      } catch {
        setPortalStudent(null);
      } finally {
        setRoleChecked(true);
      }
    })();
  }, [authReady, user, loadStudents, loadAllLessons]);

  useEffect(() => {
    if (!authReady || !user || !selectedStudentId) {
      setStudentLessons([]);
      return;
    }
    let active = true;
    const run = async () => {
      setLoadingStudentLessons(true);
      try {
        const list = await fetchLessonsForStudent(selectedStudentId);
        if (!active) return;
        setStudentLessons(list);

        const target = students.find((s) => s.id === selectedStudentId);
        if (target?.accessCodeHash) {
          const portalSuggestion = await fetchPortalSuggestionIfAny(target.accessCodeHash);
          if (!active || !portalSuggestion) return;
          if (
            portalSuggestion.suggestion !== target.studentSuggestion ||
            portalSuggestion.updatedAt !== target.studentSuggestionUpdatedAt
          ) {
            setStudents((prev) =>
              prev.map((s) =>
                s.id === selectedStudentId
                  ? {
                      ...s,
                      studentSuggestion: portalSuggestion.suggestion,
                      studentSuggestionUpdatedAt: portalSuggestion.updatedAt,
                    }
                  : s,
              ),
            );
          }
        }
      } catch (err) {
        if (!active) return;
        setErrorBanner(err instanceof Error ? err.message : 'Failed to load lessons.');
      } finally {
        if (active) setLoadingStudentLessons(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [authReady, user, selectedStudentId]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !(s.nativeLanguage || '').toLowerCase().includes(q)) {
        return false;
      }
      if (levelFilter !== 'ALL') {
        const lvl = (s.level || '').toUpperCase();
        if (levelFilter === 'C1+') {
          if (!lvl.startsWith('C')) return false;
        } else if (!lvl.startsWith(levelFilter)) {
          return false;
        }
      }
      if (attentionFilter === 'needs-focus' && s.trend !== 'Needs focus') return false;
      if (attentionFilter === 'check-due' && !(s.lessonCount > 0 && (s.lessonCount + 1) % 3 === 0)) {
        return false;
      }
      return true;
    });
  }, [students, searchQuery, levelFilter, attentionFilter]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? null,
    [students, selectedStudentId],
  );

  const newLessonTargetStudent = useMemo(
    () =>
      students.find((s) => s.id === (newLessonTargetStudentId || selectedStudentId)) ??
      students[0] ??
      null,
    [students, newLessonTargetStudentId, selectedStudentId],
  );

  const selectedLessonStudent = useMemo(() => {
    if (!selectedLesson) return selectedStudent;
    return students.find((s) => s.id === selectedLesson.studentId) ?? selectedStudent;
  }, [selectedLesson, students, selectedStudent]);

  const needsReviewCount = useMemo(
    () => allLessons.filter((l) => l.status === 'draft').length,
    [allLessons],
  );

  const handleOpenNewLesson = (
    studentId?: string,
    mode: 'audio' | 'text' | 'manual' = 'audio',
  ) => {
    if (students.length === 0) {
      setShowAddStudent(true);
      return;
    }
    setNewLessonTargetStudentId(studentId || selectedStudentId || students[0].id);
    setNewLessonInitialMode(mode);
    setShowNewLesson(true);
  };

  const handleOpenRecordLesson = (studentId?: string) => {
    if (students.length === 0) {
      setShowAddStudent(true);
      return;
    }
    setNewLessonTargetStudentId(studentId || selectedStudentId || students[0].id);
    setShowRecordLesson(true);
  };

  const handleSignIn = async () => {
    setErrorBanner(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  };

  const handleSignOut = async () => {
    setErrorBanner(null);
    try {
      await signOut(auth);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const handleCreateStudent = async (input: {
    name: string;
    level: string;
    goals: string;
    learningLanguage: string;
    nativeLanguage: string;
    englishVariant: EnglishVariant;
    hourlyRate: string;
    email: string;
    notes: string;
  }) => {
    const created = await createStudent(input);
    setStudents((prev) =>
      [...prev, created].sort((a, b) => a.name.localeCompare(b.name)),
    );
    setActiveSection('students');
    setSelectedStudentId(created.id);
    setSelectedLesson(null);
    setStudentLessons([]);
  };

  const handleImportFernando = async () => {
    setIsImportingFernando(true);
    setErrorBanner(null);
    try {
      const fernando = await createStudent({
        name: 'Fernando',
        level: 'B1',
        learningLanguage: 'English',
        nativeLanguage: 'Spanish',
        englishVariant: 'British English',
        goals: 'Build natural speaking fluency about travel, family, and everyday topics.',
      });
      const { lesson, updatedStudent } = await saveLessonForStudent(
        fernando,
        FERNANDO_SAMPLE_LESSON,
      );
      const nextStudents = [...students, updatedStudent].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      setStudents(nextStudents);
      setActiveSection('students');
      setSelectedStudentId(updatedStudent.id);
      setStudentLessons([lesson]);
      setAllLessons((prev) => [
        { ...lesson, studentName: updatedStudent.name, studentLevel: updatedStudent.level },
        ...prev,
      ]);
      setLessonOrigin('student');
      setSelectedLesson(lesson);
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Could not import Fernando’s lesson.',
      );
    } finally {
      setIsImportingFernando(false);
    }
  };

  const handleLessonSavedForStudent = async (
    target: StudentRecord,
    analyzed: AnalyzedLessonResponse,
  ) => {
    const { lesson, updatedStudent } = await saveLessonForStudent(target, analyzed);
    setStudents((prev) =>
      prev.map((s) => (s.id === updatedStudent.id ? updatedStudent : s)),
    );
    setAllLessons((prev) => [
      { ...lesson, studentName: updatedStudent.name, studentLevel: updatedStudent.level },
      ...prev,
    ]);
    setSelectedStudentId(updatedStudent.id);
    const nextStudentLessons = [lesson, ...studentLessons];
    setStudentLessons(nextStudentLessons);
    setLessonOrigin(
      activeSection === 'lessons'
        ? 'lessons'
        : activeSection === 'overview'
          ? 'overview'
          : 'student',
    );
    setSelectedLesson(lesson);
    if (updatedStudent.accessCodeHash) {
      void syncStudentPortalMirror(updatedStudent, nextStudentLessons);
    }
  };

  const handleLessonSaved = async (analyzed: AnalyzedLessonResponse) => {
    const target = newLessonTargetStudent;
    if (!target) return;
    await handleLessonSavedForStudent(target, analyzed);
  };

  const handleUpdateStudentProfile = async (
    updates: Partial<{
      name: string;
      level: string;
      goals: string;
      learningLanguage: string;
      nativeLanguage: string;
      englishVariant: EnglishVariant;
      hourlyRate: string;
      email: string;
      notes: string;
      interests: string[];
      status: 'active' | 'inactive';
      focusItems: FocusItem[];
    }>,
  ) => {
    if (!selectedStudent) return;
    setErrorBanner(null);
    try {
      await updateStudentProfile(selectedStudent.id, updates);
      const nextFocus = updates.focusItems ?? selectedStudent.focusItems;
      const updatedObj: StudentRecord = {
        ...selectedStudent,
        ...updates,
        focusItems: nextFocus,
        recurringMistakes: nextFocus
          .filter((i) => i.status === 'open')
          .map((i) => i.text)
          .slice(0, 15),
      };
      setStudents((prev) =>
        prev.map((s) => (s.id === selectedStudent.id ? updatedObj : s)),
      );
      if (updatedObj.accessCodeHash) {
        void syncStudentPortalMirror(updatedObj, studentLessons);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update student profile.');
    }
  };

  const handleDeleteStudent = async (student: StudentRecord) => {
    setErrorBanner(null);
    try {
      await removeStudent(student.id);
      const remaining = students.filter((s) => s.id !== student.id);
      setStudents(remaining);
      setAllLessons((prev) => prev.filter((l) => l.studentId !== student.id));
      setSelectedStudentId(null);
      setSelectedLesson(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not delete student.');
    }
  };

  const handleUpdateLessonStatus = async (lesson: LessonNoteRecord, status: LessonStatus) => {
    setErrorBanner(null);
    try {
      await updateLessonStatus(lesson.studentId, lesson.id, status);
      const nextStudentLessons = studentLessons.map((l) =>
        l.id === lesson.id ? { ...l, status } : l,
      );
      setStudentLessons(nextStudentLessons);
      setAllLessons((prev) =>
        prev.map((l) => (l.id === lesson.id ? { ...l, status } : l)),
      );
      setSelectedLesson((prev) => (prev && prev.id === lesson.id ? { ...prev, status } : prev));
      const ownerStudent = students.find((s) => s.id === lesson.studentId);
      if (ownerStudent?.accessCodeHash) {
        const latestForStudent = allLessons
          .filter((l) => l.studentId === lesson.studentId)
          .map((l) => (l.id === lesson.id ? { ...l, status } : l));
        void syncStudentPortalMirror(ownerStudent, latestForStudent);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update lesson status.');
    }
  };

  const handleRenameLesson = async (
    studentId: string,
    lessonId: string,
    newTitle: string,
  ) => {
    setErrorBanner(null);
    try {
      await renameLesson(studentId, lessonId, newTitle);
      setStudentLessons((prev) =>
        prev.map((l) => (l.id === lessonId ? { ...l, title: newTitle } : l)),
      );
      setAllLessons((prev) =>
        prev.map((l) => (l.id === lessonId ? { ...l, title: newTitle } : l)),
      );
      setSelectedLesson((prev) =>
        prev && prev.id === lessonId ? { ...prev, title: newTitle } : prev,
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not rename lesson.');
    }
  };

  const handleUpdateLessonContent = async (
    lesson: LessonNoteRecord,
    updates: EditableLessonUpdates,
  ) => {
    setErrorBanner(null);
    const cleaned = await updateLessonContent(lesson.studentId, lesson.id, updates);
    const mergeLesson = (l: LessonNoteRecord): LessonNoteRecord =>
      l.id === lesson.id ? { ...l, ...cleaned } : l;

    setStudentLessons((prev) => prev.map(mergeLesson));
    setAllLessons((prev) => prev.map((l) => (l.id === lesson.id ? { ...l, ...cleaned } : l)));
    setSelectedLesson((prev) => (prev && prev.id === lesson.id ? { ...prev, ...cleaned } : prev));

    let nextOwnerStudent = students.find((s) => s.id === lesson.studentId);
    if (
      nextOwnerStudent &&
      cleaned.newWordsCount !== undefined &&
      cleaned.newWordsCount !== lesson.newWordsCount
    ) {
      const delta = cleaned.newWordsCount - lesson.newWordsCount;
      const updatedVocabCount = Math.max(0, nextOwnerStudent.vocabBankCount + delta);
      nextOwnerStudent = { ...nextOwnerStudent, vocabBankCount: updatedVocabCount };
      setStudents((prev) =>
        prev.map((s) =>
          s.id === lesson.studentId ? { ...s, vocabBankCount: updatedVocabCount } : s,
        ),
      );
    }

    if (nextOwnerStudent?.accessCodeHash) {
      const latestForStudent = allLessons
        .filter((l) => l.studentId === lesson.studentId)
        .map(mergeLesson);
      const portalSource = latestForStudent.length > 0 ? latestForStudent : studentLessons.map(mergeLesson);
      void syncStudentPortalMirror(nextOwnerStudent, portalSource);
    }
  };

  const handleDeleteLesson = async (lesson: LessonNoteRecord) => {
    setErrorBanner(null);
    try {
      await removeLesson(lesson.studentId, lesson.id);
      setStudentLessons((prev) => prev.filter((l) => l.id !== lesson.id));
      setAllLessons((prev) => prev.filter((l) => l.id !== lesson.id));
      setSelectedLesson(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not delete lesson.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-desk flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-ink-muted">
          <RecapLogo className="w-14 h-14" />
          <p className="text-sm font-medium">Loading Recap by Bibi…</p>
        </div>
      </div>
    );
  }

  if (portalStudent && portalCodeHash) {
    return (
      <StudentPortalView
        student={portalStudent}
        lessons={portalLessons}
        isLoadingLessons={loadingPortal}
        userEmail="Access code login"
        forumBadgeId={portalBadgeId ?? undefined}
        isEmailStudent={false}
        onSaveSuggestion={async (suggestion) => {
          const updatedAt = await savePortalSuggestionByCode(portalCodeHash, suggestion);
          setPortalStudent((prev) =>
            prev
              ? {
                  ...prev,
                  studentSuggestion: suggestion.trim().slice(0, 1000),
                  studentSuggestionUpdatedAt: updatedAt,
                }
              : prev,
          );
        }}
        onSignOut={() => {
          setPortalStudent(null);
          setPortalLessons([]);
          setPortalCodeHash(null);
          setPortalBadgeId(null);
          setAccessCodeInput('');
        }}
      />
    );
  }

  if (!user) {
    const handleAccessCodeLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorBanner(null);
      const clean = accessCodeInput.trim();
      if (!clean) {
        setErrorBanner('Please enter the access code your tutor sent you.');
        return;
      }
      setAccessCodeLoading(true);
      try {
        const result = await fetchPortalByAccessCode(clean);
        if (!result) {
          setErrorBanner('That access code was not found or has been revoked. Please check with your tutor.');
          return;
        }
        const badgeId = await deriveForumBadgeId(result.codeHash);
        setPortalStudent(result.student);
        setPortalLessons(result.lessons);
        setPortalCodeHash(result.codeHash);
        setPortalBadgeId(badgeId);
      } catch {
        setErrorBanner('Could not verify access code right now. Please try again.');
      } finally {
        setAccessCodeLoading(false);
      }
    };

    return (
      <div className="min-h-screen bg-desk flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-8 sm:p-10 shadow-sm text-center">
          <div className="flex justify-center">
            <RecapLogo className="w-16 h-16" />
          </div>
          <p className="mt-2.5 text-[11px] font-bold tracking-[0.14em] text-ink uppercase">
            Recap by Bibi
          </p>
          <h1 className="mt-4 font-serif text-[30px] leading-tight text-ink [text-wrap:balance]">
            Welcome back
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Students can sign in with their registered Google email or private access code to view progress, download PDFs, and suggest next-lesson topics.
          </p>

          {errorBanner && (
            <div className="mt-5 rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-4 py-2.5 text-xs text-[#8f2d24] text-left">
              {errorBanner}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-ink text-white text-sm font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
          >
            <span>Sign in with Google</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-[11px] text-ink-subtle uppercase tracking-[0.08em]">
            <div className="flex-1 h-px bg-hairline" />
            <span>or student code</span>
            <div className="flex-1 h-px bg-hairline" />
          </div>

          <form onSubmit={handleAccessCodeLogin} className="space-y-2.5 text-left">
            <label htmlFor="access-code" className="block text-xs font-semibold text-ink">
              Student access code (no email needed)
            </label>
            <div className="flex gap-2">
              <input
                id="access-code"
                type="text"
                value={accessCodeInput}
                onChange={(e) => setAccessCodeInput(e.target.value.toUpperCase())}
                placeholder="RB-XXXX-XXXX"
                className="flex-1 px-3.5 py-2.5 text-sm font-mono tracking-wider rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
              <button
                type="submit"
                disabled={accessCodeLoading}
                className="px-4 py-2.5 rounded-lg border border-mist-line bg-mist text-[#2d587a] text-xs font-semibold hover:bg-[#dce8f2] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {accessCodeLoading ? 'Checking…' : 'Open'}
              </button>
            </div>
          </form>

          <p className="mt-5 text-xs text-ink-subtle">
            Your students and lesson notes are saved privately to your account.
          </p>
        </div>
      </div>
    );
  }

  if (!roleChecked) {
    return (
      <div className="min-h-screen bg-desk flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-ink-muted">
          <RecapLogo className="w-14 h-14" />
          <p className="text-sm font-medium">Loading your workspace…</p>
        </div>
      </div>
    );
  }

  if (portalStudent) {
    return (
      <StudentPortalView
        student={portalStudent}
        lessons={portalLessons}
        isLoadingLessons={loadingPortal}
        userEmail={user.email ?? ''}
        isEmailStudent={true}
        onSaveSuggestion={async (suggestion) => {
          const updatedAt = await saveStudentSuggestion(portalStudent.id, suggestion);
          setPortalStudent((prev) =>
            prev
              ? {
                  ...prev,
                  studentSuggestion: suggestion.trim().slice(0, 1000),
                  studentSuggestionUpdatedAt: updatedAt,
                }
              : prev,
          );
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const isAllowedTutor = (user.email ?? '').trim().toLowerCase() === ALLOWED_TUTOR_EMAIL;
  if (!isAllowedTutor) {
    const handleStudentCodeSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setErrorBanner(null);
      const clean = accessCodeInput.trim();
      if (!clean) {
        setErrorBanner('Please enter the access code your tutor sent you.');
        return;
      }
      setAccessCodeLoading(true);
      try {
        const result = await fetchPortalByAccessCode(clean);
        if (!result) {
          setErrorBanner('That access code was not found or has been revoked. Please check with your tutor.');
          return;
        }
        const badgeId = await deriveForumBadgeId(result.codeHash);
        setPortalStudent(result.student);
        setPortalLessons(result.lessons);
        setPortalCodeHash(result.codeHash);
        setPortalBadgeId(badgeId);
      } catch {
        setErrorBanner('Could not verify access code right now. Please try again.');
      } finally {
        setAccessCodeLoading(false);
      }
    };

    return (
      <div className="min-h-screen bg-desk flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-hairline rounded-2xl p-8 sm:p-10 shadow-sm text-center">
          <div className="flex justify-center">
            <RecapLogo className="w-16 h-16" />
          </div>
          <p className="mt-2.5 text-[11px] font-bold tracking-[0.14em] text-ink uppercase">
            Recap by Bibi
          </p>
          <h1 className="mt-4 font-serif text-[28px] leading-tight text-ink">
            Student Portal
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            We couldn’t find a student profile linked to <span className="font-semibold text-ink">{user.email}</span>. Tutor sign-ups are currently closed—if you’re a student, enter your private access code below or sign in with the email you shared with your tutor.
          </p>

          {errorBanner && (
            <div className="mt-5 rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-4 py-2.5 text-xs text-[#8f2d24] text-left">
              {errorBanner}
            </div>
          )}

          <form onSubmit={handleStudentCodeSubmit} className="mt-6 space-y-2.5 text-left">
            <label htmlFor="signed-in-access-code" className="block text-xs font-semibold text-ink">
              Student access code
            </label>
            <div className="flex gap-2">
              <input
                id="signed-in-access-code"
                type="text"
                value={accessCodeInput}
                onChange={(e) => setAccessCodeInput(e.target.value.toUpperCase())}
                placeholder="RB-XXXX-XXXX"
                className="flex-1 px-3.5 py-2.5 text-sm font-mono tracking-wider rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
              <button
                type="submit"
                disabled={accessCodeLoading}
                className="px-4 py-2.5 rounded-lg border border-mist-line bg-mist text-[#2d587a] text-xs font-semibold hover:bg-[#dce8f2] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {accessCodeLoading ? 'Checking…' : 'Open'}
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={handleSignOut}
            className="mt-6 w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-hairline bg-white text-xs font-semibold text-ink hover:bg-desk transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out and try another email</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-desk text-ink flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-[248px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-hairline flex flex-col lg:sticky lg:top-0 lg:h-screen">
        <div className="px-5 h-16 border-b border-hairline flex items-center gap-2.5">
          <RecapLogo className="w-8 h-8 shrink-0" />
          <span className="font-serif text-[17px] font-bold tracking-tight text-ink whitespace-nowrap truncate">
            Recap by Bibi
          </span>
        </div>

        <nav className="p-3 space-y-1 flex-1" aria-label="Primary navigation">
          <button
            type="button"
            onClick={() => {
              setActiveSection('overview');
              setSelectedLesson(null);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSection === 'overview' && !selectedLesson
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:bg-desk hover:text-ink'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
              <span>Overview</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('students');
              setSelectedStudentId(null);
              setSelectedLesson(null);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSection === 'students' && !selectedLesson
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:bg-desk hover:text-ink'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Students</span>
            </span>
            <span className="text-[11px] text-ink-subtle tabular-nums">{students.length}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('lessons');
              setSelectedLesson(null);
              void loadAllLessons(students);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSection === 'lessons' && !selectedLesson
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:bg-desk hover:text-ink'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
              <span>Lessons</span>
            </span>
            {needsReviewCount > 0 ? (
              <span className="px-1.5 py-0.5 rounded-full bg-cream text-[#7a5a10] text-[10.5px] font-bold tabular-nums">
                {needsReviewCount}
              </span>
            ) : (
              <span className="text-[11px] text-ink-subtle tabular-nums">{allLessons.length}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('forum');
              setSelectedLesson(null);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSection === 'forum' && !selectedLesson
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:bg-desk hover:text-ink'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Student Forum</span>
            </span>
            {openForumReportsCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#fdf2f1] border border-[#efc9c5] text-[#b5372a] text-[10.5px] font-bold tabular-nums">
                {openForumReportsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection('tefl');
              setSelectedLesson(null);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSection === 'tefl' && !selectedLesson
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:bg-desk hover:text-ink'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>TEFL Playbook</span>
            </span>
          </button>
        </nav>

        <div className="p-3 border-t border-hairline space-y-2.5">
          <button
            type="button"
            onClick={() => handleOpenRecordLesson()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#efc9c5] bg-[#fdf2f1] text-[#b5372a] text-xs font-semibold hover:bg-[#fae4e2] transition-colors cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Record Lesson</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenNewLesson()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Lesson</span>
          </button>

          <div className="px-1 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-cream border border-[#ecd99b] flex items-center justify-center text-xs font-bold text-ink shrink-0">
                {tutorName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">{tutorName}</p>
                <p className="text-[10.5px] text-ink-subtle truncate">{user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
              className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-desk transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 lg:p-10">
        {errorBanner && (
          <div className="max-w-[1100px] mx-auto mb-5 rounded-xl bg-[#fdf2f1] border border-[#efc9c5] px-4 py-3 text-xs text-[#8f2d24]">
            {errorBanner}
          </div>
        )}

        {selectedLesson && selectedLessonStudent ? (
          <LessonDocumentView
            lesson={selectedLesson}
            studentName={selectedLessonStudent.name}
            tutorName={tutorName}
            englishVariant={selectedLessonStudent.englishVariant}
            onBack={() => {
              setSelectedLesson(null);
              if (lessonOrigin === 'lessons') {
                setActiveSection('lessons');
              } else if (lessonOrigin === 'overview') {
                setActiveSection('overview');
              } else {
                setActiveSection('students');
              }
            }}
            onUpdateStatus={(status) => handleUpdateLessonStatus(selectedLesson, status)}
            onRenameLesson={(title) =>
              handleRenameLesson(selectedLesson.studentId, selectedLesson.id, title)
            }
            onUpdateLessonContent={(updates) =>
              handleUpdateLessonContent(selectedLesson, updates)
            }
            onDeleteLesson={() => handleDeleteLesson(selectedLesson)}
          />
        ) : activeSection === 'overview' ? (
          <OverviewDashboardView
            tutorName={tutorName}
            students={students}
            lessons={allLessons}
            isLoading={loadingStudents || loadingAllLessons}
            onRecordLesson={(studentId) => handleOpenRecordLesson(studentId)}
            onNewLesson={(studentId, mode) => handleOpenNewLesson(studentId, mode)}
            onAddStudent={() => setShowAddStudent(true)}
            onSelectStudent={(studentId) => {
              setSelectedStudentId(studentId);
              setActiveSection('students');
            }}
            onSelectLesson={(lesson) => {
              setLessonOrigin('overview');
              setSelectedLesson(lesson);
            }}
            onOpenAllLessons={() => {
              setActiveSection('lessons');
              void loadAllLessons(students);
            }}
            onOpenTeflGuide={() => setActiveSection('tefl')}
          />
        ) : activeSection === 'tefl' ? (
          <TeflGuideView />
        ) : activeSection === 'lessons' ? (
          <LessonsDashboardView
            lessons={allLessons}
            isLoading={loadingAllLessons}
            onNewLesson={() => handleOpenNewLesson()}
            onSelectLesson={(lesson) => {
              setLessonOrigin('lessons');
              setSelectedLesson(lesson);
            }}
          />
        ) : activeSection === 'forum' ? (
          <StudentForumView
            actor={{ role: 'tutor', studentId: 'tutor', name: tutorName }}
            isTutor={true}
            canDeleteOwnEmailPosts={true}
            onReportsCountChange={setOpenForumReportsCount}
          />
        ) : selectedStudent ? (
          <StudentProfileView
            student={selectedStudent}
            lessons={studentLessons}
            isLoadingLessons={loadingStudentLessons}
            onBack={() => setSelectedStudentId(null)}
            onNewLesson={() => handleOpenNewLesson(selectedStudent.id, 'audio')}
            onWriteLessonByHand={() => handleOpenNewLesson(selectedStudent.id, 'manual')}
            onRecordLesson={() => handleOpenRecordLesson(selectedStudent.id)}
            onAddStudent={() => setShowAddStudent(true)}
            onSelectLesson={(lesson) => {
              setLessonOrigin('student');
              setSelectedLesson(lesson);
            }}
            onUpdateProfile={handleUpdateStudentProfile}
            onDeleteStudent={() => handleDeleteStudent(selectedStudent)}
            onRenameLesson={(lessonId, newTitle) =>
              handleRenameLesson(selectedStudent.id, lessonId, newTitle)
            }
            onDownloadMonthlyReport={(_key, monthLabel, filtered) =>
              generateMonthlyReportPdf(selectedStudent, filtered, monthLabel, tutorName)
            }
            onGenerateAccessCode={async () => {
              const { plainCode, codeHash, codeHint } = await generateStudentAccessCode(
                selectedStudent,
                studentLessons,
              );
              setStudents((prev) =>
                prev.map((s) =>
                  s.id === selectedStudent.id
                    ? { ...s, accessCodeHash: codeHash, accessCodeHint: codeHint }
                    : s,
                ),
              );
              return plainCode;
            }}
            onRevokeAccessCode={async () => {
              await revokeStudentAccessCode(selectedStudent);
              setStudents((prev) =>
                prev.map((s) =>
                  s.id === selectedStudent.id
                    ? { ...s, accessCodeHash: '', accessCodeHint: '' }
                    : s,
                ),
              );
            }}
          />
        ) : (
          /* Students Directory View */
          <div className="max-w-[1040px] mx-auto space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-serif text-[32px] leading-tight text-ink">Students</h1>
                <p className="text-sm text-ink-subtle mt-1">
                  Track every student’s level, vocabulary bank, and recurring grammar progress.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddStudent(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add a student</span>
              </button>
            </div>

            {students.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
                  <div className="relative flex-1 max-w-xs min-w-[190px]">
                    <Search
                      className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search name or language…"
                      aria-label="Search students"
                      className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg bg-white border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
                    />
                  </div>

                  <div className="inline-flex items-center p-1 bg-white border border-hairline rounded-lg">
                    {(['ALL', 'A1', 'A2', 'B1', 'B2', 'C1+'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLevelFilter(lvl)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          levelFilter === lvl
                            ? 'bg-ink text-white'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {lvl === 'ALL' ? 'All levels' : lvl}
                      </button>
                    ))}
                  </div>

                  <select
                    aria-label="Filter by coaching attention"
                    value={attentionFilter}
                    onChange={(e) =>
                      setAttentionFilter(e.target.value as 'all' | 'needs-focus' | 'check-due')
                    }
                    className="px-3 py-2 rounded-lg border border-hairline bg-white text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-mist-line"
                  >
                    <option value="all">All students</option>
                    <option value="needs-focus">Needs focus</option>
                    <option value="check-due">3-lesson level check due</option>
                  </select>
                </div>

                <div
                  className="inline-flex items-center p-1 bg-white border border-hairline rounded-lg"
                  role="group"
                  aria-label="Roster view layout"
                >
                  <button
                    type="button"
                    onClick={() => setRosterView('cards')}
                    aria-label="Card view"
                    title="Card view"
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      rosterView === 'cards' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosterView('table')}
                    aria-label="Table view"
                    title="Compact table view"
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      rosterView === 'table' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {loadingStudents ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="h-36 rounded-2xl bg-white border border-hairline animate-pulse" />
                <div className="h-36 rounded-2xl bg-white border border-hairline animate-pulse" />
              </div>
            ) : students.length === 0 ? (
              <div className="bg-white border border-hairline rounded-2xl p-10 sm:p-12 text-center">
                <Users className="w-9 h-9 text-ink-subtle mx-auto" aria-hidden="true" />
                <h2 className="mt-4 font-serif text-2xl text-ink">
                  Welcome to Recap by Bibi
                </h2>
                <p className="mt-2 text-sm text-ink-muted max-w-md mx-auto leading-relaxed">
                  Add your first student to upload Preply audio recordings or transcripts, build their learning profile, and generate downloadable PDF recaps.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddStudent(true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add a student</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleImportFernando}
                    disabled={isImportingFernando}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-hairline bg-cream text-xs font-semibold text-ink hover:bg-[#f9eec5] disabled:opacity-70 transition-colors cursor-pointer"
                  >
                    <span>
                      {isImportingFernando
                        ? 'Importing Fernando…'
                        : 'Import Fernando’s Christmas lesson'}
                    </span>
                  </button>
                </div>
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="rounded-2xl bg-white border border-hairline p-10 text-center space-y-2">
                <p className="font-serif text-lg text-ink">No matching students</p>
                <p className="text-xs text-ink-subtle">
                  Try clearing your search or level filter to view all {students.length} students.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setLevelFilter('ALL');
                    setAttentionFilter('all');
                  }}
                  className="mt-2 inline-flex px-3.5 py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-desk cursor-pointer"
                >
                  Reset filters
                </button>
              </div>
            ) : rosterView === 'table' ? (
              <div className="rounded-2xl bg-white border border-hairline overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-hairline text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle bg-desk/45">
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-3">Level</th>
                      <th className="py-2.5 px-3">Trend</th>
                      <th className="py-2.5 px-3 text-right">Lessons</th>
                      <th className="py-2.5 px-3 text-right">STT</th>
                      <th className="py-2.5 px-3 text-right">Open focus</th>
                      <th className="py-2.5 px-4 text-right">Last lesson</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline tabular-nums">
                    {filteredStudents.map((student) => {
                      const openCount = student.focusItems.filter((i) => i.status === 'open').length;
                      const checkDue =
                        student.lessonCount > 0 && (student.lessonCount + 1) % 3 === 0;
                      return (
                        <tr
                          key={student.id}
                          onClick={() => setSelectedStudentId(student.id)}
                          className="hover:bg-desk/50 transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-4 font-semibold text-ink">
                            <div className="flex items-center gap-2">
                              <span>{student.name}</span>
                              {student.status === 'inactive' && (
                                <span className="text-[10px] font-medium text-ink-subtle">
                                  (Inactive)
                                </span>
                              )}
                              {checkDue && (
                                <span className="text-[10px] font-semibold text-[#7a5a10] bg-cream px-1.5 py-0.5 rounded">
                                  Check due
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-[#6e5415]">
                            {student.level || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                student.trend === 'Needs focus'
                                  ? 'bg-[#fef6dc] text-[#7a5a10]'
                                  : student.trend === 'Holding steady'
                                    ? 'bg-[#e9f1f7] text-[#2d587a]'
                                    : 'bg-[#e8f4ec] text-[#23633c]'
                              }`}
                            >
                              {student.trend}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right text-ink">{student.lessonCount}</td>
                          <td className="py-2.5 px-3 text-right text-ink-muted">
                            {student.lastSpeakingTime > 0 ? `${student.lastSpeakingTime}%` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-ink-muted">{openCount}</td>
                          <td className="py-2.5 px-4 text-right text-ink-subtle">
                            {student.lastLessonDate || 'Not yet'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-8">
                {(['active', 'inactive'] as const).map((groupStatus) => {
                  const groupList = filteredStudents.filter((s) => s.status === groupStatus);
                  if (groupList.length === 0) return null;
                  return (
                    <section key={groupStatus} className="space-y-3">
                      <h2 className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-subtle">
                        {groupStatus === 'active' ? 'Active' : 'Inactive'} ({groupList.length})
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {groupList.map((student) => {
                          const openCount = student.focusItems.filter(
                            (i) => i.status === 'open',
                          ).length;
                          const checkDue =
                            student.lessonCount > 0 && (student.lessonCount + 1) % 3 === 0;
                          return (
                            <button
                              key={student.id}
                              type="button"
                              onClick={() => setSelectedStudentId(student.id)}
                              className="text-left rounded-2xl bg-white border border-hairline p-5 hover:border-mist-line hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-4"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className="w-11 h-11 rounded-full bg-[#e9f1f7] border border-mist-line flex items-center justify-center text-base font-serif text-ink shrink-0">
                                    {student.name.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <h3 className="font-serif text-xl text-ink truncate">
                                      {student.name}
                                    </h3>
                                    <p className="text-xs text-ink-subtle truncate">
                                      {student.learningLanguage || 'English'}
                                      {student.nativeLanguage ? ` · ${student.nativeLanguage}` : ''}
                                      {openCount > 0 ? ` · ${openCount} open` : ''}
                                    </p>
                                  </div>
                                </div>
                                {student.level && (
                                  <span className="text-xs font-bold tracking-wide text-[#6e5415] shrink-0">
                                    {student.level}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between pt-3 border-t border-hairline text-xs text-ink-subtle tabular-nums">
                                <span>
                                  {student.lessonCount}{' '}
                                  {student.lessonCount === 1 ? 'lesson' : 'lessons'}
                                  {student.lastSpeakingTime > 0
                                    ? ` · ${student.lastSpeakingTime}% STT`
                                    : ''}
                                </span>
                                <span
                                  className={
                                    checkDue
                                      ? 'font-semibold text-[#7a5a10]'
                                      : student.status === 'active'
                                        ? 'font-semibold text-[#23633c]'
                                        : 'text-ink-subtle'
                                  }
                                >
                                  {checkDue
                                    ? 'Level check next'
                                    : student.lastLessonDate ||
                                      (student.status === 'active' ? 'Active' : 'Inactive')}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {showAddStudent && (
        <AddStudentModal
          onClose={() => setShowAddStudent(false)}
          onCreate={handleCreateStudent}
        />
      )}

      {showNewLesson && newLessonTargetStudent && (
        <NewLessonModal
          student={newLessonTargetStudent}
          previousLessons={
            newLessonTargetStudent.id === selectedStudentId
              ? studentLessons
              : allLessons.filter((l) => l.studentId === newLessonTargetStudent.id)
          }
          tutorName={tutorName}
          initialMode={newLessonInitialMode}
          onClose={() => setShowNewLesson(false)}
          onSaved={handleLessonSaved}
        />
      )}

      {showRecordLesson && students.length > 0 && (
        <RecordLessonModal
          students={students}
          initialStudentId={newLessonTargetStudentId || selectedStudentId || students[0].id}
          allLessons={allLessons}
          tutorName={tutorName}
          onClose={() => setShowRecordLesson(false)}
          onSaved={handleLessonSavedForStudent}
        />
      )}
    </div>
  );
}
