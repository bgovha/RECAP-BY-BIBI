import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  Mic,
  MicOff,
  Radio,
  Square,
  X,
} from 'lucide-react';
import type { AnalyzedLessonResponse, LessonNoteRecord, StudentRecord } from '../types';

interface RecordLessonModalProps {
  students: StudentRecord[];
  initialStudentId: string | null;
  allLessons: LessonNoteRecord[];
  tutorName: string;
  onClose: () => void;
  onSaved: (student: StudentRecord, analyzed: AnalyzedLessonResponse) => Promise<void>;
}

const MAX_PART_BYTES = 26 * 1024 * 1024; // safely under ~32 MB Cloud Run request cap

function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

async function parseJsonSafely(
  res: Response,
  fallbackError: string,
): Promise<Record<string, unknown>> {
  const rawText = await res.text();
  if (!rawText) return {};
  try {
    return JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    if (res.status === 413) {
      throw new Error(
        'Recording chunk is too large for a single upload (server limit ~30 MB). You can download the audio file below to keep it safe.',
      );
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      throw new Error(
        'The server timed out or is temporarily busy. Download the audio copy below so you do not lose the lesson, then retry.',
      );
    }
    const titleMatch = rawText.match(/<title[^>]*>([^<]+)<\/title>/i);
    const pageTitle = titleMatch ? titleMatch[1].trim() : '';
    if (res.ok && pageTitle.toLowerCase().includes('recap by bibi')) {
      throw new Error(
        `This preview URL (${window.location.host}) returned the app homepage instead of the backend API. Download the audio copy below and retry from the Development preview tab.`,
      );
    }
    throw new Error(
      res.ok
        ? `Server returned non-JSON response (HTTP ${res.status}).`
        : `${fallbackError} (HTTP ${res.status}).`,
    );
  }
}

type RecorderPhase = 'setup' | 'recording' | 'processing' | 'error';

