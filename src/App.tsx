/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  LogOut,
  Plus,
  Radio,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  createStudent,
  fetchAllLessons,
  fetchLessonsForStudent,
  fetchStudents,
  removeLesson,
  removeStudent,
  renameLesson,
  saveLessonForStudent,
  updateLessonStatus,
  updateStudentProfile,
} from './lib/workspaceDb';
import { FERNANDO_SAMPLE_LESSON } from './data/lessonNotes';
import { generateMonthlyReportPdf } from './utils/generateLessonPdf';
import { RecapLogo } from './components/RecapLogo';
import { AddStudentModal } from './components/AddStudentModal';
import { NewLessonModal } from './components/NewLessonModal';
import { RecordLessonModal } from './components/RecordLessonModal';
import { StudentProfileView } from './components/StudentProfileView';
import { LessonsDashboardView } from './components/LessonsDashboardView';
import { LessonDocumentView } from './components/LessonDocumentView';
import type {
  AnalyzedLessonResponse,
  EnglishVariant,
  FocusItem,
  LessonNoteRecord,
  LessonStatus,
  LessonWithStudent,
  StudentRecord,
} from './types';

type ActiveSection = 'students' | 'lessons';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeSection, setActiveSection] = useState<ActiveSection>('students');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [studentLessons, setStudentLessons] = useState<LessonNoteRecord[]>([]);
  const [allLessons, setAllLessons] = useState<LessonWithStudent[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<LessonNoteRecord | null>(null);
  const [lessonOrigin, setLessonOrigin] = useState<'student' | 'lessons'>('student');

  const [searchQuery, setSearchQuery] = useState('');
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [loadingStudentLessons, setLoadingStudentLessons] = useState(false);
  const [loadingAllLessons, setLoadingAllLessons] = useState(false);
  const [isImportingFernando, setIsImportingFernando] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [showAddStudent, setShowAddStudent] = useState(false);
  const [showNewLesson, setShowNewLesson] = useState(false);
  const [showRecordLesson, setShowRecordLesson] = useState(false);
  const [newLessonTargetStudentId, setNewLessonTargetStudentId] = useState<string | null>(null);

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
      return;
    }
    void (async () => {
      const list = await loadStudents();
      if (list.length > 0) {
        void loadAllLessons(list);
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
    if (!q) return students;
    return students.filter((s) => s.name.toLowerCase().includes(q));
  }, [students, searchQuery]);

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

  const handleOpenNewLesson = (studentId?: string) => {
    if (students.length === 0) {
      setShowAddStudent(true);
      return;
    }
    setNewLessonTargetStudentId(studentId || selectedStudentId || students[0].id);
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
    setStudentLessons((prev) => [lesson, ...prev]);
    setLessonOrigin(activeSection === 'lessons' ? 'lessons' : 'student');
    setSelectedLesson(lesson);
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
      status: 'active' | 'inactive';
      focusItems: FocusItem[];
    }>,
  ) => {
    if (!selectedStudent) return;
    setErrorBanner(null);
    try {
      await updateStudentProfile(selectedStudent.id, updates);
      setStudents((prev) =>
        prev.map((s) => {
          if (s.id !== selectedStudent.id) return s;
          const nextFocus = updates.focusItems ?? s.focusItems;
          return {
            ...s,
            ...updates,
            focusItems: nextFocus,
            recurringMistakes: nextFocus
              .filter((i) => i.status === 'open')
              .map((i) => i.text)
              .slice(0, 15),
          };
        }),
      );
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
      setStudentLessons((prev) =>
        prev.map((l) => (l.id === lesson.id ? { ...l, status } : l)),
      );
      setAllLessons((prev) =>
        prev.map((l) => (l.id === lesson.id ? { ...l, status } : l)),
      );
      setSelectedLesson((prev) => (prev && prev.id === lesson.id ? { ...prev, status } : prev));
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

  if (!user) {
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
            Tutor Workspace
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">
            Upload Preply audio recordings or lesson transcripts to generate Recap by Bibi student PDFs, track recurring mistakes over time, and get private coaching for every lesson.
          </p>

          {errorBanner && (
            <div className="mt-5 rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-4 py-2.5 text-xs text-[#8f2d24] text-left">
              {errorBanner}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            className="mt-7 w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-lg bg-ink text-white text-sm font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
          >
            <span>Sign in with Google</span>
          </button>

          <p className="mt-4 text-xs text-ink-subtle">
            Your students and lesson notes are saved privately to your account.
          </p>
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
              setActiveSection('students');
              setSelectedLesson(null);
            }}
            className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeSection === 'students'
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
              activeSection === 'lessons'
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
            onBack={() => {
              setSelectedLesson(null);
              if (lessonOrigin === 'lessons') {
                setActiveSection('lessons');
              } else {
                setActiveSection('students');
              }
            }}
            onUpdateStatus={(status) => handleUpdateLessonStatus(selectedLesson, status)}
            onRenameLesson={(title) =>
              handleRenameLesson(selectedLesson.studentId, selectedLesson.id, title)
            }
            onDeleteLesson={() => handleDeleteLesson(selectedLesson)}
          />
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
        ) : selectedStudent ? (
          <StudentProfileView
            student={selectedStudent}
            lessons={studentLessons}
            isLoadingLessons={loadingStudentLessons}
            onBack={() => setSelectedStudentId(null)}
            onNewLesson={() => handleOpenNewLesson(selectedStudent.id)}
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
              <div className="relative max-w-sm">
                <Search
                  className="w-4 h-4 text-ink-subtle absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search students…"
                  aria-label="Search students"
                  className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg bg-white border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
                />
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
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredStudents.map((student) => (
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
                          <h2 className="font-serif text-xl text-ink truncate">{student.name}</h2>
                          <p className="text-xs text-ink-subtle truncate">
                            {student.learningLanguage || 'English'}
                            {student.nativeLanguage ? ` · ${student.nativeLanguage}` : ''}
                          </p>
                        </div>
                      </div>
                      {student.level && (
                        <span className="px-2 py-0.5 rounded-full bg-cream text-[#6e5415] text-[10.5px] font-semibold shrink-0">
                          {student.level}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-hairline text-xs text-ink-subtle tabular-nums">
                      <span>
                        {student.lessonCount} {student.lessonCount === 1 ? 'lesson' : 'lessons'}
                        {student.lastSpeakingTime > 0
                          ? ` · ${student.lastSpeakingTime}% speaking`
                          : ''}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                          student.status === 'active'
                            ? 'bg-[#e8f4ec] text-[#23633c]'
                            : 'bg-desk text-ink-subtle'
                        }`}
                      >
                        {student.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </button>
                ))}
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
