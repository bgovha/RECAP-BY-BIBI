import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Download,
  Eye,
  LogOut,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { RecapLogo } from './RecapLogo';
import { StudentForumView } from './StudentForumView';
import { generateLessonPdf, generateMonthlyReportPdf } from '../utils/generateLessonPdf';
import type { ForumActor, LessonNoteRecord, StudentRecord } from '../types';

interface StudentPortalViewProps {
  student: StudentRecord;
  lessons: LessonNoteRecord[];
  isLoadingLessons: boolean;
  userEmail: string;
  forumBadgeId?: string;
  isEmailStudent?: boolean;
  onSaveSuggestion: (suggestion: string) => Promise<void>;
  onSignOut: () => void;
}

function getMonthKey(lesson: LessonNoteRecord): string {
  if (lesson.isoDate && /^\d{4}-\d{2}/.test(lesson.isoDate)) {
    return lesson.isoDate.slice(0, 7);
  }
  const d = new Date(lesson.date);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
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

export function StudentPortalView({
  student,
  lessons,
  isLoadingLessons,
  userEmail,
  forumBadgeId,
  isEmailStudent = false,
  onSaveSuggestion,
  onSignOut,
}: StudentPortalViewProps) {
  const [activeTab, setActiveTab] = useState<'progress' | 'practice' | 'forum'>('progress');
  const [selectedLesson, setSelectedLesson] = useState<LessonNoteRecord | null>(null);
  const [suggestionDraft, setSuggestionDraft] = useState(student.studentSuggestion || '');
  const [savingSuggestion, setSavingSuggestion] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [speakingWord, setSpeakingWord] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [deckMode, setDeckMode] = useState<'vocab' | 'grammar'>('vocab');
  const [vocabIndex, setVocabIndex] = useState(0);
  const [vocabRevealed, setVocabRevealed] = useState(false);
  const [practicedTerms, setPracticedTerms] = useState<Record<string, boolean>>({});
  const [grammarIndex, setGrammarIndex] = useState(0);
  const [grammarRevealed, setGrammarRevealed] = useState(false);
  const [masteredGrammar, setMasteredGrammar] = useState<Record<string, boolean>>({});

  const forumActor: ForumActor = useMemo(
    () => ({
      role: 'student',
      studentId: student.id,
      name: student.name,
      badgeId: forumBadgeId,
    }),
    [student.id, student.name, forumBadgeId],
  );

  const openItems = useMemo(
    () => student.focusItems.filter((i) => i.status === 'open'),
    [student.focusItems],
  );
  const resolvedItems = useMemo(
    () => student.focusItems.filter((i) => i.status === 'resolved'),
    [student.focusItems],
  );

  const totalWords = useMemo(() => {
    const fromLessons = lessons.reduce((sum, l) => sum + l.newWordsCount, 0);
    return Math.max(student.vocabBankCount, fromLessons);
  }, [lessons, student.vocabBankCount]);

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

  const activeMonthKey = selectedMonth || monthOptions[0]?.key || '';
  const activeMonthOption = monthOptions.find((m) => m.key === activeMonthKey) ?? monthOptions[0];

  const practiceVocabDeck = useMemo(() => {
    const seen = new Set<string>();
    const cards: {
      key: string;
      term: string;
      definition: string;
      example: string;
      lessonTitle: string;
      lessonDate: string;
    }[] = [];
    for (const lesson of lessons) {
      for (const item of lesson.vocabulary) {
        const norm = item.term.trim().toLowerCase();
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        cards.push({
          key: `${lesson.id}-${norm}`,
          term: item.term,
          definition: item.definition,
          example: item.example,
          lessonTitle: lesson.title,
          lessonDate: lesson.date,
        });
      }
    }
    return cards;
  }, [lessons]);

  const practiceGrammarDeck = useMemo(() => {
    const cards: {
      key: string;
      said: string;
      correct: string;
      explanation: string;
      lessonTitle: string;
      lessonDate: string;
    }[] = [];
    for (const lesson of lessons) {
      lesson.grammar.forEach((item, idx) => {
        if (!item.said.trim() || !item.correct.trim()) return;
        cards.push({
          key: `${lesson.id}-g-${idx}`,
          said: item.said,
          correct: item.correct,
          explanation: item.explanation,
          lessonTitle: lesson.title,
          lessonDate: lesson.date,
        });
      });
    }
    return cards;
  }, [lessons]);

  const safeVocabIdx = practiceVocabDeck.length > 0 ? vocabIndex % practiceVocabDeck.length : 0;
  const activeVocabCard = practiceVocabDeck[safeVocabIdx];
  const practicedVocabCount = Object.values(practicedTerms).filter(Boolean).length;

  const safeGrammarIdx = practiceGrammarDeck.length > 0 ? grammarIndex % practiceGrammarDeck.length : 0;
  const activeGrammarCard = practiceGrammarDeck[safeGrammarIdx];
  const masteredGrammarCount = Object.values(masteredGrammar).filter(Boolean).length;

  const handleSaveSuggestion = async () => {
    setSavingSuggestion(true);
    setSavedNotice(false);
    try {
      await onSaveSuggestion(suggestionDraft);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSavingSuggestion(false);
    }
  };

  const handleListen = (word: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = student.englishVariant === 'British English' ? 'en-GB' : 'en-US';
    utterance.rate = 0.85;
    utterance.onstart = () => setSpeakingWord(word);
    utterance.onend = () => setSpeakingWord(null);
    utterance.onerror = () => setSpeakingWord(null);
    window.speechSynthesis.speak(utterance);
  };

  const trendBadgeStyle =
    student.trend === 'Needs focus'
      ? 'bg-[#fef6dc] text-[#7a5a10]'
      : student.trend === 'Holding steady'
        ? 'bg-[#e9f1f7] text-[#2d587a]'
        : 'bg-[#e8f4ec] text-[#23633c]';

  return (
    <div className="min-h-screen bg-desk text-ink flex flex-col">
      {/* Clean Student Top Bar */}
      <header className="h-16 bg-white border-b border-hairline px-5 sm:px-8 flex items-center justify-between gap-4 sm:gap-8 sticky top-0 z-10">
        <div className="flex items-center gap-2.5 shrink-0">
          <RecapLogo className="w-8 h-8 shrink-0" />
          <span className="font-serif text-[17px] font-bold tracking-tight text-ink whitespace-nowrap">
            Recap by Bibi
          </span>
        </div>

        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Student portal navigation">
          <button
            type="button"
            onClick={() => {
              setActiveTab('progress');
              setSelectedLesson(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'progress'
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-desk'
            }`}
          >
            My Progress
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('practice');
              setSelectedLesson(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'practice'
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-desk'
            }`}
          >
            Practice Deck
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('forum')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'forum'
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:text-ink hover:bg-desk'
            }`}
          >
            Student Forum
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline text-xs text-ink-subtle truncate max-w-[180px]">
            {userEmail}
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink hover:bg-desk cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      <main className="flex-1 p-5 sm:p-8 max-w-[960px] w-full mx-auto space-y-6">
        {activeTab === 'forum' ? (
          <StudentForumView
            actor={forumActor}
            isTutor={false}
            canDeleteOwnEmailPosts={isEmailStudent}
          />
        ) : activeTab === 'practice' ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-subtle">
                  Personal Self-Study · {student.englishVariant || 'British English'}
                </p>
                <h1 className="font-serif text-[28px] leading-tight text-ink mt-1">
                  Practice Deck
                </h1>
                <p className="text-xs text-ink-subtle mt-1">
                  Built automatically from Brenda’s confirmed notes so you can review your real words and grammar checks between classes.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-white border border-hairline rounded-xl">
                <button
                  type="button"
                  onClick={() => setDeckMode('vocab')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors tabular-nums ${
                    deckMode === 'vocab' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Vocabulary ({practiceVocabDeck.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDeckMode('grammar')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors tabular-nums ${
                    deckMode === 'grammar' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Grammar Spot &amp; Fix ({practiceGrammarDeck.length})</span>
                </button>
              </div>
            </div>

            {isLoadingLessons ? (
              <div className="rounded-2xl bg-white border border-hairline p-10 text-center text-xs text-ink-subtle">
                Loading your practice deck…
              </div>
            ) : deckMode === 'vocab' ? (
              practiceVocabDeck.length === 0 || !activeVocabCard ? (
                <div className="rounded-2xl bg-white border border-hairline p-10 text-center space-y-2">
                  <p className="font-serif text-lg text-ink">No vocabulary cards yet</p>
                  <p className="text-xs text-ink-subtle">
                    As soon as Brenda confirms your lesson notes, your words and real class sentences appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs text-ink-subtle tabular-nums">
                    <span>
                      Card {safeVocabIdx + 1} of {practiceVocabDeck.length} · From {activeVocabCard.lessonDate}
                    </span>
                    <span>
                      {practicedVocabCount} / {practiceVocabDeck.length} reviewed this session
                    </span>
                  </div>

                  <div className="rounded-2xl bg-white border border-hairline p-7 sm:p-9 space-y-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-ink-subtle">
                          {activeVocabCard.lessonTitle}
                        </p>
                        <h2 className="font-serif text-[32px] leading-tight text-ink mt-1.5">
                          {activeVocabCard.term}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleListen(activeVocabCard.term)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-mist border border-mist-line text-xs font-semibold text-ink cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#2d587a]" aria-hidden="true" />
                        <span>{speakingWord === activeVocabCard.term ? 'Playing…' : 'Listen'}</span>
                      </button>
                    </div>

                    {vocabRevealed ? (
                      <div className="space-y-3 rounded-xl bg-desk/50 border border-hairline p-5">
                        <div>
                          <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                            Meaning
                          </p>
                          <p className="text-sm text-ink mt-1 leading-relaxed">
                            {activeVocabCard.definition}
                          </p>
                        </div>
                        {activeVocabCard.example && (
                          <div className="pt-2 border-t border-hairline">
                            <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                              From your lesson
                            </p>
                            <p className="font-serif italic text-sm text-ink-muted mt-1 leading-relaxed">
                              {activeVocabCard.example}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setVocabRevealed(true)}
                        className="w-full py-8 rounded-xl border border-dashed border-hairline bg-cream/40 hover:bg-cream/70 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Eye className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                        <span className="text-xs font-semibold text-ink">
                          Say a sentence with this word, then tap to reveal meaning
                        </span>
                      </button>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setVocabIndex((i) =>
                              i === 0 ? practiceVocabDeck.length - 1 : i - 1,
                            );
                            setVocabRevealed(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-desk cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Previous</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVocabIndex((i) => (i + 1) % practiceVocabDeck.length);
                            setVocabRevealed(false);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-desk cursor-pointer"
                        >
                          <span>Next</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPracticedTerms((prev) => ({
                            ...prev,
                            [activeVocabCard.key]: !prev[activeVocabCard.key],
                          }));
                          setVocabRevealed(false);
                          setVocabIndex((i) => (i + 1) % practiceVocabDeck.length);
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                          practicedTerms[activeVocabCard.key]
                            ? 'bg-[#e8f4ec] text-[#23633c] border border-[#cde6d5]'
                            : 'bg-ink text-white hover:bg-[#3f342c]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {practicedTerms[activeVocabCard.key] ? 'Practiced · Next' : 'Got it · Next'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            ) : practiceGrammarDeck.length === 0 || !activeGrammarCard ? (
              <div className="rounded-2xl bg-white border border-hairline p-10 text-center space-y-2">
                <p className="font-serif text-lg text-ink">No grammar checks yet</p>
                <p className="text-xs text-ink-subtle">
                  Spot-and-fix cards appear automatically from grammar points Brenda highlights in your confirmed lessons.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-ink-subtle tabular-nums">
                  <span>
                    Check {safeGrammarIdx + 1} of {practiceGrammarDeck.length} · From {activeGrammarCard.lessonDate}
                  </span>
                  <span>
                    {masteredGrammarCount} / {practiceGrammarDeck.length} checked this session
                  </span>
                </div>

                <div className="rounded-2xl bg-white border border-hairline p-7 sm:p-9 space-y-5">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-ink-subtle">
                      Spot &amp; fix from · {activeGrammarCard.lessonTitle}
                    </p>
                    <div className="mt-3 rounded-xl bg-cream/80 border border-[#ecd99b] px-5 py-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#7a5a10]">
                        Can you improve this sentence out loud?
                      </p>
                      <p className="font-serif text-xl text-ink mt-1.5 leading-snug">
                        “{activeGrammarCard.said}”
                      </p>
                    </div>
                  </div>

                  {grammarRevealed ? (
                    <div className="rounded-xl bg-mist/60 border border-mist-line p-5 space-y-2">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#2d587a]">
                        Natural version
                      </p>
                      <p className="text-base font-semibold text-ink">
                        “{activeGrammarCard.correct}”
                      </p>
                      <p className="text-xs text-ink-muted leading-relaxed pt-1">
                        <span className="font-semibold text-ink">Quick rule:</span>{' '}
                        {activeGrammarCard.explanation}
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setGrammarRevealed(true)}
                      className="w-full py-6 rounded-xl border border-dashed border-hairline bg-desk/35 hover:bg-desk/60 transition-colors flex items-center justify-center gap-2 text-xs font-semibold text-ink cursor-pointer"
                    >
                      <Eye className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                      <span>Reveal correction &amp; self-check rule</span>
                    </button>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setGrammarIndex((i) =>
                            i === 0 ? practiceGrammarDeck.length - 1 : i - 1,
                          );
                          setGrammarRevealed(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-desk cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setGrammarIndex((i) => (i + 1) % practiceGrammarDeck.length);
                          setGrammarRevealed(false);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink hover:bg-desk cursor-pointer"
                      >
                        <span>Next</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      {grammarRevealed && (
                        <button
                          type="button"
                          onClick={() => setGrammarRevealed(false)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-ink-subtle hover:text-ink cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>Hide</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setMasteredGrammar((prev) => ({
                          ...prev,
                          [activeGrammarCard.key]: !prev[activeGrammarCard.key],
                        }));
                        setGrammarRevealed(false);
                        setGrammarIndex((i) => (i + 1) % practiceGrammarDeck.length);
                      }}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                        masteredGrammar[activeGrammarCard.key]
                          ? 'bg-[#e8f4ec] text-[#23633c] border border-[#cde6d5]'
                          : 'bg-ink text-white hover:bg-[#3f342c]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {masteredGrammar[activeGrammarCard.key] ? 'Checked · Next' : 'Got it · Next'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : selectedLesson ? (
          /* Read-only student lesson view with PDF download ONLY */
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedLesson(null)}
                className="text-xs font-semibold text-ink-subtle hover:text-ink cursor-pointer"
              >
                ← Back to my progress
              </button>
              <button
                type="button"
                onClick={() => generateLessonPdf(selectedLesson, student.name, 'Brenda')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download PDF</span>
              </button>
            </div>

            <article className="document-sheet">
              <div className="space-y-7">
                <div className="flex items-start justify-between gap-4 border-b border-hairline pb-5">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.12em] text-ink-subtle uppercase">
                      Lesson Notes · {selectedLesson.date}
                    </p>
                    <h1 className="mt-1 font-serif text-[30px] leading-tight text-ink">
                      {selectedLesson.title}
                    </h1>
                    <p className="mt-1 text-sm text-ink-muted">
                      {student.name} · {selectedLesson.lessonLength} · {selectedLesson.speakingTimePercent}% speaking time
                    </p>
                    {selectedLesson.ceflCanDo && (
                      <p className="mt-2 text-xs text-[#2d587a] leading-snug">
                        <span className="font-semibold">Can-Do Goal:</span> {selectedLesson.ceflCanDo}
                      </p>
                    )}
                  </div>
                </div>

                <section>
                  <h2 className="font-serif text-[22px] text-ink">New vocabulary</h2>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedLesson.vocabulary.map((item) => (
                      <div key={item.term} className="border border-hairline rounded-xl px-4 py-3.5">
                        <h3 className="text-sm font-semibold text-ink">{item.term}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.definition}</p>
                        <p className="mt-1.5 font-serif italic text-xs text-ink-subtle">{item.example}</p>
                      </div>
                    ))}
                  </div>
                </section>

                <section>
                  <h2 className="font-serif text-[22px] text-ink">Grammar</h2>
                  <div className="mt-3 bg-cream rounded-2xl px-6 py-5 space-y-4">
                    {selectedLesson.grammar.map((item, idx) => (
                      <div key={`${idx}-${item.correct.slice(0, 12)}`}>
                        <p className="text-xs text-ink-subtle">You said: {item.said}</p>
                        <p className="text-sm font-semibold text-ink mt-0.5">Correct: {item.correct}</p>
                        <p className="text-xs text-ink-muted mt-0.5">{item.explanation}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {selectedLesson.pronunciation.length > 0 && (
                  <section>
                    <h2 className="font-serif text-[22px] text-ink">Pronunciation</h2>
                    <div className="mt-3 space-y-2.5">
                      {selectedLesson.pronunciation.map((item) => (
                        <div
                          key={item.word}
                          className="bg-mist rounded-2xl px-5 py-4 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex flex-wrap items-baseline gap-2">
                              <h3 className="text-sm font-semibold text-ink">{item.word}</h3>
                              <span className="text-xs text-ink-subtle">{item.ipa}</span>
                              {item.heard && (
                                <span className="text-[11px] font-medium text-[#7a5a10] bg-cream px-2 py-0.5 rounded-md">
                                  Heard: “{item.heard}”
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-ink-muted mt-1">{item.guide}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleListen(item.word)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-mist-line text-xs font-semibold text-ink cursor-pointer shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[#2d587a]" aria-hidden="true" />
                            <span>{speakingWord === item.word ? 'Playing…' : 'Listen'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <section className="bg-mist rounded-2xl px-5 py-4">
                    <h2 className="font-serif text-lg text-ink">What went well</h2>
                    <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink">
                      {selectedLesson.whatWentWell.map((p, i) => (
                        <li key={i}>• {p}</li>
                      ))}
                    </ul>
                  </section>
                  <section className="bg-cream rounded-2xl px-5 py-4">
                    <h2 className="font-serif text-lg text-ink">Areas to improve</h2>
                    <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink">
                      {selectedLesson.areasToImprove.map((p, i) => (
                        <li key={i}>• {p}</li>
                      ))}
                    </ul>
                  </section>
                </div>

                {selectedLesson.homework && (
                  <section className="bg-cream rounded-2xl px-6 py-4">
                    <h2 className="font-serif text-lg text-ink">Homework</h2>
                    <p className="mt-2 text-xs leading-relaxed text-ink">{selectedLesson.homework}</p>
                  </section>
                )}

                {selectedLesson.tutorNote && (
                  <section className="border-t border-hairline pt-4">
                    <p className="font-serif italic text-base leading-relaxed text-ink">
                      {selectedLesson.tutorNote}
                    </p>
                  </section>
                )}
              </div>
            </article>
          </div>
        ) : (
          /* Student Profile & Progress Overview */
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-[#e9f1f7] border border-mist-line flex items-center justify-center text-xl font-serif text-ink shrink-0">
                  {student.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-serif text-[28px] leading-tight text-ink">
                      Welcome back, {student.name}
                    </h1>
                    {student.level && (
                      <span className="px-2.5 py-0.5 rounded-full bg-cream text-[#6e5415] text-[11px] font-semibold">
                        {student.level}
                      </span>
                    )}
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${trendBadgeStyle}`}>
                      {student.trend}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Progress KPIs */}
            <div className="grid grid-cols-3 gap-3.5">
              <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Lessons
                </p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">
                  {lessons.length || student.lessonCount}
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Words learned
                </p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">{totalWords}</p>
              </div>
              <div className="rounded-2xl bg-white border border-hairline px-5 py-4">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Speaking time
                </p>
                <p className="font-serif text-2xl text-ink mt-1 tabular-nums">
                  {student.lastSpeakingTime > 0 ? `${student.lastSpeakingTime}%` : '—'}
                </p>
              </div>
            </div>

            {/* Level Readiness Snapshot (Top 3 weaknesses & Top 3 strengths) */}
            {(student.levelWeaknesses.length > 0 ||
              student.levelStrengths.length > 0 ||
              student.levelStatusNote) && (
              <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-[20px] text-ink">
                      Your {student.level ? `${student.level} ` : ''}level snapshot
                    </h2>
                    <p className="text-xs text-ink-subtle mt-0.5">
                      {student.levelStatusNote
                        ? student.levelStatusNote
                        : 'Your level is reviewed automatically every 3 lessons.'}
                    </p>
                  </div>
                  <span className="text-[11px] text-ink-subtle tabular-nums whitespace-nowrap">
                    Next level check in{' '}
                    {Math.max(1, 3 - ((lessons.length || student.lessonCount) % 3))}{' '}
                    {3 - ((lessons.length || student.lessonCount) % 3) === 1 ? 'lesson' : 'lessons'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2.5">
                      Top 3 to reach the next level
                    </h3>
                    {student.levelWeaknesses.length > 0 ? (
                      <ul className="space-y-2 text-xs text-ink leading-relaxed">
                        {student.levelWeaknesses.slice(0, 3).map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-ink-subtle">Will appear after your next lesson.</p>
                    )}
                  </div>

                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2.5">
                      Top 3 qualifying you for {student.level || 'your level'}
                    </h3>
                    {student.levelStrengths.length > 0 ? (
                      <ul className="space-y-2 text-xs text-[#23633c] leading-relaxed">
                        {student.levelStrengths.slice(0, 3).map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-ink-subtle">Will appear after your next lesson.</p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Suggestions for next lesson (ONLY action students can submit) */}
            <section className="rounded-2xl bg-gradient-to-br from-[#e9f1f7] to-[#f4f8fb] border border-mist-line p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.09em] text-[#2d587a]">
                  <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                  <span>Suggest something for your next lesson</span>
                </div>
                {student.studentSuggestionUpdatedAt && (
                  <span className="text-[11px] text-ink-subtle">
                    Updated {student.studentSuggestionUpdatedAt}
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-muted">
                Let Brenda know any topic, vocabulary, grammar question, or speaking practice you’d like to focus on next time.
              </p>
              <textarea
                rows={3}
                value={suggestionDraft}
                onChange={(e) => setSuggestionDraft(e.target.value)}
                maxLength={1000}
                placeholder="e.g. I’d love to practice ordering food at a restaurant or review past tense irregular verbs…"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-mist-line bg-white focus:outline-none focus:ring-2 focus:ring-mist-line resize-y"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-[11px] text-ink-subtle">
                  {savedNotice ? 'Saved! Your tutor will see this before your next class.' : `${suggestionDraft.length}/1000`}
                </span>
                <button
                  type="button"
                  onClick={handleSaveSuggestion}
                  disabled={savingSuggestion}
                  className="px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] disabled:opacity-70 cursor-pointer"
                >
                  {savingSuggestion ? 'Saving…' : 'Send suggestion'}
                </button>
              </div>
            </section>

            {/* Focus Areas Journey */}
            <section className="rounded-2xl bg-white border border-hairline p-6">
              <h2 className="font-serif text-[20px] text-ink mb-4">Your learning journey</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2.5">
                    Currently practicing ({openItems.length})
                  </h3>
                  {openItems.length === 0 ? (
                    <p className="text-xs text-ink-subtle">Nothing listed right now — keep going!</p>
                  ) : (
                    <ul className="space-y-2">
                      {openItems.map((item) => (
                        <li
                          key={item.text}
                          className="rounded-lg bg-cream/65 border border-[#ecd99b]/70 px-3 py-2 text-xs text-ink"
                        >
                          {item.text}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-2.5">
                    Improved &amp; mastered ({resolvedItems.length})
                  </h3>
                  {resolvedItems.length === 0 ? (
                    <p className="text-xs text-ink-subtle">Your wins will appear here as you progress.</p>
                  ) : (
                    <ul className="space-y-2">
                      {resolvedItems.map((item) => (
                        <li
                          key={item.text}
                          className="flex items-center gap-2 rounded-lg bg-[#f1f8f3] border border-[#cde6d5] px-3 py-2 text-xs text-[#23633c]"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{item.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </section>

            {/* Downloadable Lesson Notes & Monthly PDFs */}
            <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-[20px] text-ink">My lesson notes &amp; PDFs</h2>
                  <p className="text-xs text-ink-subtle mt-0.5 tabular-nums">
                    {lessons.length} shared lesson{lessons.length === 1 ? '' : 's'}
                  </p>
                </div>

                {monthOptions.length > 0 && activeMonthOption && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Select month for report"
                      value={activeMonthKey}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-hairline bg-white text-xs font-medium text-ink"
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
                        generateMonthlyReportPdf(
                          student,
                          activeMonthOption.items,
                          activeMonthOption.label,
                          'Brenda',
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-desk/70 hover:bg-desk text-xs font-semibold text-ink cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Monthly PDF</span>
                    </button>
                  </div>
                )}
              </div>

              {isLoadingLessons ? (
                <p className="text-xs text-ink-subtle py-6 text-center">Loading your lessons…</p>
              ) : lessons.length === 0 ? (
                <p className="text-xs text-ink-subtle py-6 text-center">
                  Your tutor hasn’t shared any confirmed lesson notes yet. Check back after your next class!
                </p>
              ) : (
                <ul className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
                  {lessons.map((lesson) => (
                    <li
                      key={lesson.id}
                      className="flex items-center justify-between gap-3 px-4 py-3.5 bg-white hover:bg-desk/50 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedLesson(lesson)}
                        className="text-left flex-1 min-w-0 cursor-pointer group"
                      >
                        <p className="font-semibold text-sm text-ink group-hover:text-[#2d587a] truncate">
                          {lesson.title}
                        </p>
                        <p className="text-xs text-ink-subtle mt-0.5 tabular-nums">
                          Lesson {lesson.lessonNumber} · {lesson.lessonLength} · {lesson.newWordsCount} words · {lesson.date}
                        </p>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => generateLessonPdf(lesson, student.name, 'Brenda')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-white hover:bg-desk text-xs font-semibold text-ink cursor-pointer"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedLesson(lesson)}
                          aria-label={`Open ${lesson.title}`}
                          className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-desk cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