export function RecordLessonModal({
  students,
  initialStudentId,
  allLessons,
  tutorName,
  onClose,
  onSaved,
}: RecordLessonModalProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    initialStudentId || students[0]?.id || '',
  );
  const [lessonDate, setLessonDate] = useState(() =>
    new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  );
  const [pronunciationHints, setPronunciationHints] = useState('');
  const [includeMic, setIncludeMic] = useState(true);

  const [phase, setPhase] = useState<RecorderPhase>('setup');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [approxBytes, setApproxBytes] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fallbackDownloadUrl, setFallbackDownloadUrl] = useState<string | null>(null);
  const [fallbackFilename, setFallbackFilename] = useState<string>('lesson-recording.webm');
  const [savedChunksBlob, setSavedChunksBlob] = useState<Blob | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const elapsedRef = useRef<number>(0);
  const discardedRef = useRef<boolean>(false);
  const activeMimeRef = useRef<string>('audio/webm');

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null;

  const stopAllStreams = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    displayStreamRef.current?.getTracks().forEach((t) => t.stop());
    displayStreamRef.current = null;
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      discardedRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopAllStreams();
      if (fallbackDownloadUrl) {
        URL.revokeObjectURL(fallbackDownloadUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uploadAndAnalyzeBlob = async (blob: Blob, durationSecs: number) => {
    if (!selectedStudent) {
      setErrorMessage('Please select a student first.');
      setPhase('error');
      return;
    }

    const mimeType = blob.type || activeMimeRef.current || 'audio/webm';
    const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
    const safeName = selectedStudent.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || 'student';
    const fileName = `RecapByBibi_${safeName}_${new Date().toISOString().slice(0, 10)}.${ext}`;

    setSavedChunksBlob(blob);
    setFallbackFilename(fileName);
    setFallbackDownloadUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(blob);
    });

    if (blob.size < 2000) {
      setErrorMessage(
        'The recording was empty or too short. Make sure you checked "Also share tab audio" when choosing your Preply tab.',
      );
      setPhase('error');
      return;
    }

    setPhase('processing');
    setErrorMessage(null);

    try {
      // Split into <=26MB slices only if recording is extraordinarily long (>~1.5 hrs)
      const partFiles: File[] = [];
      if (blob.size <= MAX_PART_BYTES) {
        partFiles.push(new File([blob], fileName, { type: mimeType }));
      } else {
        let offset = 0;
        let idx = 1;
        while (offset < blob.size) {
          const slice = blob.slice(offset, offset + MAX_PART_BYTES, mimeType);
          partFiles.push(new File([slice], `part-${idx}-${fileName}`, { type: mimeType }));
          offset += MAX_PART_BYTES;
          idx += 1;
        }
      }

      const uploadedParts: { name: string; uri: string; mimeType: string }[] = [];
      for (let i = 0; i < partFiles.length; i += 1) {
        setStatusMessage(
          partFiles.length === 1
            ? 'Uploading recorded lesson…'
            : `Uploading part ${i + 1} of ${partFiles.length}…`,
        );
        const partForm = new FormData();
        partForm.append('audioFile', partFiles[i]);
        const upRes = await fetch('/api/upload-audio-part', {
          method: 'POST',
          body: partForm,
        });
        const upData = await parseJsonSafely(upRes, 'Could not upload recording.');
        if (!upRes.ok) {
          throw new Error(
            typeof upData.error === 'string' ? upData.error : 'Could not upload recording.',
          );
        }
        uploadedParts.push({
          name: String(upData.name ?? ''),
          uri: String(upData.uri ?? ''),
          mimeType: String(upData.mimeType ?? mimeType),
        });
      }

      setStatusMessage('Listening & generating student notes and coaching…');

      const studentPastLessons = allLessons.filter((l) => l.studentId === selectedStudent.id);
      const openFocusItems = selectedStudent.focusItems.filter((f) => f.status === 'open');
      const resolvedFocusItems = selectedStudent.focusItems
        .filter((f) => f.status === 'resolved')
        .map((f) => f.text);
      const recentVocab = Array.from(
        new Set(
          studentPastLessons
            .slice(0, 3)
            .flatMap((l) => l.vocabulary.map((v) => v.term))
            .filter(Boolean),
        ),
      ).slice(0, 18);

      const lengthMinutes = Math.max(1, Math.round(durationSecs / 60));
      const formData = new FormData();
      formData.append('studentName', selectedStudent.name);
      formData.append('tutorName', tutorName);
      formData.append('lessonDate', lessonDate);
      formData.append('lessonLength', `${lengthMinutes} min`);
      formData.append('pronunciationHints', pronunciationHints);
      formData.append('studentGoals', selectedStudent.goals);
      formData.append('studentLevel', selectedStudent.level);
      formData.append('nativeLanguage', selectedStudent.nativeLanguage);
      formData.append('englishVariant', selectedStudent.englishVariant);
      formData.append('openFocusItems', JSON.stringify(openFocusItems));
      formData.append('resolvedFocusItems', JSON.stringify(resolvedFocusItems));
      formData.append('previousMistakes', JSON.stringify(selectedStudent.recurringMistakes));
      formData.append('recentVocab', JSON.stringify(recentVocab));
      formData.append(
        'previousNextLessonSuggestions',
        JSON.stringify(studentPastLessons[0]?.nextLessonSuggestions ?? []),
      );
      formData.append(
        'previousTutorNotes',
        JSON.stringify(
          studentPastLessons
            .slice(0, 2)
            .flatMap((l) => l.tutorImprovements)
            .slice(0, 5),
        ),
      );
      formData.append('audioParts', JSON.stringify(uploadedParts));
      formData.append('lessonNumber', String(selectedStudent.lessonCount + 1));
      formData.append(
        'recentLevels',
        JSON.stringify(
          studentPastLessons
            .slice(0, 3)
            .map((l) => l.observedLevel)
            .filter(Boolean),
        ),
      );
      formData.append('recentTrends', JSON.stringify([selectedStudent.trend].filter(Boolean)));
      formData.append('existingInterests', JSON.stringify(selectedStudent.interests));
      formData.append('existingNotes', selectedStudent.notes);

      const analyzeRes = await fetch('/api/analyze-lesson', {
        method: 'POST',
        body: formData,
      });
      const data = await parseJsonSafely(analyzeRes, 'Could not analyze recording.');
      if (!analyzeRes.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Could not analyze recording.',
        );
      }

      setStatusMessage('Saving lesson to student profile…');
      await onSaved(selectedStudent, data as unknown as AnalyzedLessonResponse);
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong.');
      setPhase('error');
    }
  };

  const handleStartRecording = async () => {
    setErrorMessage(null);
    if (!selectedStudent) {
      setErrorMessage('Please choose a student before starting.');
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMessage(
        'Your browser does not support screen/tab audio capture. Please open Recap by Bibi in Chrome or Edge on desktop.',
      );
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      displayStreamRef.current = displayStream;

      const displayAudioTracks = displayStream.getAudioTracks();
      if (displayAudioTracks.length === 0) {
        stopAllStreams();
        setErrorMessage(
          'No audio track was shared! When selecting your Preply tab, make sure to check "Also share tab audio" at the bottom of the popup.',
        );
        return;
      }

      let micStream: MediaStream | null = null;
      if (includeMic && navigator.mediaDevices.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
            },
          });
          micStreamRef.current = micStream;
        } catch {
          // Proceed with tab audio only if mic permission is denied
        }
      }

      // Mix tab audio + optional tutor mic into one clean mono/voice stream
      const audioCtx = new AudioContext();
      audioContextRef.current = audioCtx;
      const destination = audioCtx.createMediaStreamDestination();

      const tabSource = audioCtx.createMediaStreamSource(new MediaStream(displayAudioTracks));
      tabSource.connect(destination);

      if (micStream && micStream.getAudioTracks().length > 0) {
        const micSource = audioCtx.createMediaStreamSource(micStream);
        micSource.connect(destination);
      }

      const mimeType = pickSupportedMimeType();
      activeMimeRef.current = mimeType || 'audio/webm';
      const recorder = new MediaRecorder(destination.stream, {
        ...(mimeType ? { mimeType } : {}),
        audioBitsPerSecond: 32000, // voice-optimized: ~12 MB per 50 min lesson!
      });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      discardedRef.current = false;
      elapsedRef.current = 0;
      setElapsedSeconds(0);
      setApproxBytes(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
          setApproxBytes((prev) => prev + ev.data.size);
        }
      };

      recorder.onstop = () => {
        const recordedDuration = elapsedRef.current;
        const finalBlob = new Blob(chunksRef.current, {
          type: activeMimeRef.current || 'audio/webm',
        });
        stopAllStreams();
        if (!discardedRef.current) {
          void uploadAndAnalyzeBlob(finalBlob, recordedDuration);
        }
      };

      // Automatically stop & analyze when the user clicks the browser's "Stop sharing" button
      const videoTrack = displayStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        };
      }

      recorder.start(1000); // collect data every second so stop is instant
      setPhase('recording');
      timerRef.current = window.setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
    } catch (err) {
      stopAllStreams();
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')) {
        setErrorMessage(
          'Screen sharing was cancelled or blocked. If you are inside the AI Studio preview frame, open Recap by Bibi in its own browser tab and try again.',
        );
      } else {
        setErrorMessage(msg || 'Could not start recording. Please try Chrome or Edge on desktop.');
      }
    }
  };

  const handleStopAndSave = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleDiscard = () => {
    discardedRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    stopAllStreams();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-hairline shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-lesson-heading"
      >
        <div className="px-6 py-4 border-b border-hairline flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Radio className="w-5 h-5 text-[#b5372a]" aria-hidden="true" />
            <div>
              <h2 id="record-lesson-heading" className="font-serif text-xl text-ink">
                Record Live Lesson
              </h2>
              <p className="text-[11.5px] text-ink-subtle">
                Records locally in your browser (0 AI tokens used while teaching).
              </p>
            </div>
          </div>
          {phase !== 'recording' && phase !== 'processing' && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 rounded-lg text-ink-subtle hover:text-ink hover:bg-desk transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          {phase === 'setup' && (
            <>
              <div>
                <label htmlFor="rec-student" className="block text-xs font-semibold text-ink mb-1.5">
                  Student
                </label>
                <select
                  id="rec-student"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline bg-white focus:outline-none focus:ring-2 focus:ring-mist-line"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.level ? ` (${s.level})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rec-date" className="block text-xs font-semibold text-ink mb-1.5">
                  Lesson date
                </label>
                <input
                  id="rec-date"
                  type="text"
                  value={lessonDate}
                  onChange={(e) => setLessonDate(e.target.value)}
                  maxLength={40}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
                />
              </div>

              <div>
                <label htmlFor="rec-pron" className="block text-xs font-semibold text-ink mb-1.5">
                  Pronunciation words noticed (optional)
                </label>
                <input
                  id="rec-pron"
                  type="text"
                  value={pronunciationHints}
                  onChange={(e) => setPronunciationHints(e.target.value)}
                  maxLength={300}
                  placeholder="e.g. clothes, lamb, crowded"
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
                />
              </div>

              <button
                type="button"
                onClick={() => setIncludeMic((v) => !v)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  includeMic
                    ? 'bg-mist/50 border-mist-line'
                    : 'bg-desk/50 border-hairline'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {includeMic ? (
                    <Mic className="w-4 h-4 text-[#2d587a]" aria-hidden="true" />
                  ) : (
                    <MicOff className="w-4 h-4 text-ink-subtle" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-ink">
                      Include my microphone
                    </p>
                    <p className="text-[11px] text-ink-subtle">
                      Recommended so both your voice and your student’s voice are captured.
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#2d587a]">
                  {includeMic ? 'ON' : 'OFF'}
                </span>
              </button>

              <div className="rounded-xl bg-cream/65 border border-[#ecd99b] px-4 py-3 text-xs text-ink-muted leading-relaxed">
                <span className="font-semibold text-ink">Quick tip:</span> When your browser asks what to share, pick your <span className="font-semibold text-ink">Preply / Zoom / Meet tab</span> and check{' '}
                <span className="font-semibold text-ink">“Also share tab audio”</span>. When the lesson ends, click Stop sharing and Recap by Bibi will automatically analyze and save it.
              </div>

              {errorMessage && (
                <div className="rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-4 py-3 text-xs text-[#8f2d24] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink hover:bg-desk cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleStartRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#b5372a] text-white text-xs font-semibold hover:bg-[#992d22] transition-colors cursor-pointer"
                >
                  <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Start recording</span>
                </button>
              </div>
            </>
          )}

          {phase === 'recording' && (
            <div className="py-4 text-center space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#fdf2f1] border border-[#efc9c5] text-[#b5372a] text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#b5372a] animate-pulse" aria-hidden="true" />
                <span>Recording {selectedStudent?.name}</span>
              </div>

              <div>
                <p className="font-serif text-5xl text-ink tabular-nums tracking-tight">
                  {formatDuration(elapsedSeconds)}
                </p>
                <p className="text-xs text-ink-subtle mt-2 tabular-nums">
                  Current size: {formatFileSize(approxBytes)} · Using 0 AI tokens while recording
                </p>
              </div>

              <p className="text-xs text-ink-muted max-w-sm mx-auto leading-relaxed">
                Keep this tab open in the background during class. Stop sharing anytime (or click below) to automatically generate notes &amp; coaching.
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleStopAndSave}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span>Stop &amp; generate notes</span>
                </button>
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="px-4 py-2.5 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-[#8f2d24] hover:border-[#efc9c5] cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {phase === 'processing' && (
            <div className="py-10 text-center space-y-4">
              <Loader2 className="w-8 h-8 text-[#2d587a] animate-spin mx-auto" aria-hidden="true" />
              <div>
                <p className="font-serif text-xl text-ink">Finishing {selectedStudent?.name}’s recap…</p>
                <p className="text-xs text-ink-subtle mt-1">{statusMessage}</p>
              </div>
              {fallbackDownloadUrl && (
                <a
                  href={fallbackDownloadUrl}
                  download={fallbackFilename}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2d587a] hover:underline pt-2"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save backup audio copy</span>
                </a>
              )}
            </div>
          )}

          {phase === 'error' && (
            <div className="space-y-4">
              <div className="rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-4 py-3 text-xs text-[#8f2d24] flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMessage}</span>
              </div>

              {fallbackDownloadUrl && (
                <div className="rounded-xl bg-mist/60 border border-mist-line p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-ink">Your recording is still safe!</p>
                    <p className="text-[11px] text-ink-subtle">
                      Download it as a backup or retry uploading right now.
                    </p>
                  </div>
                  <a
                    href={fallbackDownloadUrl}
                    download={fallbackFilename}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-mist-line text-xs font-semibold text-ink hover:bg-desk"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download audio</span>
                  </a>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                >
                  Close
                </button>
                {savedChunksBlob && savedChunksBlob.size >= 2000 && (
                  <button
                    type="button"
                    onClick={() => void uploadAndAnalyzeBlob(savedChunksBlob, elapsedRef.current)}
                    className="px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
                  >
                    Retry upload &amp; analyze
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
