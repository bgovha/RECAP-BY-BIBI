import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileAudio,
  KeyRound,
  Loader2,
  PenLine,
  Pencil,
  Plus,
  Radio,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  EnglishVariant,
  FocusItem,
  LessonNoteRecord,
  LessonStatus,
  StudentRecord,
} from '../types';

interface WarmupPlan {
  warmerQuestion: string;
  targetWordsToRecycle: string[];
  quickGrammarCheck: {
    targetPattern: string;
    promptForStudent: string;
    ccqCheck: string;
  };
  roleplayTask: string;
}

interface StudentProfileViewProps {
  student: StudentRecord;
  lessons: LessonNoteRecord[];
  isLoadingLessons: boolean;
  onBack: () => void;
  onNewLesson: () => void;
  onWriteLessonByHand?: () => void;
  onRecordLesson: () => void;
  onAddStudent: () => void;
  onSelectLesson: (lesson: LessonNoteRecord) => void;
  onUpdateProfile: (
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
  ) => Promise<void>;
  onDeleteStudent: () => Promise<void>;
  onRenameLesson: (lessonId: string, newTitle: string) => Promise<void>;
  onDownloadMonthlyReport: (monthKey: string, monthLabel: string, filtered: LessonNoteRecord[]) => void;
  onGenerateAccessCode: () => Promise<string>;
  onRevokeAccessCode: () => Promise<void>;
}

const STATUS_META: Record<LessonStatus, { label: string; className: string }> = {
  draft: { label: 'Needs review', className: 'bg-[#fef6dc] text-[#7a5a10]' },
  confirmed: { label: 'Confirmed', className: 'bg-[#e9f1f7] text-[#2d587a]' },
  sent: { label: 'Completed', className: 'bg-[#e8f4ec] text-[#23633c]' },
};

