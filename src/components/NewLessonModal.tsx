import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileAudio, FileText, Loader2, PenLine, Trash2, Upload, X } from 'lucide-react';
import type { AnalyzedLessonResponse, LessonNoteRecord, StudentRecord } from '../types';

interface NewLessonModalProps {
  student: StudentRecord;
  previousLessons: LessonNoteRecord[];
  tutorName: string;
  initialMode?: 'audio' | 'text' | 'manual';
  onClose: () => void;
  onSaved: (analyzed: AnalyzedLessonResponse) => Promise<void>;
}

const MAX_SINGLE_FILE_BYTES = 28 * 1024 * 1024; // stay safely under ~32 MB server request limit

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function parseJsonSafely(res: Response, fallbackError: string): Promise<Record<string, unknown>> {
  const rawText = await res.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    if (res.status === 413) {
      throw new Error(
        'This file is too large for a single upload (server limit ~30 MB per file). Please unzip your recordings or compress it to a smaller MP3/M4A.',
      );
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        'The server timed out or is temporarily busy while processing your audio. Please try again with fewer or smaller clips.',
      );
    }
    const contentType = res.headers.get('content-type') || 'unknown';
    const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].trim() : '';
    if (res.ok && pageTitle.toLowerCase().includes('recap by bibi')) {
      throw new Error(
        `This preview URL (${window.location.host}) returned the app homepage instead of the backend API. Please make sure you are using the active Development preview in AI Studio (not an older or static shared link).`,
      );
    }
    const detail = pageTitle ? ` — "${pageTitle.slice(0, 60)}"` : '';
    throw new Error(
      res.ok
        ? `Server returned non-JSON response (HTTP ${res.status}, ${contentType}${detail}).`
        : `${fallbackError} (HTTP ${res.status}${detail}).`,
    );
  }
}

