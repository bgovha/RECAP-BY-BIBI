import { useMemo, useState } from 'react';
import { ChevronRight, FileAudio, Plus, Search } from 'lucide-react';
import type { LessonStatus, LessonWithStudent } from '../types';

interface LessonsDashboardViewProps {
  lessons: LessonWithStudent[];
  isLoading: boolean;
  onNewLesson: () => void;
  onSelectLesson: (lesson: LessonWithStudent) => void;
}

const GROUPS: {
  status: LessonStatus;
  title: string;
  subtitle: string;
  badgeClass: string;
}[] = [
  {
    status: 'draft',
    title: 'Needs review',
    subtitle: 'Freshly analyzed lessons waiting for you to double-check before sending.',
    badgeClass: 'bg-[#fef6dc] text-[#7a5a10]',
  },
  {
    status: 'confirmed',
    title: 'Confirmed',
    subtitle: 'Reviewed and ready to download or share with your student.',
    badgeClass: 'bg-[#e9f1f7] text-[#2d587a]',
  },
  {
    status: 'sent',
    title: 'Completed',
    subtitle: 'Sent and archived in your student progress history.',
    badgeClass: 'bg-[#e8f4ec] text-[#23633c]',
  },
];

export function LessonsDashboardView({
  lessons,
  isLoading,
  onNewLesson,
  onSelectLesson,
}: LessonsDashboardViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LessonStatus>('all');
  const [studentFilter, setStudentFilter] = useState<string>('all');

  const studentNames = useMemo(
    () =>
      Array.from(new Set(lessons.map((l) => l.studentName))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [lessons],
  );

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessons.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (studentFilter !== 'all' && l.studentName !== studentFilter) return false;
      if (!q) return true;
      return (
        l.title.toLowerCase().includes(q) ||
        l.studentName.toLowerCase().includes(q) ||
        l.vocabulary.some((v) => v.term.toLowerCase().includes(q))
      );
    });
  }, [lessons, query, statusFilter, studentFilter]);

  const visibleGroups =
    statusFilter === 'all' ? GROUPS : GROUPS.filter((g) => g.status === statusFilter);

  return (
    <div className="max-w-[980px] mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[32px] leading-tight text-ink">Lessons</h1>
          <p className="text-sm text-ink-subtle mt-1">
            Review, confirm, and track every recap across all your students.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewLesson}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Lesson</span>
        </button>
      </div>

      {lessons.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-xs min-w-[200px]">
              <Search
                className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title, student, or word…"
                aria-label="Search lessons"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-white border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>

            {studentNames.length > 1 && (
              <select
                aria-label="Filter by student"
                value={studentFilter}
                onChange={(e) => setStudentFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-hairline bg-white text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-mist-line"
              >
                <option value="all">All students ({studentNames.length})</option>
                {studentNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="inline-flex items-center p-1 bg-white border border-hairline rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'draft', label: 'Needs review' },
                { id: 'confirmed', label: 'Confirmed' },
                { id: 'sent', label: 'Completed' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === opt.id
                    ? 'bg-ink text-white'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="rounded-2xl bg-white border border-hairline p-10 text-center text-sm text-ink-subtle">
          Loading your lessons…
        </div>
      ) : lessons.length === 0 ? (
        <div className="rounded-2xl bg-white border border-dashed border-hairline p-12 text-center">
          <p className="font-serif text-xl text-ink">No lessons recorded yet</p>
          <p className="text-sm text-ink-subtle mt-1.5 mb-5">
            Upload a Preply audio file or paste a transcript to generate your first lesson dashboard.
          </p>
          <button
            type="button"
            onClick={onNewLesson}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Lesson</span>
          </button>
        </div>
      ) : filteredLessons.length === 0 ? (
        <div className="rounded-2xl bg-white border border-hairline p-10 text-center space-y-2">
          <p className="font-serif text-lg text-ink">No matching lessons</p>
          <p className="text-xs text-ink-subtle">
            Try clearing your search or selecting another student or workflow status.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
              setStudentFilter('all');
            }}
            className="mt-2 inline-flex px-3.5 py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-desk cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {visibleGroups.map((group) => {
            const groupLessons = filteredLessons.filter((l) => l.status === group.status);
            return (
              <section key={group.status} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-serif text-[20px] text-ink">{group.title}</h2>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums ${group.badgeClass}`}
                      >
                        {groupLessons.length}
                      </span>
                    </div>
                    <p className="text-xs text-ink-subtle mt-0.5">{group.subtitle}</p>
                  </div>
                </div>

                {groupLessons.length === 0 ? (
                  <div className="rounded-xl bg-white/60 border border-hairline px-5 py-4 text-xs text-ink-subtle">
                    Nothing in {group.title.toLowerCase()} right now.
                  </div>
                ) : (
                  <ul className="divide-y divide-hairline bg-white border border-hairline rounded-2xl overflow-hidden">
                    {groupLessons.map((lesson) => (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => onSelectLesson(lesson)}
                          className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 hover:bg-desk/50 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-10 h-10 rounded-full bg-[#e9f1f7] border border-mist-line flex items-center justify-center text-sm font-serif text-ink shrink-0">
                              {lesson.studentName.charAt(0).toUpperCase()}
                            </div>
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
                                {lesson.studentName}
                                {lesson.observedLevel || lesson.studentLevel
                                  ? ` (${lesson.observedLevel || lesson.studentLevel})`
                                  : ''}{' '}
                                · Lesson {lesson.lessonNumber} · {lesson.lessonLength} ·{' '}
                                {lesson.speakingTimePercent}% STT · {lesson.newWordsCount} words
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span className="hidden sm:inline text-xs text-ink-subtle tabular-nums">
                              {lesson.date}
                            </span>
                            <ChevronRight className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
