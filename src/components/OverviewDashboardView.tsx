import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileAudio,
  MessageSquarePlus,
  Plus,
  Radio,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type { LessonWithStudent, StudentRecord } from '../types';

interface OverviewDashboardViewProps {
  tutorName: string;
  students: StudentRecord[];
  lessons: LessonWithStudent[];
  isLoading: boolean;
  onRecordLesson: (studentId?: string) => void;
  onNewLesson: (studentId?: string, mode?: 'audio' | 'text' | 'manual') => void;
  onAddStudent: () => void;
  onSelectStudent: (studentId: string) => void;
  onSelectLesson: (lesson: LessonWithStudent) => void;
  onOpenAllLessons: () => void;
  onOpenTeflGuide: () => void;
}

export function OverviewDashboardView({
  tutorName,
  students,
  lessons,
  isLoading,
  onRecordLesson,
  onNewLesson,
  onAddStudent,
  onSelectStudent,
  onSelectLesson,
  onOpenAllLessons,
  onOpenTeflGuide,
}: OverviewDashboardViewProps) {
  const activeStudents = students.filter((s) => s.status === 'active');
  const draftLessons = lessons.filter((l) => l.status === 'draft');
  const studentRequests = students.filter((s) => s.studentSuggestion.trim().length > 0);
  const dueForLevelCheck = activeStudents.filter(
    (s) => s.lessonCount > 0 && (s.lessonCount + 1) % 3 === 0,
  );
  const recentLessons = lessons.slice(0, 5);
  const avgSpeakingTime =
    lessons.length > 0
      ? Math.round(lessons.reduce((sum, l) => sum + l.speakingTimePercent, 0) / lessons.length)
      : 0;

  const prepQueue = activeStudents.slice(0, 5).map((student) => {
    const lastLesson = lessons.find((l) => l.studentId === student.id);
    const openFocus = student.focusItems.find((i) => i.status === 'open')?.text;
    return { student, lastLesson, openFocus };
  });

  return (
    <div className="max-w-[1040px] mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-subtle">
            Tutor Workspace
          </p>
          <h1 className="font-serif text-[32px] leading-tight text-ink mt-1">
            Welcome back, {tutorName}
          </h1>
          <p className="text-sm text-ink-subtle mt-1">
            Review draft notes, respond to student lesson requests, and prepare your next classes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onRecordLesson()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#efc9c5] bg-[#fdf2f1] text-[#b5372a] text-xs font-semibold hover:bg-[#fae4e2] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Record Lesson</span>
          </button>
          <button
            type="button"
            onClick={() => onNewLesson()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Lesson</span>
          </button>
          <button
            type="button"
            onClick={onAddStudent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-white text-xs font-semibold text-ink hover:bg-desk transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add student</span>
          </button>
        </div>
      </div>

      {/* Summary metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
            Active students
          </p>
          <p className="font-serif text-3xl text-ink mt-1.5 tabular-nums">
            {activeStudents.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
            Needs review
          </p>
          <p className="font-serif text-3xl text-ink mt-1.5 tabular-nums">
            {draftLessons.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
            Student requests
          </p>
          <p className="font-serif text-3xl text-ink mt-1.5 tabular-nums">
            {studentRequests.length}
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
            Avg. Student STT
          </p>
          <p className="font-serif text-3xl text-ink mt-1.5 tabular-nums">
            {avgSpeakingTime > 0 ? `${avgSpeakingTime}%` : '—'}
          </p>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column: Needs review + Class Prep + Recent lessons */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[21px] text-ink">Needs review</h2>
                <p className="text-xs text-ink-subtle mt-0.5">
                  Freshly analyzed lessons waiting for you to edit, confirm, and share.
                </p>
              </div>
              {lessons.length > 0 && (
                <button
                  type="button"
                  onClick={onOpenAllLessons}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d587a] hover:text-ink cursor-pointer whitespace-nowrap"
                >
                  <span>All lessons</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            {isLoading ? (
              <p className="text-xs text-ink-subtle py-4">Loading lessons…</p>
            ) : draftLessons.length === 0 ? (
              <div className="rounded-xl bg-[#f7faf8] border border-[#cde6d5] px-4 py-3.5 flex items-center gap-2.5 text-xs text-[#23633c]">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>You’re all caught up — no draft lessons waiting for review.</span>
              </div>
            ) : (
              <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
                {draftLessons.slice(0, 6).map((lesson) => (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      onClick={() => onSelectLesson(lesson)}
                      className="w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 bg-cream/35 hover:bg-cream/65 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-ink truncate">
                            {lesson.title}
                          </span>
                          {lesson.sourceType === 'audio' && (
                            <FileAudio
                              className="w-3.5 h-3.5 text-ink-subtle shrink-0"
                              aria-label="Audio lesson"
                            />
                          )}
                        </div>
                        <p className="text-xs text-ink-subtle mt-0.5 tabular-nums truncate">
                          {lesson.studentName} · Lesson {lesson.lessonNumber} · {lesson.date}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#7a5a10] whitespace-nowrap shrink-0">
                        Review →
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {prepQueue.length > 0 && (
            <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
              <div>
                <h2 className="font-serif text-[21px] text-ink">Class prep snapshot</h2>
                <p className="text-xs text-ink-subtle mt-0.5">
                  Where you left off with active students and their top open grammar focus.
                </p>
              </div>
              <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
                {prepQueue.map(({ student, lastLesson, openFocus }) => (
                  <li
                    key={student.id}
                    className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-desk/35 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectStudent(student.id)}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-ink">{student.name}</span>
                        {student.level && (
                          <span className="text-ink-subtle font-medium">{student.level}</span>
                        )}
                        <span className="text-ink-subtle tabular-nums">
                          · {student.lessonCount} {student.lessonCount === 1 ? 'lesson' : 'lessons'}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5 truncate">
                        {lastLesson?.lessonEndedAt
                          ? `Left off: ${lastLesson.lessonEndedAt}`
                          : openFocus
                            ? `Focus: ${openFocus}`
                            : student.goals || 'Ready for first lesson notes'}
                      </p>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRecordLesson(student.id)}
                        className="px-2.5 py-1 rounded-md border border-[#efc9c5] bg-[#fdf2f1] text-[#b5372a] text-[11px] font-semibold hover:bg-[#fae4e2] cursor-pointer"
                      >
                        Record
                      </button>
                      <button
                        type="button"
                        onClick={() => onNewLesson(student.id)}
                        className="px-2.5 py-1 rounded-md border border-hairline bg-white text-ink text-[11px] font-semibold hover:bg-desk cursor-pointer"
                      >
                        Upload
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[21px] text-ink">Recent lessons</h2>
                <p className="text-xs text-ink-subtle mt-0.5">
                  Jump straight back into your latest student recaps and PDFs.
                </p>
              </div>
            </div>

            {recentLessons.length === 0 ? (
              <div className="rounded-xl bg-desk/60 border border-dashed border-hairline p-7 text-center">
                <BookOpen className="w-6 h-6 text-ink-subtle mx-auto" aria-hidden="true" />
                <p className="mt-2 font-serif text-lg text-ink">No lessons yet</p>
                <p className="text-xs text-ink-subtle mt-1 mb-4">
                  Record a live lesson or upload audio/transcript to generate your first TEFL-calibrated notes.
                </p>
                <button
                  type="button"
                  onClick={() => onNewLesson()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Lesson</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
                {recentLessons.map((lesson) => (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      onClick={() => onSelectLesson(lesson)}
                      className="w-full text-left px-4 py-3 flex items-center justify-between gap-3 hover:bg-desk/50 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-ink truncate">{lesson.title}</p>
                        <p className="text-xs text-ink-subtle mt-0.5 tabular-nums truncate">
                          {lesson.studentName} · Lesson {lesson.lessonNumber} · {lesson.speakingTimePercent}% STT · {lesson.date}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-ink-subtle shrink-0" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right column: Student requests + Level checks + TEFL Playbook link */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl bg-gradient-to-br from-[#e9f1f7] to-[#f4f8fb] border border-mist-line p-6 space-y-4">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.09em] text-[#2d587a]">
              <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
              <span>Student topic requests</span>
            </div>

            {studentRequests.length === 0 ? (
              <p className="text-xs text-ink-muted leading-relaxed">
                No topic requests waiting right now. Students can suggest topics or questions from their Student Portal anytime.
              </p>
            ) : (
              <ul className="space-y-3">
                {studentRequests.map((student) => (
                  <li
                    key={student.id}
                    className="rounded-xl bg-white border border-mist-line p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectStudent(student.id)}
                        className="font-semibold text-xs text-ink hover:text-[#2d587a] cursor-pointer"
                      >
                        {student.name} {student.level ? `· ${student.level}` : ''}
                      </button>
                      {student.studentSuggestionUpdatedAt && (
                        <span className="text-[11px] text-ink-subtle">
                          {student.studentSuggestionUpdatedAt}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted leading-relaxed">
                      “{student.studentSuggestion}”
                    </p>
                    <div className="pt-1 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onNewLesson(student.id)}
                        className="text-[11.5px] font-semibold text-[#2d587a] hover:underline cursor-pointer"
                      >
                        Prepare lesson →
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectStudent(student.id)}
                        className="text-[11.5px] font-semibold text-ink-subtle hover:text-ink cursor-pointer"
                      >
                        Open profile
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-3.5">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.09em] text-ink-subtle">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>3-Lesson CEFR checks due</span>
            </div>

            {dueForLevelCheck.length === 0 ? (
              <p className="text-xs text-ink-muted leading-relaxed">
                Every student’s CEFR level automatically reassesses every 3 lessons against your TEFL rubric.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {dueForLevelCheck.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onSelectStudent(s.id)}
                      className="w-full text-left rounded-xl bg-desk/60 hover:bg-desk px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink truncate">
                          {s.name} · {s.level || 'Evaluating'}
                        </p>
                        <p className="text-[11px] text-ink-subtle tabular-nums">
                          Lesson {s.lessonCount + 1} triggers automatic reassessment
                        </p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-ink-subtle shrink-0" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl bg-cream/65 border border-[#ecd99b] p-5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#7a5a10]">
              150-Hour TEFL Companion
            </p>
            <p className="text-xs text-ink leading-relaxed">
              Need a quick refresher on CEFR Can-Do descriptors, Concept Checking Questions (CCQs), delayed correction, or online lesson staging?
            </p>
            <button
              type="button"
              onClick={onOpenTeflGuide}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:underline cursor-pointer"
            >
              <span>Open TEFL Playbook</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