export function NewLessonModal({
  student,
  previousLessons,
  tutorName,
  initialMode = 'audio',
  onClose,
  onSaved,
}: NewLessonModalProps) {
  const [inputMode, setInputMode] = useState<'audio' | 'text' | 'manual'>(initialMode);
  const [lessonDate, setLessonDate] = useState(() =>
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  );
  const [lessonLength, setLessonLength] = useState('50 min');
  const [pronunciationHints, setPronunciationHints] = useState('');
  const [transcript, setTranscript] = useState('');
  const [audioFiles, setAudioFiles] = useState<File[]>([]);
  const [textFileName, setTextFileName] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  // Manual entry ("Write by hand") state
  const [manualTitle, setManualTitle] = useState('');
  const [manualSpeaking, setManualSpeaking] = useState('60');
  const [manualVocabRaw, setManualVocabRaw] = useState('');
  const [manualGrammarRaw, setManualGrammarRaw] = useState('');
  const [manualWellRaw, setManualWellRaw] = useState('');
  const [manualImproveRaw, setManualImproveRaw] = useState('');
  const [manualHomework, setManualHomework] = useState('');
  const [manualTutorNote, setManualTutorNote] = useState('');

  const handleAudioSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    const hasZip = selected.some((f) => f.name.toLowerCase().endsWith('.zip'));
    if (hasZip) {
      setError(
        'ZIP files cannot be uploaded directly. Please unzip the folder on your computer first, then select all the audio files inside at once (each file under ~28 MB).',
      );
      e.target.value = '';
      return;
    }

    const tooLarge = selected.find((f) => f.size > MAX_SINGLE_FILE_BYTES);
    if (tooLarge) {
      setError(
        `"${tooLarge.name}" is ${formatFileSize(tooLarge.size)}, which is over the ~28 MB single-file upload limit. Please compress or split it into smaller MP3/M4A clips.`,
      );
      e.target.value = '';
      return;
    }

    setError(null);
    setAudioFiles((prev) => {
      const existingNames = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const uniqueNew = selected.filter((f) => !existingNames.has(`${f.name}-${f.size}`));
      return [...prev, ...uniqueNew].slice(0, 12);
    });
    e.target.value = '';
  };

  const handleRemoveAudioFile = (idx: number) => {
    setAudioFiles((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleTextFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setTextFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setTranscript(text.slice(0, 60000));
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (inputMode === 'manual') {
      if (!manualTitle.trim()) {
        setError('Please add a short lesson title.');
        return;
      }
      setIsAnalyzing(true);
      setStatusLabel('Saving manual lesson notes…');
      try {
        const parsedDateObj = new Date(lessonDate);
        const isoDate = Number.isNaN(parsedDateObj.getTime())
          ? new Date().toISOString().slice(0, 10)
          : parsedDateObj.toISOString().slice(0, 10);

        const vocabulary = manualVocabRaw
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 12)
          .map((line) => {
            const parts = line.split('|').map((s) => s.trim());
            return {
              term: parts[0] || line,
              definition: parts[1] || 'Key word or phrase practiced in class.',
              example: parts[2] || '',
            };
          });

        const grammar = manualGrammarRaw
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 12)
          .map((line) => {
            const [pair, rule] = line.split('|').map((s) => s.trim());
            const arrowParts = (pair || line).split(/->|→/).map((s) => s.trim());
            return {
              said: arrowParts[0] || line,
              correct: arrowParts[1] || arrowParts[0] || line,
              explanation: rule || 'Check this pattern in context.',
            };
          })
          .filter((g) => g.said && g.correct && g.said.toLowerCase() !== g.correct.toLowerCase());

        const whatWentWell = manualWellRaw
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6);
        const areasToImprove = manualImproveRaw
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 6);

        const manualPayload: AnalyzedLessonResponse = {
          title: manualTitle.trim().slice(0, 140),
          date: lessonDate.trim() || 'Today',
          isoDate,
          sourceType: 'text',
          observedLevel: student.level || 'B1',
          ceflCanDo: '',
          learnerStrategies: [],
          trend: student.trend || 'Progressing',
          lessonEndedAt: '',
          speakingTimePercent: Math.max(10, Math.min(95, Number(manualSpeaking) || 60)),
          lessonLength: lessonLength.trim() || '50 min',
          newWordsCount: vocabulary.length,
          vocabulary,
          grammar,
          pronunciation: [],
          whatWentWell:
            whatWentWell.length > 0
              ? whatWentWell
              : [`${student.name} stayed engaged throughout today’s conversation practice.`],
          areasToImprove,
          homework: manualHomework.trim(),
          tutorNote:
            manualTutorNote.trim() ||
            `Great effort in today’s session, ${student.name}. Keep practicing these words before next time!`,
          tutorTips: ['Manual recap created directly by tutor.'],
          tutorImprovements: [],
          nextLessonSuggestions: [],
          teflObservations: {
            correctionTiming: '',
            ccqUsage: '',
            scaffoldingAndTasks: '',
            pacingAndClarity: '',
          },
          recurringMistakesUpdate: [],
          stoppedComingUp: [],
          levelWeaknesses: student.levelWeaknesses.slice(0, 3),
          levelStrengths: student.levelStrengths.slice(0, 3),
          recommendedLevel: student.level || 'B1',
          levelChangeReason: '',
          interestsUpdate: [],
          memorableNotesUpdate: [],
        };

        await onSaved(manualPayload);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not save manual lesson.');
      } finally {
        setIsAnalyzing(false);
        setStatusLabel('');
      }
      return;
    }

    if (inputMode === 'audio' && audioFiles.length === 0) {
      setError('Please select one or more audio recordings from your lesson.');
      return;
    }
    if (inputMode === 'text' && transcript.trim().length < 40) {
      setError('Please paste or upload a lesson transcript (at least 40 characters).');
      return;
    }

    setIsAnalyzing(true);
    try {
      const openFocusItems = student.focusItems.filter((f) => f.status === 'open');
      const resolvedFocusItems = student.focusItems
        .filter((f) => f.status === 'resolved')
        .map((f) => f.text);
      const recentVocab = Array.from(
        new Set(
          previousLessons
            .slice(0, 3)
            .flatMap((l) => l.vocabulary.map((v) => v.term))
            .filter(Boolean),
        ),
      ).slice(0, 18);
      const previousNextLessonSuggestions = previousLessons[0]?.nextLessonSuggestions ?? [];
      const previousTutorNotes = previousLessons
        .slice(0, 2)
        .flatMap((l) => l.tutorImprovements)
        .slice(0, 5);

      const uploadedParts: { name: string; uri: string; mimeType: string }[] = [];

      if (inputMode === 'audio') {
        for (let i = 0; i < audioFiles.length; i += 1) {
          const file = audioFiles[i];
          setStatusLabel(
            audioFiles.length === 1
              ? `Uploading ${file.name}…`
              : `Uploading recording ${i + 1} of ${audioFiles.length}…`,
          );

          const partForm = new FormData();
          partForm.append('audioFile', file);

          const uploadRes = await fetch('/api/upload-audio-part', {
            method: 'POST',
            body: partForm,
          });
          const uploadData = await parseJsonSafely(
            uploadRes,
            `Failed to upload "${file.name}".`,
          );
          if (!uploadRes.ok) {
            throw new Error(
              typeof uploadData.error === 'string'
                ? uploadData.error
                : `Failed to upload "${file.name}".`,
            );
          }

          uploadedParts.push({
            name: String(uploadData.name ?? ''),
            uri: String(uploadData.uri ?? ''),
            mimeType: String(uploadData.mimeType ?? 'audio/mpeg'),
          });
        }
      }

      setStatusLabel(
        inputMode === 'audio'
          ? audioFiles.length > 1
            ? `Listening to all ${audioFiles.length} recordings & generating notes…`
            : 'Listening & generating notes…'
          : 'Analyzing transcript…',
      );

      const formData = new FormData();
      formData.append('studentName', student.name);
      formData.append('tutorName', tutorName);
      formData.append('lessonDate', lessonDate);
      formData.append('lessonLength', lessonLength);
      formData.append('pronunciationHints', pronunciationHints);
      formData.append('studentGoals', student.goals);
      formData.append('studentLevel', student.level);
      formData.append('nativeLanguage', student.nativeLanguage);
      formData.append('englishVariant', student.englishVariant);
      formData.append('openFocusItems', JSON.stringify(openFocusItems));
      formData.append('resolvedFocusItems', JSON.stringify(resolvedFocusItems));
      formData.append('previousMistakes', JSON.stringify(student.recurringMistakes));
      formData.append('recentVocab', JSON.stringify(recentVocab));
      formData.append(
        'previousNextLessonSuggestions',
        JSON.stringify(previousNextLessonSuggestions),
      );
      formData.append('previousTutorNotes', JSON.stringify(previousTutorNotes));
      formData.append('lessonNumber', String(student.lessonCount + 1));
      formData.append(
        'recentLevels',
        JSON.stringify(
          previousLessons
            .slice(0, 3)
            .map((l) => l.observedLevel)
            .filter(Boolean),
        ),
      );
      formData.append('recentTrends', JSON.stringify([student.trend].filter(Boolean)));
      formData.append('existingInterests', JSON.stringify(student.interests));
      formData.append('existingNotes', student.notes);

      if (inputMode === 'audio') {
        formData.append('audioParts', JSON.stringify(uploadedParts));
      } else {
        formData.append('transcript', transcript);
      }

      const res = await fetch('/api/analyze-lesson', {
        method: 'POST',
        body: formData,
      });

      const data = await parseJsonSafely(res, 'Could not analyze this lesson.');
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Could not analyze this lesson.',
        );
      }

      await onSaved(data as unknown as AnalyzedLessonResponse);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setIsAnalyzing(false);
      setStatusLabel('');
    }
  };

  const totalAudioSize = audioFiles.reduce((sum, f) => sum + f.size, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
      <div
        className="w-full max-w-2xl bg-white rounded-2xl border border-hairline shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-lesson-heading"
      >
        <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-4">
          <div>
            <h2 id="new-lesson-heading" className="font-serif text-xl text-ink">
              Analyze new lesson for {student.name}
            </h2>
            <p className="text-xs text-ink-subtle mt-0.5">
              Upload one or multiple audio clips (up to 28 MB each) or a text transcript.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-desk transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {/* Segmented toggle: Audio vs Text vs Write by hand */}
          <div className="grid grid-cols-3 p-1 rounded-xl bg-desk border border-hairline gap-1">
            <button
              type="button"
              onClick={() => {
                setInputMode('audio');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'audio'
                  ? 'bg-white text-ink shadow-xs border border-hairline'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <FileAudio className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Audio</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('text');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'text'
                  ? 'bg-white text-ink shadow-xs border border-hairline'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Transcript</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInputMode('manual');
                setError(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                inputMode === 'manual'
                  ? 'bg-white text-ink shadow-xs border border-hairline'
                  : 'text-ink-subtle hover:text-ink'
              }`}
            >
              <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Write by hand</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="lesson-date" className="block text-xs font-semibold text-ink mb-1.5">
                Lesson date
              </label>
              <input
                id="lesson-date"
                type="text"
                value={lessonDate}
                onChange={(e) => setLessonDate(e.target.value)}
                maxLength={40}
                required
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>

            <div>
              <label htmlFor="lesson-length" className="block text-xs font-semibold text-ink mb-1.5">
                Lesson length
              </label>
              <input
                id="lesson-length"
                type="text"
                value={lessonLength}
                onChange={(e) => setLessonLength(e.target.value)}
                maxLength={30}
                placeholder="50 min"
                required
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
          </div>

          {inputMode !== 'manual' && (
            <div>
              <label htmlFor="pron-hints" className="block text-xs font-semibold text-ink mb-1.5">
                Pronunciation words you noticed (optional)
              </label>
              <input
                id="pron-hints"
                type="text"
                value={pronunciationHints}
                onChange={(e) => setPronunciationHints(e.target.value)}
                maxLength={300}
                placeholder="e.g. clothes, lamb, crowded"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
          )}

          {inputMode === 'manual' ? (
            <div className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="manual-title" className="block text-xs font-semibold text-ink mb-1">
                    Lesson title
                  </label>
                  <input
                    id="manual-title"
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="e.g. Moving house and furniture"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                  />
                </div>
                <div>
                  <label htmlFor="manual-speaking" className="block text-xs font-semibold text-ink mb-1">
                    Student speaking (%)
                  </label>
                  <input
                    id="manual-speaking"
                    type="number"
                    min={10}
                    max={95}
                    value={manualSpeaking}
                    onChange={(e) => setManualSpeaking(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-hairline tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="manual-vocab" className="block text-xs font-semibold text-ink mb-1">
                  New vocabulary (one per line: word | definition | quote)
                </label>
                <textarea
                  id="manual-vocab"
                  rows={3}
                  value={manualVocabRaw}
                  onChange={(e) => setManualVocabRaw(e.target.value)}
                  placeholder="tenant | someone who pays rent to live in a flat | will be my tenant"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                />
              </div>

              <div>
                <label htmlFor="manual-grammar" className="block text-xs font-semibold text-ink mb-1">
                  Grammar corrections (one per line: what they said -&gt; correct | rule)
                </label>
                <textarea
                  id="manual-grammar"
                  rows={3}
                  value={manualGrammarRaw}
                  onChange={(e) => setManualGrammarRaw(e.target.value)}
                  placeholder="I don't listen him -> I don't listen to him | Listen needs 'to' before a person."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="manual-well" className="block text-xs font-semibold text-ink mb-1">
                    What went well (one per line)
                  </label>
                  <textarea
                    id="manual-well"
                    rows={2}
                    value={manualWellRaw}
                    onChange={(e) => setManualWellRaw(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                  />
                </div>
                <div>
                  <label htmlFor="manual-improve" className="block text-xs font-semibold text-ink mb-1">
                    Areas to improve (one per line)
                  </label>
                  <textarea
                    id="manual-improve"
                    rows={2}
                    value={manualImproveRaw}
                    onChange={(e) => setManualImproveRaw(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="manual-hw" className="block text-xs font-semibold text-ink mb-1">
                  Homework
                </label>
                <textarea
                  id="manual-hw"
                  rows={2}
                  value={manualHomework}
                  onChange={(e) => setManualHomework(e.target.value)}
                  placeholder="Write 5 sentences using today's vocabulary…"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                />
              </div>

              <div>
                <label htmlFor="manual-note" className="block text-xs font-semibold text-ink mb-1">
                  Note from {tutorName}
                </label>
                <textarea
                  id="manual-note"
                  rows={2}
                  value={manualTutorNote}
                  onChange={(e) => setManualTutorNote(e.target.value)}
                  placeholder="Warm closing encouragement…"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-hairline"
                />
              </div>
            </div>
          ) : inputMode === 'audio' ? (
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-ink">
                Preply / lesson audio files
              </span>
              <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-mist-line bg-mist/40 hover:bg-mist/70 transition-colors px-5 py-7 cursor-pointer text-center">
                <FileAudio className="w-7 h-7 text-[#2d587a] mb-2" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">
                  {audioFiles.length === 0
                    ? 'Click to select audio files'
                    : 'Add more audio files'}
                </span>
                <span className="text-xs text-ink-subtle mt-1">
                  If you have a .zip, unzip it first and select all recordings inside (max ~28 MB each)
                </span>
                <input
                  type="file"
                  multiple
                  accept="audio/*,.mp3,.m4a,.wav,.webm,.ogg,.flac,.aac"
                  onChange={handleAudioSelect}
                  className="hidden"
                />
              </label>

              {audioFiles.length > 0 && (
                <div className="rounded-xl border border-hairline bg-desk/50 divide-y divide-hairline">
                  {audioFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${file.size}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">
                          {idx + 1}. {file.name}
                        </p>
                        <p className="text-[11px] text-ink-subtle tabular-nums">
                          {formatFileSize(file.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveAudioFile(idx)}
                        disabled={isAnalyzing}
                        aria-label={`Remove ${file.name}`}
                        className="p-1 text-ink-subtle hover:text-[#8f2d24] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                  <div className="px-3.5 py-2 text-[11px] text-ink-subtle tabular-nums flex justify-between">
                    <span>
                      {audioFiles.length} recording{audioFiles.length === 1 ? '' : 's'} selected
                    </span>
                    <span>Total: {formatFileSize(totalAudioSize)} (uploaded one by one)</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="lesson-transcript" className="block text-xs font-semibold text-ink">
                  Lesson transcript
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2d587a] hover:text-ink cursor-pointer">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{textFileName ? textFileName : 'Upload .txt / .vtt / .srt'}</span>
                  <input
                    type="file"
                    accept=".txt,.vtt,.srt"
                    onChange={handleTextFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <textarea
                id="lesson-transcript"
                rows={7}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                placeholder="Paste the conversation transcript here (from Zoom, Google Meet, Preply, or a transcription tool)…"
                className="w-full px-3.5 py-2.5 text-sm leading-relaxed rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line resize-y"
              />
              <p className="mt-1 text-[11.5px] text-ink-subtle tabular-nums">
                {transcript.length.toLocaleString()} / 60,000 characters
              </p>
            </div>
          )}

          {student.focusItems.filter((f) => f.status === 'open').length > 0 && (
            <div className="rounded-lg bg-cream/65 border border-[#ecd99b] px-4 py-2.5 text-[11.5px] text-ink-muted">
              <span className="font-semibold text-ink">Memory active:</span> Checking{' '}
              {student.focusItems.filter((f) => f.status === 'open').length} open focus area
              {student.focusItems.filter((f) => f.status === 'open').length === 1 ? '' : 's'}
              {previousLessons.length > 0 ? ' and vocabulary from previous lessons' : ''}.
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-4 py-3 text-xs text-[#8f2d24]">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isAnalyzing}
              className="px-4 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink hover:bg-desk transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] disabled:opacity-70 transition-colors cursor-pointer"
            >
              {isAnalyzing && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>
                {isAnalyzing
                  ? statusLabel || 'Analyzing…'
                  : inputMode === 'manual'
                    ? 'Save lesson notes'
                    : 'Generate notes & coaching'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