function getMonthKey(lesson: LessonNoteRecord): string {
  if (lesson.isoDate && /^\d{4}-\d{2}/.test(lesson.isoDate)) {
    return lesson.isoDate.slice(0, 7);
  }
  const d = new Date(lesson.date);
  if (!Number.isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  return 'recent';
}

function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'recent') return 'Recent lessons';
  const [y, m] = monthKey.split('-');
  const d = new Date(Number(y), Number(m) - 1, 1);
  if (Number.isNaN(d.getTime())) return monthKey;
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function StudentProfileView({
  student,
  lessons,
  isLoadingLessons,
  onBack,
  onNewLesson,
  onWriteLessonByHand,
  onRecordLesson,
  onAddStudent,
  onSelectLesson,
  onUpdateProfile,
  onDeleteStudent,
  onRenameLesson,
  onDownloadMonthlyReport,
  onGenerateAccessCode,
  onRevokeAccessCode,
}: StudentProfileViewProps) {
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState(student.name);
  const [editLevel, setEditLevel] = useState(student.level);
  const [editLearning, setEditLearning] = useState(student.learningLanguage || 'English');
  const [editNative, setEditNative] = useState(student.nativeLanguage);
  const [editVariant, setEditVariant] = useState<EnglishVariant>(student.englishVariant);
  const [editRate, setEditRate] = useState(student.hourlyRate);
  const [editGoals, setEditGoals] = useState(student.goals);
  const [editInterests, setEditInterests] = useState(student.interests.join(', '));

  const [emailDraft, setEmailDraft] = useState(student.email);
  const [notesDraft, setNotesDraft] = useState(student.notes);
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyCode, setBusyCode] = useState(false);
  const [newFocusDraft, setNewFocusDraft] = useState('');
  const [addingFocus, setAddingFocus] = useState(false);
  const [activeRecurringWord, setActiveRecurringWord] = useState<string | null>(null);
  const [warmupPlan, setWarmupPlan] = useState<WarmupPlan | null>(null);
  const [loadingWarmup, setLoadingWarmup] = useState(false);
  const [warmupError, setWarmupError] = useState<string | null>(null);
  const [copiedWarmup, setCopiedWarmup] = useState(false);

  // Keep draft inputs in sync when switching students or when AI autofills private notes
  useEffect(() => {
    setEmailDraft(student.email);
  }, [student.id, student.email]);

  useEffect(() => {
    setNotesDraft(student.notes);
  }, [student.id, student.notes]);

  useEffect(() => {
    setWarmupPlan(null);
    setWarmupError(null);
    setActiveRecurringWord(null);
    setNewFocusDraft('');
  }, [student.id]);

  const totalLessonCount = lessons.length || student.lessonCount;
  const lessonsUntilReview =
    totalLessonCount === 0 ? 3 : 3 - (totalLessonCount % 3);

  const openItems = useMemo(
    () => student.focusItems.filter((i) => i.status === 'open'),
    [student.focusItems],
  );
  const resolvedItems = useMemo(
    () => student.focusItems.filter((i) => i.status === 'resolved'),
    [student.focusItems],
  );

  const monthOptions = useMemo(() => {
    const map = new Map<string, LessonNoteRecord[]>();
    for (const lesson of lessons) {
      const key = getMonthKey(lesson);
      const list = map.get(key) ?? [];
      list.push(lesson);
      map.set(key, list);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, items]) => ({ key, label: formatMonthLabel(key), items }));
  }, [lessons]);

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const activeMonthKey = selectedMonth || monthOptions[0]?.key || '';
  const activeMonthOption = monthOptions.find((m) => m.key === activeMonthKey) ?? monthOptions[0];

  const latestLesson = lessons[0];
  const warmupWords = latestLesson?.vocabulary.slice(0, 3).map((v) => v.term) ?? [];
  const topFocus = openItems[0]?.text;
  const totalWords = useMemo(() => {
    const fromLessons = lessons.reduce((sum, l) => sum + l.newWordsCount, 0);
    return Math.max(student.vocabBankCount, fromLessons);
  }, [lessons, student.vocabBankCount]);

  const levelTimeline = useMemo(() => {
    return [...lessons]
      .sort((a, b) => a.lessonNumber - b.lessonNumber)
      .slice(-8)
      .map((l) => ({
        id: l.id,
        lessonNumber: l.lessonNumber,
        observedLevel: l.observedLevel || student.level || '—',
        stt: l.speakingTimePercent,
        isMilestone: l.lessonNumber % 3 === 0,
        title: l.title,
      }));
  }, [lessons, student.level]);

  const recurringWords = useMemo(() => {
    const counts = new Map<
      string,
      { term: string; count: number; definition: string; example: string }
    >();
    for (const lesson of lessons) {
      const seenInLesson = new Set<string>();
      for (const item of lesson.vocabulary) {
        const clean = item.term.trim();
        if (!clean) continue;
        const key = clean.toLowerCase();
        if (seenInLesson.has(key)) continue;
        seenInLesson.add(key);
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, {
            term: clean,
            count: 1,
            definition: item.definition,
            example: item.example,
          });
        }
      }
    }
    return Array.from(counts.values())
      .filter((entry) => entry.count >= 2)
      .sort((a, b) => b.count - a.count || a.term.localeCompare(b.term))
      .slice(0, 8);
  }, [lessons]);

  const selectedRecurringEntry = useMemo(
    () => recurringWords.find((w) => w.term === activeRecurringWord) ?? null,
    [recurringWords, activeRecurringWord],
  );

  const handleSaveEditProfile = async () => {
    const parsedInterests = editInterests
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);
    await onUpdateProfile({
      name: editName,
      level: editLevel,
      learningLanguage: editLearning,
      nativeLanguage: editNative,
      englishVariant: editVariant,
      hourlyRate: editRate,
      goals: editGoals,
      interests: parsedInterests,
    });
    setIsEditingProfile(false);
  };

  const handleToggleFocus = async (itemText: string) => {
    const updated = student.focusItems.map((item) =>
      item.text === itemText
        ? { ...item, status: (item.status === 'open' ? 'resolved' : 'open') as 'open' | 'resolved' }
        : item,
    );
    await onUpdateProfile({ focusItems: updated });
  };

  const handleAddFocus = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFocusDraft.trim().slice(0, 120);
    if (!clean) return;
    setAddingFocus(true);
    try {
      const exists = student.focusItems.some(
        (i) => i.text.toLowerCase() === clean.toLowerCase(),
      );
      const updated = exists
        ? student.focusItems.map((i) =>
            i.text.toLowerCase() === clean.toLowerCase()
              ? { ...i, status: 'open' as const }
              : i,
          )
        : [{ text: clean, lessonsCount: 1, status: 'open' as const }, ...student.focusItems];
      await onUpdateProfile({ focusItems: updated.slice(0, 30) });
      setNewFocusDraft('');
    } finally {
      setAddingFocus(false);
    }
  };

  const handleGenerateWarmup = async () => {
    setLoadingWarmup(true);
    setWarmupError(null);
    try {
      const recentVocab = Array.from(
        new Set(
          lessons
            .slice(0, 3)
            .flatMap((l) => l.vocabulary.map((v) => v.term))
            .filter(Boolean),
        ),
      ).slice(0, 12);

      const res = await fetch('/api/generate-warmup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.name,
          studentLevel: student.level || 'B1',
          englishVariant: student.englishVariant,
          nativeLanguage: student.nativeLanguage,
          studentGoals: student.goals,
          lessonEndedAt: latestLesson?.lessonEndedAt || '',
          studentSuggestion: student.studentSuggestion || '',
          openFocusItems: openItems.slice(0, 5).map((i) => i.text),
          recentVocab,
          interests: student.interests,
          tutorName: 'Brenda',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not generate warm-up.');
      }
      setWarmupPlan(data as WarmupPlan);
    } catch (err) {
      setWarmupError(
        err instanceof Error ? err.message : 'Could not generate warm-up right now.',
      );
    } finally {
      setLoadingWarmup(false);
    }
  };

  const handleSaveEmail = async () => {
    if (emailDraft === student.email) return;
    setSavingEmail(true);
    try {
      await onUpdateProfile({ email: emailDraft });
    } finally {
      setSavingEmail(false);
    }
  };

  const handleSaveNotes = async () => {
    if (notesDraft === student.notes) return;
    setSavingNotes(true);
    try {
      await onUpdateProfile({ notes: notesDraft });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleCommitRename = async (lessonId: string) => {
    if (renameText.trim()) {
      await onRenameLesson(lessonId, renameText.trim());
    }
    setRenamingId(null);
  };

  const trendBadgeStyle =
    student.trend === 'Needs focus'
      ? 'bg-[#fef6dc] text-[#7a5a10]'
      : student.trend === 'Holding steady'
        ? 'bg-[#e9f1f7] text-[#2d587a]'
        : 'bg-[#e8f4ec] text-[#23633c]';

  return (
    <div className="max-w-[1100px] mx-auto space-y-6">
      {/* Header matching attached student profile structure */}
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-subtle hover:text-ink mb-4 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>All students</span>
        </button>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-full bg-[#e9f1f7] border border-mist-line flex items-center justify-center text-xl font-serif text-ink shrink-0">
              {student.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-serif text-[28px] leading-tight text-ink truncate">
                  {student.name}
                </h1>
                {student.level && (
                  <span className="text-xs font-bold tracking-wide text-[#6e5415] tabular-nums">
                    {student.level}
                  </span>
                )}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    student.status === 'active'
                      ? 'bg-[#e8f4ec] text-[#23633c]'
                      : 'bg-desk text-ink-subtle'
                  }`}
                >
                  {student.status === 'active' ? 'Active' : 'Inactive'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditName(student.name);
                    setEditLevel(student.level);
                    setEditLearning(student.learningLanguage || 'English');
                    setEditNative(student.nativeLanguage);
                    setEditVariant(student.englishVariant);
                    setEditRate(student.hourlyRate);
                    setEditGoals(student.goals);
                    setEditInterests(student.interests.join(', '));
                    setIsEditingProfile((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-hairline bg-white text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  <span>Edit profile</span>
                </button>
              </div>
              {student.goals && (
                <p className="text-xs text-ink-subtle mt-1 truncate max-w-xl">{student.goals}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onRecordLesson}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#efc9c5] bg-[#fdf2f1] text-[#b5372a] text-xs font-semibold hover:bg-[#fae4e2] transition-colors cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Record Lesson</span>
            </button>
            <button
              type="button"
              onClick={onNewLesson}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New Lesson</span>
            </button>
            <button
              type="button"
              onClick={onAddStudent}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-white text-xs font-semibold text-ink hover:bg-desk transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add a student</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline edit profile drawer */}
      {isEditingProfile && (
        <div className="rounded-xl bg-white border border-hairline p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg text-ink">Edit profile</h2>
            <button
              type="button"
              onClick={() => setIsEditingProfile(false)}
              className="text-xs font-semibold text-ink-subtle hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="Name"
              className="px-3 py-2 text-xs rounded-lg border border-hairline"
            />
            <input
              type="text"
              value={editLevel}
              onChange={(e) => setEditLevel(e.target.value)}
              placeholder="Level (e.g. B1)"
              className="px-3 py-2 text-xs rounded-lg border border-hairline"
            />
            <input
              type="text"
              value={editLearning}
              onChange={(e) => setEditLearning(e.target.value)}
              placeholder="Learning language"
              className="px-3 py-2 text-xs rounded-lg border border-hairline"
            />
            <input
              type="text"
              value={editNative}
              onChange={(e) => setEditNative(e.target.value)}
              placeholder="Native language"
              className="px-3 py-2 text-xs rounded-lg border border-hairline"
            />
            <select
              value={editVariant}
              onChange={(e) => setEditVariant(e.target.value as EnglishVariant)}
              className="px-3 py-2 text-xs rounded-lg border border-hairline bg-white"
            >
              <option value="British English">British English</option>
              <option value="American English">American English</option>
            </select>
            <input
              type="text"
              value={editRate}
              onChange={(e) => setEditRate(e.target.value)}
              placeholder="Hourly rate (e.g. $20/hr)"
              className="px-3 py-2 text-xs rounded-lg border border-hairline"
            />
          </div>
          <input
            type="text"
            value={editGoals}
            onChange={(e) => setEditGoals(e.target.value)}
            placeholder="Student learning goals"
            className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
          />
          <input
            type="text"
            value={editInterests}
            onChange={(e) => setEditInterests(e.target.value)}
            placeholder="Interests (comma-separated, auto-filled from lessons)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveEditProfile}
              className="px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
            >
              Save changes
            </button>
          </div>
        </div>
      )}

      {/* 2-Column Student Profile Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Profile */}
        <div className="lg:col-span-4 space-y-4">
          <div className="rounded-2xl bg-white border border-hairline p-5 space-y-5">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.09em] text-ink-subtle">
              Profile
            </h2>

            <dl className="space-y-3 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">Learning</dt>
                <dd className="font-semibold text-ink text-right">{student.learningLanguage || 'English'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">Goal</dt>
                <dd className="font-medium text-ink text-right max-w-[170px] truncate">
                  {student.goals || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">Native language</dt>
                <dd className="font-semibold text-ink text-right">{student.nativeLanguage || '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">English variant</dt>
                <dd className="font-semibold text-ink text-right">{student.englishVariant}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">Hourly rate</dt>
                <dd className="font-semibold text-ink text-right">{student.hourlyRate || '—'}</dd>
              </div>
              <div className="pt-2 border-t border-hairline flex justify-between gap-3">
                <dt className="text-ink-subtle">Lessons taught</dt>
                <dd className="font-semibold text-ink tabular-nums">{lessons.length || student.lessonCount}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">Vocabulary bank</dt>
                <dd className="font-semibold text-ink tabular-nums">{totalWords} words</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-subtle">Last lesson</dt>
                <dd className="font-semibold text-ink text-right">
                  {student.lastLessonDate || 'Not yet'}
                </dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-hairline">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2">
                Interests
              </h3>
              {student.interests.length > 0 ? (
                <p className="text-xs leading-relaxed text-ink">
                  {student.interests.join(' · ')}
                </p>
              ) : (
                <p className="text-xs text-ink-subtle">
                  Auto-filled after each lesson based on what {student.name} loves talking about.
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-hairline">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2">
                Areas to improve
              </h3>
              {openItems.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-ink-muted">
                  {openItems.slice(0, 4).map((item) => (
                    <li key={item.text} className="leading-snug">
                      • {item.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-ink-subtle">
                  Focus areas appear automatically after the first analyzed lesson.
                </p>
              )}
            </div>

            <div className="pt-4 border-t border-hairline space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="profile-email" className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Email (Student Portal login)
                </label>
                {savingEmail && <span className="text-[10.5px] text-ink-subtle">Saving…</span>}
              </div>
              <input
                id="profile-email"
                type="email"
                value={emailDraft}
                onChange={(e) => setEmailDraft(e.target.value)}
                onBlur={handleSaveEmail}
                placeholder="Student Google email to view progress & PDFs"
                className="w-full px-3 py-2 text-xs rounded-lg border border-hairline bg-desk/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>

            <div className="pt-4 border-t border-hairline space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Private Access Code</span>
                </span>
                {student.accessCodeHint && (
                  <span className="text-[10.5px] font-semibold text-[#23633c] bg-[#e8f4ec] px-2 py-0.5 rounded-full">
                    Active
                  </span>
                )}
              </div>

              <p className="text-[11px] leading-relaxed text-ink-subtle">
                For students who don’t want to share an email. Gives view-only access to their progress, PDFs, and next-lesson suggestion box.
              </p>

              {generatedCode && (
                <div className="rounded-lg bg-cream border border-[#ecd99b] px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#7a5a10]">
                      Copy &amp; send to {student.name}
                    </p>
                    <p className="font-mono text-sm font-bold text-ink tracking-wider mt-0.5">
                      {generatedCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(generatedCode);
                      setCopiedCode(true);
                      window.setTimeout(() => setCopiedCode(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-hairline text-[11px] font-semibold text-ink hover:bg-desk cursor-pointer shrink-0"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              )}

              {!generatedCode && student.accessCodeHint && (
                <p className="font-mono text-xs text-ink-muted bg-desk/70 border border-hairline rounded-lg px-3 py-1.5">
                  {student.accessCodeHint}
                </p>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyCode}
                  onClick={async () => {
                    setBusyCode(true);
                    try {
                      const code = await onGenerateAccessCode();
                      setGeneratedCode(code);
                    } finally {
                      setBusyCode(false);
                    }
                  }}
                  className="flex-1 py-1.5 px-3 rounded-lg border border-hairline bg-white hover:bg-desk text-[11.5px] font-semibold text-ink cursor-pointer disabled:opacity-60"
                >
                  {student.accessCodeHint ? 'Reset code' : 'Generate code'}
                </button>
                {student.accessCodeHint && (
                  <button
                    type="button"
                    disabled={busyCode}
                    onClick={async () => {
                      setBusyCode(true);
                      try {
                        await onRevokeAccessCode();
                        setGeneratedCode(null);
                      } finally {
                        setBusyCode(false);
                      }
                    }}
                    className="py-1.5 px-3 rounded-lg border border-[#efc9c5] text-[11.5px] font-semibold text-[#8f2d24] hover:bg-[#fdf2f1] cursor-pointer disabled:opacity-60"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-hairline space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="profile-notes" className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Notes
                </label>
                {savingNotes && <span className="text-[10.5px] text-ink-subtle">Saving…</span>}
              </div>
              <textarea
                id="profile-notes"
                rows={4}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={handleSaveNotes}
                placeholder="Private notes about this student — only visible to you."
                className="w-full px-3 py-2 text-xs leading-relaxed rounded-lg border border-hairline bg-desk/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-mist-line resize-y"
              />
            </div>

            <div className="pt-3 border-t border-hairline flex flex-col gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    status: student.status === 'active' ? 'inactive' : 'active',
                  })
                }
                className="w-full py-2 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink hover:bg-desk transition-colors cursor-pointer"
              >
                {student.status === 'active' ? 'Mark as inactive' : 'Mark as active'}
              </button>
              <button
                type="button"
                onClick={onDeleteStudent}
                className="w-full py-1.5 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#8f2d24] hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete student…</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Suggested next + Journey so far + Lesson history */}
        <div className="lg:col-span-8 space-y-6">
          {/* Suggested next + AI Warm-Up Prep */}
          <div className="rounded-2xl border border-mist-line bg-gradient-to-br from-[#e9f1f7] to-[#f4f8fb] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.09em] text-[#2d587a]">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Suggested next</span>
              </div>
              <button
                type="button"
                disabled={loadingWarmup}
                onClick={handleGenerateWarmup}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-mist-line text-[11.5px] font-semibold text-[#2d587a] hover:text-ink hover:border-ink/30 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {loadingWarmup ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{loadingWarmup ? 'Building warm-up…' : 'Generate 5-min AI warm-up'}</span>
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <h2 className="font-serif text-xl text-ink">
                  Where to take {student.name} next
                </h2>
                <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                  {topFocus
                    ? `Keep an eye on “${topFocus}” — weaving it into a quick speaking roleplay or story prompt next class will help it stick.`
                    : latestLesson?.nextLessonSuggestions?.[0] ||
                      `Upload ${student.name}’s first lesson audio or transcript to unlock tailored next-lesson recommendations.`}
                </p>
              </div>

              {latestLesson?.lessonEndedAt && (
                <div className="rounded-xl bg-white/85 border border-mist-line px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2d587a] mb-1">
                    Where we left off (Lesson {latestLesson.lessonNumber})
                  </p>
                  <p className="text-xs text-ink leading-relaxed">{latestLesson.lessonEndedAt}</p>
                </div>
              )}

              {student.studentSuggestion && (
                <div className="rounded-xl bg-white border border-[#ecd99b] px-4 py-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#7a5a10]">
                      Requested by {student.name}
                    </p>
                    {student.studentSuggestionUpdatedAt && (
                      <span className="text-[10.5px] text-ink-subtle">
                        {student.studentSuggestionUpdatedAt}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink leading-relaxed">{student.studentSuggestion}</p>
                </div>
              )}

              {latestLesson?.ceflCanDo && (
                <div className="rounded-xl bg-white/80 border border-mist-line px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-1">
                    Latest Can-Do milestone
                  </p>
                  <p className="text-xs text-ink leading-relaxed">{latestLesson.ceflCanDo}</p>
                </div>
              )}

              {warmupError && (
                <div className="rounded-xl bg-[#fdf2f1] border border-[#efc9c5] px-4 py-2.5 text-xs text-[#8f2d24]">
                  {warmupError}
                </div>
              )}

              {warmupPlan ? (
                <div className="rounded-xl bg-white border border-mist-line p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2d587a]">
                      Ready-to-teach 5-min warm-up
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const text = [
                          `Warm-up starter: ${warmupPlan.warmerQuestion}`,
                          `Words to recycle: ${warmupPlan.targetWordsToRecycle.join(', ')}`,
                          `Grammar drill (${warmupPlan.quickGrammarCheck.targetPattern}): ${warmupPlan.quickGrammarCheck.promptForStudent}`,
                          `CCQ: ${warmupPlan.quickGrammarCheck.ccqCheck}`,
                          `Role-play: ${warmupPlan.roleplayTask}`,
                        ].join('\n\n');
                        void navigator.clipboard?.writeText(text);
                        setCopiedWarmup(true);
                        window.setTimeout(() => setCopiedWarmup(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2d587a] hover:underline cursor-pointer"
                    >
                      <Copy className="w-3 h-3" aria-hidden="true" />
                      <span>{copiedWarmup ? 'Copied!' : 'Copy'}</span>
                    </button>
                  </div>
                  <div className="space-y-2 text-xs text-ink">
                    <p>
                      <span className="font-semibold">Opening prompt:</span>{' '}
                      {warmupPlan.warmerQuestion}
                    </p>
                    {warmupPlan.targetWordsToRecycle.length > 0 && (
                      <p>
                        <span className="font-semibold">Words to recycle:</span>{' '}
                        {warmupPlan.targetWordsToRecycle.join(' · ')}
                      </p>
                    )}
                    <div className="rounded-lg bg-cream/55 border border-[#ecd99b]/70 px-3 py-2 space-y-1">
                      <p className="font-semibold text-[#7a5a10]">
                        Focus check: {warmupPlan.quickGrammarCheck.targetPattern}
                      </p>
                      <p>{warmupPlan.quickGrammarCheck.promptForStudent}</p>
                      <p className="text-ink-muted">
                        <span className="font-semibold text-ink">CCQ:</span>{' '}
                        {warmupPlan.quickGrammarCheck.ccqCheck}
                      </p>
                    </div>
                    <p>
                      <span className="font-semibold">Real-world task:</span>{' '}
                      {warmupPlan.roleplayTask}
                    </p>
                  </div>
                </div>
              ) : warmupWords.length > 0 ? (
                <div className="rounded-xl bg-white/80 border border-mist-line px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-1">
                    Warm-up exercise
                  </p>
                  <p className="text-xs text-ink leading-relaxed">
                    Start the next 3 minutes by asking {student.name} to use{' '}
                    <span className="font-semibold">{warmupWords.join(', ')}</span> in original sentences about their week.
                  </p>
                </div>
              ) : null}
            </div>
          </div>

          {/* The journey so far */}
          <div className="rounded-2xl bg-white border border-hairline p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-[21px] text-ink">The journey so far</h2>
              <span className={`px-3 py-1 rounded-full text-[11px] font-semibold ${trendBadgeStyle}`}>
                {student.trend}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-desk/70 border border-hairline px-4 py-3">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Lessons
                </p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">
                  {totalLessonCount}
                </p>
              </div>
              <div className="rounded-xl bg-desk/70 border border-hairline px-4 py-3">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Words taught
                </p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">{totalWords}</p>
              </div>
              <div className="rounded-xl bg-desk/70 border border-hairline px-4 py-3">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Level
                </p>
                <p className="font-serif text-2xl text-ink mt-1">{student.level || '—'}</p>
              </div>
            </div>

            {/* 3-Lesson Level Reassessment + Top 3 Weaknesses & Strengths */}
            <div className="pt-3 border-t border-hairline space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-ink-muted">
                  {student.levelStatusNote
                    ? student.levelStatusNote
                    : 'Level updates automatically every 3 lessons based on progress.'}
                </p>
                <span className="text-[11px] text-ink-subtle tabular-nums whitespace-nowrap">
                  Next level check in {lessonsUntilReview}{' '}
                  {lessonsUntilReview === 1 ? 'lesson' : 'lessons'}
                </span>
              </div>

              {(student.levelWeaknesses.length > 0 || student.levelStrengths.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2">
                      Top 3 holding back from next level
                    </h3>
                    {student.levelWeaknesses.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-ink leading-relaxed">
                        {student.levelWeaknesses.slice(0, 3).map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-ink-subtle">Updates after the next lesson.</p>
                    )}
                  </div>
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2">
                      Top 3 qualifying for {student.level || 'current level'}
                    </h3>
                    {student.levelStrengths.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-[#23633c] leading-relaxed">
                        {student.levelStrengths.slice(0, 3).map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-ink-subtle">Updates after the next lesson.</p>
                    )}
                  </div>
                </div>
              )}

              {levelTimeline.length > 0 && (
                <div className="pt-2 border-t border-hairline">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                      Observed CEFR &amp; STT timeline
                    </h3>
                    <span className="text-[10.5px] text-ink-subtle">
                      Every 3rd lesson triggers auto-review
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    {levelTimeline.map((pt) => (
                      <div
                        key={pt.id}
                        title={`Lesson ${pt.lessonNumber}: ${pt.title}`}
                        className={`rounded-lg border px-2.5 py-1.5 text-[11px] flex items-center gap-1.5 ${
                          pt.isMilestone
                            ? 'border-[#ecd99b] bg-cream/65 text-ink'
                            : 'border-hairline bg-desk/50 text-ink-muted'
                        }`}
                      >
                        <span className="font-semibold text-ink">L{pt.lessonNumber}</span>
                        <span>{pt.observedLevel}</span>
                        <span className="text-ink-subtle">· {pt.stt}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {recurringWords.length > 0 && (
                <div className="pt-2 border-t border-hairline space-y-2">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                    Words that keep coming back (click to preview)
                  </h3>
                  <div className="flex flex-wrap gap-1.5 tabular-nums">
                    {recurringWords.map((w) => {
                      const active = activeRecurringWord === w.term;
                      return (
                        <button
                          key={w.term}
                          type="button"
                          onClick={() =>
                            setActiveRecurringWord((prev) => (prev === w.term ? null : w.term))
                          }
                          className={`px-2.5 py-1 rounded-md border text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-ink bg-ink text-white'
                              : 'border-hairline bg-desk/50 text-ink hover:bg-desk'
                          }`}
                        >
                          <span className="font-semibold">{w.term}</span>{' '}
                          <span className={active ? 'text-white/75' : 'text-ink-subtle'}>
                            ×{w.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {selectedRecurringEntry && (
                    <div className="rounded-lg bg-desk/60 border border-hairline px-3.5 py-2.5 text-xs">
                      <p className="font-semibold text-ink">{selectedRecurringEntry.term}</p>
                      <p className="text-ink-muted mt-0.5">{selectedRecurringEntry.definition}</p>
                      {selectedRecurringEntry.example && (
                        <p className="font-serif italic text-ink-subtle mt-1">
                          {selectedRecurringEntry.example}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
              <div className="space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Still working on ({openItems.length})
                </h3>
                <form onSubmit={handleAddFocus} className="flex gap-1.5">
                  <input
                    type="text"
                    value={newFocusDraft}
                    onChange={(e) => setNewFocusDraft(e.target.value)}
                    placeholder="Add custom focus point…"
                    maxLength={120}
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-hairline bg-desk/40 focus:bg-white focus:outline-none focus:ring-2 focus:ring-mist-line"
                  />
                  <button
                    type="submit"
                    disabled={addingFocus || !newFocusDraft.trim()}
                    className="px-2.5 py-1.5 rounded-lg border border-hairline bg-white hover:bg-desk text-xs font-semibold text-ink disabled:opacity-50 cursor-pointer"
                  >
                    Add
                  </button>
                </form>
                {openItems.length === 0 ? (
                  <p className="text-xs text-ink-subtle">No open focus items right now.</p>
                ) : (
                  <ul className="space-y-2">
                    {openItems.map((item) => (
                      <li
                        key={item.text}
                        className="flex items-center justify-between gap-2 rounded-lg bg-cream/65 border border-[#ecd99b]/70 px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleFocus(item.text)}
                          title="Mark as stopped coming up"
                          className="text-left text-xs text-ink hover:underline cursor-pointer flex-1 min-w-0"
                        >
                          {item.text}
                        </button>
                        <span className="text-[10.5px] font-semibold text-[#7a5a10] shrink-0 tabular-nums">
                          {item.lessonsCount <= 1 ? 'new' : `${item.lessonsCount} lessons`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2.5">
                  Stopped coming up ({resolvedItems.length})
                </h3>
                {resolvedItems.length === 0 ? (
                  <p className="text-xs text-ink-subtle">
                    Click an item on the left when it improves, or let new lessons detect it automatically.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {resolvedItems.map((item) => (
                      <li
                        key={item.text}
                        className="flex items-center gap-2 rounded-lg bg-[#f1f8f3] border border-[#cde6d5] px-3 py-2"
                      >
                        <Check className="w-3.5 h-3.5 text-[#23633c] shrink-0" aria-hidden="true" />
                        <button
                          type="button"
                          onClick={() => handleToggleFocus(item.text)}
                          title="Move back to Still working on"
                          className="text-left text-xs text-[#23633c] hover:underline cursor-pointer flex-1 min-w-0"
                        >
                          {item.text}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {/* Lesson history */}
          <div className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[21px] text-ink">Lesson history</h2>
                <p className="text-xs text-ink-subtle mt-0.5 tabular-nums">
                  {lessons.length} saved lesson{lessons.length === 1 ? '' : 's'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onWriteLessonByHand && (
                  <button
                    type="button"
                    onClick={onWriteLessonByHand}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-white hover:bg-desk text-xs font-semibold text-ink cursor-pointer whitespace-nowrap"
                  >
                    <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Write by hand</span>
                  </button>
                )}

                {monthOptions.length > 0 && activeMonthOption && (
                  <>
                    <select
                      aria-label="Select month for report"
                      value={activeMonthKey}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-hairline bg-white text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-mist-line"
                    >
                      {monthOptions.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.label} ({m.items.length})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onDownloadMonthlyReport(
                          activeMonthOption.key,
                          activeMonthOption.label,
                          activeMonthOption.items,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-desk/70 hover:bg-desk text-xs font-semibold text-ink cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Monthly PDF</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {isLoadingLessons ? (
              <p className="text-xs text-ink-subtle py-6 text-center">Loading lessons…</p>
            ) : lessons.length === 0 ? (
              <div className="rounded-xl bg-desk/60 border border-dashed border-hairline p-8 text-center">
                <p className="font-serif text-lg text-ink">No lessons yet</p>
                <p className="text-xs text-ink-subtle mt-1 mb-4">
                  Upload a Preply audio file or transcript to generate {student.name}’s first recap.
                </p>
                <button
                  type="button"
                  onClick={onNewLesson}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Lesson</span>
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
                {lessons.map((lesson) => {
                  const statusMeta = STATUS_META[lesson.status] ?? STATUS_META.draft;
                  return (
                    <li
                      key={lesson.id}
                      className="flex items-center justify-between gap-3 px-4 py-3.5 bg-white hover:bg-desk/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        {renamingId === lesson.id ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={renameText}
                              onChange={(e) => setRenameText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleCommitRename(lesson.id);
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              autoFocus
                              className="px-2.5 py-1 text-sm border border-mist-line rounded-md w-full max-w-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitRename(lesson.id)}
                              className="text-xs font-semibold text-ink cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectLesson(lesson)}
                            className="text-left w-full group cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-ink group-hover:text-[#2d587a] truncate">
                                {lesson.title}
                              </span>
                              {lesson.sourceType === 'audio' && (
                                <FileAudio
                                  className="w-3.5 h-3.5 text-ink-subtle shrink-0"
                                  aria-label="Analyzed from audio"
                                />
                              )}
                            </div>
                            <p className="text-xs text-ink-subtle mt-0.5 tabular-nums">
                              Lesson {lesson.lessonNumber} · {lesson.lessonLength} ·{' '}
                              {lesson.newWordsCount} new words · {lesson.date}
                            </p>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(lesson.id);
                            setRenameText(lesson.title);
                          }}
                          title="Rename lesson"
                          className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-desk cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectLesson(lesson)}
                          aria-label={`Open ${lesson.title}`}
                          className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-desk cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
