import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileAudio,
  Pencil,
  Plus,
  Save,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { RecapLogo } from './RecapLogo';
import { generateLessonPdf } from '../utils/generateLessonPdf';
import type { EditableLessonUpdates } from '../lib/workspaceDb';
import type {
  EnglishVariant,
  GrammarItem,
  LessonNoteRecord,
  LessonStatus,
  PronunciationItem,
  VocabularyItem,
} from '../types';

interface LessonDocumentViewProps {
  lesson: LessonNoteRecord;
  studentName: string;
  tutorName: string;
  englishVariant?: EnglishVariant;
  onBack?: () => void;
  onUpdateStatus: (status: LessonStatus) => Promise<void>;
  onRenameLesson: (newTitle: string) => Promise<void>;
  onUpdateLessonContent?: (updates: EditableLessonUpdates) => Promise<void>;
  onDeleteLesson: () => void;
}

const STATUS_META: Record<LessonStatus, { label: string; className: string }> = {
  draft: { label: 'Needs review', className: 'bg-[#fef6dc] text-[#7a5a10]' },
  confirmed: { label: 'Confirmed', className: 'bg-[#e9f1f7] text-[#2d587a]' },
  sent: { label: 'Completed', className: 'bg-[#e8f4ec] text-[#23633c]' },
};

function PageFooter({
  tutorName,
  pageNumber,
  totalPages,
}: {
  tutorName: string;
  pageNumber: number;
  totalPages: number;
}) {
  return (
    <footer className="mt-8 pt-3.5 border-t border-hairline flex items-center justify-between text-[11.5px] text-ink-subtle tabular-nums">
      <span>Prepared by {tutorName} with Recap by Bibi</span>
      <span>
        Page {pageNumber} of {totalPages}
      </span>
    </footer>
  );
}

