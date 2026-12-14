import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  FileAudio,
  Pencil,
  Trash2,
  Volume2,
} from 'lucide-react';
import { RecapLogo } from './RecapLogo';
import { generateLessonPdf } from '../utils/generateLessonPdf';
import type { LessonNoteRecord, LessonStatus } from '../types';

interface LessonDocumentViewProps {
  lesson: LessonNoteRecord;
  studentName: string;
  tutorName: string;
  onBack?: () => void;
  onUpdateStatus: (status: LessonStatus) => Promise<void>;
  onRenameLesson: (newTitle: string) => Promise<void>;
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
  onBack,
  onUpdateStatus,
  onRenameLesson,
  onDeleteLesson,
}: LessonDocumentViewProps) {
  const [activeTab, setActiveTab] = useState<'student' | 'tutor'>('student');
  const [speakingWord, setSpeakingWord] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(lesson.title);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const statusMeta = STATUS_META[lesson.status] ?? STATUS_META.draft;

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

  const handleListen = (word: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'en-US';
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
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${statusMeta.className}`}>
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
            {lesson.status === 'draft' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('confirmed')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e9f1f7] text-[#2d587a] text-xs font-semibold hover:bg-[#dce8f2] cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Confirm feedback</span>
              </button>
            )}
            {lesson.status === 'confirmed' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('sent')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#e8f4ec] text-[#23633c] text-xs font-semibold hover:bg-[#d8ebde] cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mark as completed</span>
              </button>
            )}
            {lesson.status === 'sent' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleStatusChange('draft')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-hairline text-ink-muted text-xs font-semibold hover:bg-desk cursor-pointer disabled:opacity-60"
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
            onClick={() => setActiveTab('tutor')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tutor'
                ? 'bg-ink text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Private Tutor Coaching
          </button>
        </div>

        <div className="flex items-center gap-2.5">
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
                <p className="font-serif text-lg text-ink leading-tight">{lesson.observedLevel}</p>
              </div>
            )}
          </div>

          {lesson.lessonEndedAt && (
            <div className="rounded-xl bg-[#f7f9fb] border border-mist-line px-5 py-3.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2d587a] mb-1">
                Lesson ended at
              </p>
              <p className="text-[13.5px] leading-relaxed text-ink">{lesson.lessonEndedAt}</p>
            </div>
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
                  {lesson.vocabulary.map((item) => (
                    <div
                      key={item.term}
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
              </section>

              <section className="mt-9">
                <h2 className="font-serif text-[24px] leading-tight font-normal text-ink">
                  Pronunciation
                </h2>
                <div className="mt-4 flex flex-col gap-3">
                  {lesson.pronunciation.map((item) => (
                    <div
                      key={item.word}
                      className="bg-mist rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-baseline gap-2.5">
                          <h3 className="text-[15px] font-semibold text-ink">{item.word}</h3>
                          <span className="text-[13px] text-ink-subtle">{item.ipa}</span>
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