export function LessonDocumentView({
  lesson,
  studentName,
  tutorName,
  englishVariant = 'British English',
  onBack,
  onUpdateStatus,
  onRenameLesson,
  onUpdateLessonContent,
  onDeleteLesson,
}: LessonDocumentViewProps) {
  const [activeTab, setActiveTab] = useState<'student' | 'tutor'>('student');
  const [speakingWord, setSpeakingWord] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copiedRecap, setCopiedRecap] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(lesson.title);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Inline edit state
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdits, setSavingEdits] = useState(false);
  const [draftTitle, setDraftTitle] = useState(lesson.title);
  const [draftLength, setDraftLength] = useState(lesson.lessonLength);
  const [draftSpeaking, setDraftSpeaking] = useState(String(lesson.speakingTimePercent));
  const [draftCanDo, setDraftCanDo] = useState(lesson.ceflCanDo || '');
  const [draftVocab, setDraftVocab] = useState<VocabularyItem[]>(lesson.vocabulary);
  const [draftGrammar, setDraftGrammar] = useState<GrammarItem[]>(lesson.grammar);
  const [draftPron, setDraftPron] = useState<PronunciationItem[]>(lesson.pronunciation);
  const [draftWell, setDraftWell] = useState<string[]>(lesson.whatWentWell);
  const [draftImprove, setDraftImprove] = useState<string[]>(lesson.areasToImprove);
  const [draftHomework, setDraftHomework] = useState(lesson.homework);
  const [draftTutorNote, setDraftTutorNote] = useState(lesson.tutorNote);

  useEffect(() => {
    setIsEditing(false);
    setRenameDraft(lesson.title);
  }, [lesson.id, lesson.title]);

  const startEditing = () => {
    setDraftTitle(lesson.title);
    setDraftLength(lesson.lessonLength);
    setDraftSpeaking(String(lesson.speakingTimePercent));
    setDraftCanDo(lesson.ceflCanDo || '');
    setDraftVocab(lesson.vocabulary.map((v) => ({ ...v })));
    setDraftGrammar(lesson.grammar.map((g) => ({ ...g })));
    setDraftPron(lesson.pronunciation.map((p) => ({ ...p })));
    setDraftWell([...lesson.whatWentWell]);
    setDraftImprove([...lesson.areasToImprove]);
    setDraftHomework(lesson.homework);
    setDraftTutorNote(lesson.tutorNote);
    setActiveTab('student');
    setIsEditing(true);
  };

  const handleSaveEdits = async () => {
    if (!onUpdateLessonContent) return;
    setSavingEdits(true);
    try {
      await onUpdateLessonContent({
        title: draftTitle,
        lessonLength: draftLength,
        speakingTimePercent: Number(draftSpeaking) || lesson.speakingTimePercent,
        ceflCanDo: draftCanDo,
        vocabulary: draftVocab,
        grammar: draftGrammar,
        pronunciation: draftPron,
        whatWentWell: draftWell,
        areasToImprove: draftImprove,
        homework: draftHomework,
        tutorNote: draftTutorNote,
      });
      setIsEditing(false);
    } finally {
      setSavingEdits(false);
    }
  };

  const statusMeta = STATUS_META[lesson.status] ?? STATUS_META.draft;
  const studentStt = Math.max(0, Math.min(100, Math.round(lesson.speakingTimePercent || 50)));
  const tutorTtt = 100 - studentStt;

  const handleDownloadPdf = () => {
    setIsDownloading(true);
    try {
      generateLessonPdf(lesson, studentName, tutorName);
    } finally {
      window.setTimeout(() => setIsDownloading(false), 500);
    }
  };

  const handleStatusChange = async (next: LessonStatus) => {
    setUpdatingStatus(true);
    try {
      await onUpdateStatus(next);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveRename = async () => {
    if (renameDraft.trim() && renameDraft.trim() !== lesson.title) {
      await onRenameLesson(renameDraft.trim());
    }
    setIsRenaming(false);
  };

  const handleCopyChatRecap = async () => {
    const firstName = studentName.split(' ')[0] || studentName;
    const vocabLines = lesson.vocabulary
      .slice(0, 5)
      .map((v) => `• ${v.term} — ${v.definition}`)
      .join('\n');
    const grammarLines = lesson.grammar
      .slice(0, 2)
      .map((g) => `• "${g.said}" -> "${g.correct}"`)
      .join('\n');
    const pronLines = lesson.pronunciation
      .slice(0, 2)
      .map((p) => `• ${p.word}${p.heard ? ` (heard as "${p.heard}")` : ''}: ${p.guide}`)
      .join('\n');

    const sections = [
      `Hi ${firstName}! Here is a quick recap from today's lesson: "${lesson.title}" (${lesson.date}).`,
      vocabLines ? `Key words to review:\n${vocabLines}` : '',
      grammarLines ? `Quick grammar self-checks:\n${grammarLines}` : '',
      pronLines ? `Pronunciation:\n${pronLines}` : '',
      lesson.homework ? `Homework:\n${lesson.homework}` : '',
      lesson.tutorNote ? `${lesson.tutorNote}\n— ${tutorName}` : `— ${tutorName}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard?.writeText(sections.join('\n\n'));
      setCopiedRecap(true);
      window.setTimeout(() => setCopiedRecap(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleListen = (word: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = englishVariant === 'American English' ? 'en-US' : 'en-GB';
    utterance.rate = 0.85;
    utterance.onstart = () => setSpeakingWord(word);
    utterance.onend = () => setSpeakingWord(null);
    utterance.onerror = () => setSpeakingWord(null);
    window.speechSynthesis.speak(utterance);
  };

  return (
    <div className="max-w-[860px] mx-auto">
      {/* Workflow Header */}
      <div className="mb-5 space-y-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-subtle hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-hairline rounded-xl px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${statusMeta.className}`}
            >
              {statusMeta.label}
            </span>
            {isRenaming ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveRename();
                    if (e.key === 'Escape') setIsRenaming(false);
                  }}
                  autoFocus
                  className="px-2.5 py-1 text-xs border border-mist-line rounded-md w-56"
                />
                <button
                  type="button"
                  onClick={handleSaveRename}
                  className="text-xs font-semibold text-ink cursor-pointer"
                >
                  Save
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setRenameDraft(lesson.title);
                  setIsRenaming(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:text-[#2d587a] truncate cursor-pointer"
                title="Rename lesson"
              >
                <span className="truncate">{lesson.title}</span>
                <Pencil className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />
              </button>
            )}
            {lesson.sourceType === 'audio' && (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-ink-subtle shrink-0">
                <FileAudio className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Audio</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onUpdateLessonContent && !isEditing && (
              <button
                type="button"
                onClick={startEditing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline bg-white text-ink text-xs font-semibold hover:bg-desk cursor-pointer whitespace-nowrap"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
                <span>Edit feedback</span>
              </button>
            )}
            {isEditing && (
              <>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  disabled={savingEdits}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdits}
                  disabled={savingEdits}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingEdits ? 'Saving…' : 'Save changes'}</span>
                </button>
              </>
            )}

            {!isEditing && lesson.status === 'draft' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('confirmed')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e9f1f7] text-[#2d587a] text-xs font-semibold hover:bg-[#dce8f2] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirm feedback</span>
              </button>
            )}
            {!isEditing && lesson.status === 'confirmed' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('sent')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e8f4ec] text-[#23633c] text-xs font-semibold hover:bg-[#d8ebde] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mark as completed</span>
              </button>
            )}
            {!isEditing && lesson.status === 'sent' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('draft')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline text-ink-muted text-xs font-semibold hover:bg-desk cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <span>Move to review</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Lesson View Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div
          className="inline-flex items-center p-1 bg-white border border-hairline rounded-lg"
          role="tablist"
          aria-label="Lesson view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'student'}
            onClick={() => setActiveTab('student')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'student'
                ? 'bg-ink text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Student Notes (PDF)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'tutor'}
            onClick={() => {
              setIsEditing(false);
              setActiveTab('tutor');
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tutor'
                ? 'bg-ink text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Private Tutor Coaching
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyChatRecap}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-hairline bg-white text-ink text-xs font-semibold hover:bg-desk transition-colors cursor-pointer whitespace-nowrap"
          >
            {copiedRecap ? (
              <Check className="w-3.5 h-3.5 text-[#23633c]" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-ink-subtle" aria-hidden="true" />
            )}
            <span>{copiedRecap ? 'Copied recap!' : 'Copy chat recap'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] disabled:opacity-70 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isDownloading ? 'Saving PDF…' : 'Download PDF'}</span>
          </button>
          <button
            type="button"
            onClick={onDeleteLesson}
            aria-label="Delete lesson"
            title="Delete lesson"
            className="inline-flex items-center justify-center p-2 rounded-lg border border-hairline bg-white text-ink-subtle hover:text-[#a63a30] hover:border-[#e6c4c0] transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {activeTab === 'tutor' ? (
        <div className="bg-white border border-hairline rounded-2xl p-6 sm:p-8 shadow-sm max-w-[816px] space-y-6">
          <div className="border-b border-hairline pb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.12em] text-ink-subtle uppercase">
                Private — Not included in student PDF
              </p>
              <h2 className="mt-1 font-serif text-2xl text-ink">
                Coaching feedback for {tutorName}
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                {lesson.title} · {studentName} · {lesson.date}
              </p>
            </div>
            {lesson.observedLevel && (
              <div className="rounded-xl bg-desk border border-hairline px-3.5 py-2 text-right">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                  Observed level
                </p>
                <p className="font-serif text-lg text-ink leading-tight">
                  {lesson.observedLevel}
                </p>
              </div>
            )}
          </div>

          {/* STT vs TTT Split Bar (TEFL Ch. 3 & 13) */}
          <div className="rounded-xl bg-desk/50 border border-hairline px-5 py-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold uppercase tracking-[0.08em] text-[10.5px] text-ink-subtle">
                Speaking Time Balance (STT vs TTT)
              </span>
              <span className="tabular-nums font-semibold text-ink">
                {studentName} {studentStt}% · {tutorName} {tutorTtt}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#dce6ee] overflow-hidden flex">
              <div
                className="h-full bg-ink transition-all"
                style={{ width: `${studentStt}%` }}
                aria-label={`Student talking time ${studentStt}%`}
              />
            </div>
            <p className="text-[11.5px] text-ink-subtle">
              TEFL target: maximise Student Talking Time (≥ 60% STT) while keeping Teacher Talking Time concise and purposeful.
            </p>
          </div>

          {lesson.ceflCanDo && (
            <div className="rounded-xl bg-[#f7faf8] border border-[#cde6d5] px-5 py-3.5">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#23633c] mb-1">
                CEFR Can-Do aim observed
              </p>
              <p className="text-[13.5px] leading-relaxed text-ink">{lesson.ceflCanDo}</p>
            </div>
          )}

          {lesson.lessonEndedAt && (
            <div className="rounded-xl bg-[#f7f9fb] border border-mist-line px-5 py-3.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2d587a] mb-1">
                Lesson ended at
              </p>
              <p className="text-[13.5px] leading-relaxed text-ink">{lesson.lessonEndedAt}</p>
            </div>
          )}

          {/* TEFL Peer-Observation Rubric */}
          {lesson.teflObservations &&
            (lesson.teflObservations.correctionTiming ||
              lesson.teflObservations.ccqUsage ||
              lesson.teflObservations.scaffoldingAndTasks ||
              lesson.teflObservations.pacingAndClarity) && (
              <section className="rounded-2xl border border-hairline p-5 space-y-3.5">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-ink-subtle">
                    150-Hour TEFL Observation Lens
                  </p>
                  <h3 className="font-serif text-xl text-ink mt-0.5">
                    Teaching &amp; facilitation check
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                  {lesson.teflObservations.correctionTiming && (
                    <div className="rounded-xl bg-desk/50 p-3.5 space-y-1">
                      <p className="font-semibold text-ink">Correction timing &amp; self-repair</p>
                      <p className="text-ink-muted leading-relaxed">
                        {lesson.teflObservations.correctionTiming}
                      </p>
                    </div>
                  )}
                  {lesson.teflObservations.ccqUsage && (
                    <div className="rounded-xl bg-desk/50 p-3.5 space-y-1">
                      <p className="font-semibold text-ink">Concept checking (CCQs)</p>
                      <p className="text-ink-muted leading-relaxed">
                        {lesson.teflObservations.ccqUsage}
                      </p>
                    </div>
                  )}
                  {lesson.teflObservations.scaffoldingAndTasks && (
                    <div className="rounded-xl bg-desk/50 p-3.5 space-y-1">
                      <p className="font-semibold text-ink">Staging &amp; real-world utility</p>
                      <p className="text-ink-muted leading-relaxed">
                        {lesson.teflObservations.scaffoldingAndTasks}
                      </p>
                    </div>
                  )}
                  {lesson.teflObservations.pacingAndClarity && (
                    <div className="rounded-xl bg-desk/50 p-3.5 space-y-1">
                      <p className="font-semibold text-ink">Wait time, pacing &amp; rapport</p>
                      <p className="text-ink-muted leading-relaxed">
                        {lesson.teflObservations.pacingAndClarity}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}

          {lesson.learnerStrategies && lesson.learnerStrategies.length > 0 && (
            <section className="rounded-xl border border-hairline px-5 py-4 space-y-2">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-ink-subtle">
                Learner strategies spotted (TEFL Ch. 8)
              </p>
              <ul className="space-y-1.5 text-xs text-ink">
                {lesson.learnerStrategies.map((strategy, idx) => (
                  <li key={`${idx}-${strategy.slice(0, 12)}`}>• {strategy}</li>
                ))}
              </ul>
            </section>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
            <section className="bg-mist rounded-2xl px-6 py-5 flex flex-col">
              <h3 className="font-serif text-xl text-ink">Tutoring tips &amp; strengths</h3>
              <ul className="mt-3.5 space-y-3 text-[13.5px] leading-[1.55] text-ink">
                {lesson.tutorTips.map((tip, i) => (
                  <li key={`${i}-${tip.slice(0, 12)}`} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-ink shrink-0" aria-hidden="true" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-cream rounded-2xl px-6 py-5 flex flex-col">
              <h3 className="font-serif text-xl text-ink">How you can improve</h3>
              <ul className="mt-3.5 space-y-3 text-[13.5px] leading-[1.55] text-ink">
                {lesson.tutorImprovements.map((item, i) => (
                  <li key={`${i}-${item.slice(0, 12)}`} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-ink shrink-0" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="border border-hairline rounded-2xl px-6 py-5">
            <h3 className="font-serif text-xl text-ink">Suggestions for the next lesson</h3>
            <ol className="mt-3.5 space-y-3 text-[13.5px] leading-[1.55] text-ink list-decimal list-inside">
              {lesson.nextLessonSuggestions.map((sug, i) => (
                <li key={`${i}-${sug.slice(0, 12)}`}>{sug}</li>
              ))}
            </ol>
          </section>
        </div>
      ) : isEditing ? (
        /* Inline Edit Mode for Brenda before confirming/sending */
        <div className="bg-white border border-hairline rounded-2xl p-6 sm:p-8 shadow-sm max-w-[816px] space-y-6">
          <div className="flex items-center justify-between gap-3 border-b border-hairline pb-4">
            <div>
              <p className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#2d587a]">
                Editing Student Feedback
              </p>
              <h2 className="font-serif text-2xl text-ink mt-0.5">
                Refine notes before sharing PDF
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <label className="block text-xs font-semibold text-ink mb-1">Lesson title</label>
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">Lesson length</label>
              <input
                type="text"
                value={draftLength}
                onChange={(e) => setDraftLength(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Student speaking (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={draftSpeaking}
                onChange={(e) => setDraftSpeaking(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-hairline tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              CEFR Can-Do lesson milestone
            </label>
            <input
              type="text"
              value={draftCanDo}
              onChange={(e) => setDraftCanDo(e.target.value)}
              placeholder="e.g. Can explain work workflows clearly using sequenced steps."
              className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
            />
          </div>

          {/* Vocabulary editor */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg text-ink">New vocabulary</h3>
              <button
                type="button"
                onClick={() =>
                  setDraftVocab((prev) => [...prev, { term: '', definition: '', example: '' }])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d587a] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add word</span>
              </button>
            </div>
            <div className="space-y-3">
              {draftVocab.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-hairline p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-start"
                >
                  <input
                    type="text"
                    placeholder="Word / phrase"
                    value={item.term}
                    onChange={(e) =>
                      setDraftVocab((prev) =>
                        prev.map((v, i) => (i === idx ? { ...v, term: e.target.value } : v)),
                      )
                    }
                    className="sm:col-span-3 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-hairline"
                  />
                  <input
                    type="text"
                    placeholder="Definition"
                    value={item.definition}
                    onChange={(e) =>
                      setDraftVocab((prev) =>
                        prev.map((v, i) =>
                          i === idx ? { ...v, definition: e.target.value } : v,
                        ),
                      )
                    }
                    className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-md border border-hairline"
                  />
                  <input
                    type="text"
                    placeholder="Example quote from lesson"
                    value={item.example}
                    onChange={(e) =>
                      setDraftVocab((prev) =>
                        prev.map((v, i) => (i === idx ? { ...v, example: e.target.value } : v)),
                      )
                    }
                    className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-md border border-hairline"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftVocab((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove vocabulary item"
                    className="sm:col-span-1 p-1.5 text-ink-subtle hover:text-[#8f2d24] cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Grammar editor */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg text-ink">Grammar corrections</h3>
              <button
                type="button"
                onClick={() =>
                  setDraftGrammar((prev) => [
                    ...prev,
                    { said: '', correct: '', explanation: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d587a] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add correction</span>
              </button>
            </div>
            <div className="space-y-3">
              {draftGrammar.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-cream/40 border border-[#ecd99b] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                      <input
                        type="text"
                        placeholder="You said…"
                        value={item.said}
                        onChange={(e) =>
                          setDraftGrammar((prev) =>
                            prev.map((g, i) => (i === idx ? { ...g, said: e.target.value } : g)),
                          )
                        }
                        className="px-2.5 py-1.5 text-xs rounded-md border border-hairline bg-white"
                      />
                      <input
                        type="text"
                        placeholder="Correct…"
                        value={item.correct}
                        onChange={(e) =>
                          setDraftGrammar((prev) =>
                            prev.map((g, i) =>
                              i === idx ? { ...g, correct: e.target.value } : g,
                            ),
                          )
                        }
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-hairline bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftGrammar((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label="Remove grammar item"
                      className="p-1.5 text-ink-subtle hover:text-[#8f2d24] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Self-check rule / explanation"
                    value={item.explanation}
                    onChange={(e) =>
                      setDraftGrammar((prev) =>
                        prev.map((g, i) =>
                          i === idx ? { ...g, explanation: e.target.value } : g,
                        ),
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs rounded-md border border-hairline bg-white"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Pronunciation editor */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg text-ink">Pronunciation</h3>
              <button
                type="button"
                onClick={() =>
                  setDraftPron((prev) => [
                    ...prev,
                    { word: '', ipa: '', guide: '', googleQuery: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d587a] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add word</span>
              </button>
            </div>
            <div className="space-y-2.5">
              {draftPron.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-mist/40 border border-mist-line p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    placeholder="Word"
                    value={item.word}
                    onChange={(e) =>
                      setDraftPron((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, word: e.target.value } : p)),
                      )
                    }
                    className="sm:col-span-3 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-hairline bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Heard as (e.g. TEN-der)"
                    value={item.heard || ''}
                    onChange={(e) =>
                      setDraftPron((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, heard: e.target.value } : p)),
                      )
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-md border border-hairline bg-white"
                  />
                  <input
                    type="text"
                    placeholder="IPA (e.g. /ˈten.ənt/)"
                    value={item.ipa}
                    onChange={(e) =>
                      setDraftPron((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, ipa: e.target.value } : p)),
                      )
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs rounded-md border border-hairline bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Phonetic stress cue"
                    value={item.guide}
                    onChange={(e) =>
                      setDraftPron((prev) =>
                        prev.map((p, i) => (i === idx ? { ...p, guide: e.target.value } : p)),
                      )
                    }
                    className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-md border border-hairline bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftPron((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove pronunciation item"
                    className="sm:col-span-1 p-1.5 text-ink-subtle hover:text-[#8f2d24] cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* What went well + Areas to improve */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg text-ink">What went well</h3>
                <button
                  type="button"
                  onClick={() => setDraftWell((prev) => [...prev, ''])}
                  className="text-xs font-semibold text-[#2d587a] hover:underline cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {draftWell.map((text, idx) => (
                <div key={idx} className="flex gap-2">
                  <textarea
                    rows={2}
                    value={text}
                    onChange={(e) =>
                      setDraftWell((prev) =>
                        prev.map((s, i) => (i === idx ? e.target.value : s)),
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-hairline"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftWell((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove strength"
                    className="p-1.5 text-ink-subtle hover:text-[#8f2d24] cursor-pointer self-start"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg text-ink">Areas to improve</h3>
                <button
                  type="button"
                  onClick={() => setDraftImprove((prev) => [...prev, ''])}
                  className="text-xs font-semibold text-[#2d587a] hover:underline cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {draftImprove.map((text, idx) => (
                <div key={idx} className="flex gap-2">
                  <textarea
                    rows={2}
                    value={text}
                    onChange={(e) =>
                      setDraftImprove((prev) =>
                        prev.map((s, i) => (i === idx ? e.target.value : s)),
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 text-xs rounded-md border border-hairline"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftImprove((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Remove area to improve"
                    className="p-1.5 text-ink-subtle hover:text-[#8f2d24] cursor-pointer self-start"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block font-serif text-lg text-ink">Homework</label>
            <textarea
              rows={3}
              value={draftHomework}
              onChange={(e) => setDraftHomework(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
            />
          </div>

          <div className="space-y-2">
            <label className="block font-serif text-lg text-ink">A note from {tutorName}</label>
            <textarea
              rows={3}
              value={draftTutorNote}
              onChange={(e) => setDraftTutorNote(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-7">
          {/* PAGE 1 */}
          <article className="document-sheet">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="flex flex-col items-center">
                  <RecapLogo className="w-12 h-12" />
                  <span className="mt-1 text-[10.5px] font-bold tracking-[0.12em] text-ink uppercase whitespace-nowrap">
                    Recap by Bibi
                  </span>
                </div>
                <div className="text-right pt-2">
                  <p className="text-[11px] font-semibold tracking-[0.12em] text-ink-subtle uppercase">
                    Lesson Notes
                  </p>
                  <p className="mt-0.5 text-[14px] font-medium text-ink tabular-nums">
                    {lesson.date}
                  </p>
                </div>
              </div>

              <div className="mt-7">
                <h1 className="font-serif text-[32px] sm:text-[36px] leading-[1.16] font-normal tracking-[-0.015em] text-ink [text-wrap:balance]">
                  {lesson.title}
                </h1>
                <p className="mt-2.5 text-[15px] text-ink-muted">
                  <span>{studentName}</span>
                  <span className="mx-2 text-ink-subtle" aria-hidden="true">
                    ·
                  </span>
                  <span>with {tutorName}</span>
                </p>
                {lesson.ceflCanDo && (
                  <p className="mt-2 text-[12.5px] text-[#2d587a] leading-snug">
                    <span className="font-semibold">Can-Do Goal:</span> {lesson.ceflCanDo}
                  </p>
                )}
              </div>

              <div className="mt-6 h-[3.5px] w-full bg-mist-line rounded-full" aria-hidden="true" />

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-mist rounded-xl px-5 py-4">
                  <p className="text-[10.5px] font-semibold tracking-[0.09em] text-ink-subtle uppercase">
                    Your Speaking Time
                  </p>
                  <p className="mt-1 font-serif text-[28px] leading-none font-medium text-ink tabular-nums">
                    {lesson.speakingTimePercent}%
                  </p>
                  <div className="mt-3 h-[5px] w-full bg-white rounded-full overflow-hidden">
                    <div
                      className="h-full bg-ink rounded-full"
                      style={{ width: `${lesson.speakingTimePercent}%` }}
                    />
                  </div>
                </div>

                <div className="bg-mist rounded-xl px-5 py-4">
                  <p className="text-[10.5px] font-semibold tracking-[0.09em] text-ink-subtle uppercase">
                    New Words
                  </p>
                  <p className="mt-1 font-serif text-[28px] leading-none font-medium text-ink tabular-nums">
                    {lesson.newWordsCount}
                  </p>
                </div>

                <div className="bg-mist rounded-xl px-5 py-4">
                  <p className="text-[10.5px] font-semibold tracking-[0.09em] text-ink-subtle uppercase">
                    Lesson Length
                  </p>
                  <p className="mt-1 font-serif text-[28px] leading-none font-medium text-ink tabular-nums">
                    {lesson.lessonLength}
                  </p>
                </div>
              </div>

              <section className="mt-9">
                <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                  New vocabulary
                </h2>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {lesson.vocabulary.map((item, idx) => (
                    <div
                      key={`${idx}-${item.term}`}
                      className="border border-hairline rounded-xl px-5 py-4 flex flex-col justify-start"
                    >
                      <h3 className="text-[14.5px] font-semibold text-ink">{item.term}</h3>
                      <p className="mt-1 text-[13px] leading-[1.45] text-ink-muted">
                        {item.definition}
                      </p>
                      <p className="mt-2 font-serif italic text-[12.5px] leading-[1.45] text-ink-subtle">
                        {item.example}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <PageFooter tutorName={tutorName} pageNumber={1} totalPages={3} />
          </article>

          {/* PAGE 2 */}
          <article className="document-sheet">
            <div>
              <section>
                <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                  Grammar
                </h2>
                {lesson.grammar.length === 0 ? (
                  <div className="mt-4 bg-cream rounded-2xl px-6 py-5 text-xs text-ink-muted">
                    No grammar errors recorded in this lesson.
                  </div>
                ) : (
                  <div className="mt-4 bg-cream rounded-2xl px-6 py-5 sm:px-7 sm:py-6 flex flex-col gap-4">
                    {lesson.grammar.map((item, idx) => (
                      <div key={`${idx}-${item.correct.slice(0, 12)}`} className="leading-[1.48]">
                        <p className="text-[13px] text-ink-subtle">You said: {item.said}</p>
                        <p className="text-[13.5px] font-semibold text-ink mt-0.5">
                          Correct: {item.correct}
                        </p>
                        <p className="text-[13px] text-ink-muted mt-0.5">{item.explanation}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="mt-9">
                <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                  Pronunciation
                </h2>
                <div className="mt-4 flex flex-col gap-3">
                  {lesson.pronunciation.map((item, idx) => (
                    <div
                      key={`${idx}-${item.word}`}
                      className="bg-mist rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-baseline gap-2.5">
                          <h3 className="text-[15px] font-semibold text-ink">{item.word}</h3>
                          <span className="text-[13px] text-ink-subtle">{item.ipa}</span>
                          {item.heard && (
                            <span className="text-[12px] text-[#7a5a10] bg-cream/90 px-2 py-0.5 rounded">
                              Heard: “{item.heard}”
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[13px] leading-[1.48] text-ink-muted">
                          {item.guide}
                        </p>
                        <a
                          href={`https://www.google.com/search?q=${encodeURIComponent(item.googleQuery || `how to pronounce ${item.word}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-block text-[12.5px] font-semibold text-[#2d587a] underline underline-offset-2 hover:text-ink transition-colors"
                        >
                          Hear it on Google
                        </a>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleListen(item.word)}
                        className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-mist-line text-xs font-semibold text-ink hover:bg-[#f4f8fb] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#2d587a]" aria-hidden="true" />
                        <span>{speakingWord === item.word ? 'Playing…' : 'Listen'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <PageFooter tutorName={tutorName} pageNumber={2} totalPages={3} />
          </article>

          {/* PAGE 3 */}
          <article className="document-sheet">
            <div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-stretch">
                <section className="flex flex-col">
                  <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                    What went well
                  </h2>
                  <div className="mt-4 flex-1 bg-mist rounded-2xl px-6 py-5">
                    <ul className="space-y-4 text-[13.5px] leading-[1.58] text-ink">
                      {lesson.whatWentWell.map((point, idx) => (
                        <li key={`${idx}-${point.slice(0, 12)}`} className="flex gap-3">
                          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-ink shrink-0" aria-hidden="true" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                <section className="flex flex-col">
                  <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                    Areas to improve
                  </h2>
                  <div className="mt-4 flex-1 bg-cream rounded-2xl px-6 py-5">
                    <ul className="space-y-4 text-[13.5px] leading-[1.58] text-ink">
                      {lesson.areasToImprove.map((point, idx) => (
                        <li key={`${idx}-${point.slice(0, 12)}`} className="flex gap-3">
                          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-ink shrink-0" aria-hidden="true" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              </div>

              <section className="mt-10">
                <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                  Homework
                </h2>
                <div className="mt-4 bg-cream rounded-2xl px-6 py-5">
                  <p className="text-[13.5px] leading-[1.62] text-ink">{lesson.homework}</p>
                </div>
              </section>

              <section className="mt-10">
                <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                  A note from {tutorName}
                </h2>
                <div className="mt-4 border-t border-hairline pt-5">
                  <p className="font-serif italic text-[17.5px] leading-[1.6] text-ink">
                    {lesson.tutorNote}
                  </p>
                  <p className="mt-3 text-[13.5px] text-ink-subtle">— {tutorName}</p>
                </div>
              </section>
            </div>
            <PageFooter tutorName={tutorName} pageNumber={3} totalPages={3} />
          </article>
        </div>
      )}
    </div>
  );
}
