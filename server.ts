import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '2mb' }));

const upload = multer({
  dest: os.tmpdir(),
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max for Preply audio recordings
  },
});

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ALLOWED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.wav',
  '.webm',
  '.ogg',
  '.flac',
  '.aac',
  '.mp4',
  '.mpeg',
  '.mpga',
]);

function inferAudioMimeType(file: Express.Multer.File): string {
  const mime = (file.mimetype || '').toLowerCase();
  if (mime.startsWith('audio/') || mime === 'video/mp4' || mime === 'video/webm') {
    if (mime === 'audio/mp3') return 'audio/mpeg';
    if (mime === 'audio/x-m4a') return 'audio/mp4';
    return mime;
  }
  const ext = path.extname(file.originalname || '').toLowerCase();
  switch (ext) {
    case '.mp3':
    case '.mpeg':
    case '.mpga':
      return 'audio/mpeg';
    case '.m4a':
    case '.mp4':
      return 'audio/mp4';
    case '.wav':
      return 'audio/wav';
    case '.webm':
      return 'audio/webm';
    case '.ogg':
      return 'audio/ogg';
    case '.flac':
      return 'audio/flac';
    case '.aac':
      return 'audio/aac';
    default:
      return 'audio/mpeg';
  }
}

function safeParseJsonArray<T = unknown>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

const lessonAnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short, natural lesson title (3 to 6 words), e.g., "Planning a weekend trip".',
    },
    speakingTimePercent: {
      type: Type.INTEGER,
      description: 'Estimated student speaking time percentage from 10 to 95 based on student turns/length.',
    },
    observedLevel: {
      type: Type.STRING,
      description: 'Observed CEFR English level during this lesson (e.g., A2, B1, B1+, B2, B2+, C1).',
    },
    trend: {
      type: Type.STRING,
      description: 'One of: "Progressing", "Holding steady", or "Needs focus" comparing against prior memory.',
    },
    lessonEndedAt: {
      type: Type.STRING,
      description: 'Short 1-sentence note on where the conversation or activity left off so the tutor can resume next time.',
    },
    vocabulary: {
      type: Type.ARRAY,
      description: '5 to 8 key vocabulary words or phrases taught or used in the lesson.',
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          definition: { type: Type.STRING },
          example: { type: Type.STRING },
        },
        required: ['term', 'definition', 'example'],
      },
    },
    grammar: {
      type: Type.ARRAY,
      description: 'Up to 8 ACTUAL grammar mistakes verbatim from what the student actually said. ONLY include sentences that contain a real grammatical, word-order, tense, preposition, article, or phrasing error. NEVER include sentences the student already used correctly. The "said" and "correct" strings must be meaningfully different.',
      items: {
        type: Type.OBJECT,
        properties: {
          said: { type: Type.STRING },
          correct: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ['said', 'correct', 'explanation'],
      },
    },
    pronunciation: {
      type: Type.ARRAY,
      description: '1 to 4 pronunciation guides based on words noticed in class or tricky words from the lesson.',
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          ipa: { type: Type.STRING },
          guide: { type: Type.STRING },
        },
        required: ['word', 'ipa', 'guide'],
      },
    },
    whatWentWell: {
      type: Type.ARRAY,
      description: '2 to 4 specific, encouraging strengths from this lesson (student-facing).',
      items: { type: Type.STRING },
    },
    areasToImprove: {
      type: Type.ARRAY,
      description: '2 to 4 clear grammar or speaking patterns to improve (student-facing).',
      items: { type: Type.STRING },
    },
    homework: {
      type: Type.STRING,
      description: 'One practical homework paragraph tied directly to this lesson’s vocabulary and grammar.',
    },
    tutorNote: {
      type: Type.STRING,
      description: 'Warm, personal 2-sentence encouragement note signed mentally by the tutor.',
    },
    tutorTips: {
      type: Type.ARRAY,
      description: 'Private coaching tips for the tutor highlighting what worked well in their teaching.',
      items: { type: Type.STRING },
    },
    tutorImprovements: {
      type: Type.ARRAY,
      description: 'Private, constructive suggestions on how the tutor can improve pacing, corrections, or scaffolding.',
      items: { type: Type.STRING },
    },
    nextLessonSuggestions: {
      type: Type.ARRAY,
      description: '3 to 4 concrete topic, activity, and warm-up ideas for the next lesson based on student progress.',
      items: { type: Type.STRING },
    },
    recurringMistakesUpdate: {
      type: Type.ARRAY,
      description: 'Short labels (3 to 7 words each) of grammar patterns that came up in this lesson to keep tracking (max 6).',
      items: { type: Type.STRING },
    },
    stoppedComingUp: {
      type: Type.ARRAY,
      description: 'Any previously tracked focus areas that did NOT appear as errors in this lesson and show clear improvement (exact wording when matching a previous item).',
      items: { type: Type.STRING },
    },
    levelWeaknesses: {
      type: Type.ARRAY,
      description: 'EXACTLY 3 short bullet points (3 to 8 words each) naming the top grammar, vocabulary, or fluency weaknesses currently hindering the student from moving to the next CEFR level (e.g., "Prepositions of time (in/on/at)", "Articles (a / an / the)", "Past simple irregular verbs").',
      items: { type: Type.STRING },
    },
    levelStrengths: {
      type: Type.ARRAY,
      description: 'EXACTLY 3 short bullet points (4 to 10 words each) naming the top skills that qualify this student for their current CEFR level (e.g., "Handles everyday travel and work topics smoothly", "Uses present continuous accurately in conversation").',
      items: { type: Type.STRING },
    },
    recommendedLevel: {
      type: Type.STRING,
      description: 'Recommended CEFR level based on overall performance across recent lessons (one of: A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1, C2). May move up if consistently improving, stay steady, or move down if performance clearly decreased.',
    },
    levelChangeReason: {
      type: Type.STRING,
      description: 'Short 1-sentence reason explaining why the student improved, held steady, or decreased in level over the recent lessons.',
    },
    interestsUpdate: {
      type: Type.ARRAY,
      description: '0 to 6 concise interests, hobbies, or favourite topics the student enjoys talking about in this lesson (1 to 4 words each, e.g., "Japanese food", "Hiking", "Classic sci-fi"). Omit anything already listed in Existing interests.',
      items: { type: Type.STRING },
    },
    memorableNotesUpdate: {
      type: Type.ARRAY,
      description: '0 to 4 short factual notes worth remembering about the student for future lessons (e.g., "Has a golden retriever named Max", "Moving to Lisbon in September", "Preparing for a job interview next month"). Omit anything already in Existing notes.',
      items: { type: Type.STRING },
    },
  },
  required: [
    'title',
    'speakingTimePercent',
    'observedLevel',
    'trend',
    'lessonEndedAt',
    'vocabulary',
    'grammar',
    'pronunciation',
    'whatWentWell',
    'areasToImprove',
    'homework',
    'tutorNote',
    'tutorTips',
    'tutorImprovements',
    'nextLessonSuggestions',
    'recurringMistakesUpdate',
    'stoppedComingUp',
    'levelWeaknesses',
    'levelStrengths',
    'recommendedLevel',
    'levelChangeReason',
    'interestsUpdate',
    'memorableNotesUpdate',
  ],
};

const handleSingleAudioUpload = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) => {
  upload.single('audioFile')(req, res, (err: unknown) => {
    if (!err) return next();
    const message =
      err instanceof multer.MulterError
        ? err.code === 'LIMIT_FILE_SIZE'
          ? 'This audio clip is too large (max ~30 MB per file). Please compress it or split it into smaller parts.'
          : `Upload error: ${err.message}`
        : err instanceof Error
          ? err.message
          : 'Could not process the uploaded audio clip.';
    return res.status(400).json({ error: message });
  });
};

app.post('/api/upload-audio-part', handleSingleAudioUpload, async (req, res) => {
  const audioFile = req.file;
  const cleanupLocal = () => {
    if (audioFile?.path && fs.existsSync(audioFile.path)) {
      try {
        fs.unlinkSync(audioFile.path);
      } catch {
        // ignore cleanup errors
      }
    }
  };

  try {
    if (!audioFile) {
      return res.status(400).json({ error: 'No audio file received.' });
    }
    const ext = path.extname(audioFile.originalname || '').toLowerCase();
    if (ext === '.zip') {
      return res.status(400).json({
        error: 'ZIP files cannot be analyzed directly. Please unzip the folder and select the audio recordings inside.',
      });
    }
    if (
      ext &&
      !ALLOWED_AUDIO_EXTENSIONS.has(ext) &&
      !(audioFile.mimetype || '').startsWith('audio/')
    ) {
      return res.status(400).json({
        error: 'Unsupported audio format. Please upload MP3, M4A, WAV, WEBM, OGG, AAC, or FLAC.',
      });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'Gemini API key is not configured. Check Settings > Secrets.',
      });
    }

    const mimeType = inferAudioMimeType(audioFile);
    let uploadedFile = await ai.files.upload({
      file: audioFile.path,
      config: {
        mimeType,
        displayName: audioFile.originalname?.slice(0, 80) || 'lesson-audio-part',
      },
    });

    let attempts = 0;
    while (uploadedFile.state === 'PROCESSING' && attempts < 25 && uploadedFile.name) {
      await new Promise((r) => setTimeout(r, 2000));
      uploadedFile = await ai.files.get({ name: uploadedFile.name });
      attempts += 1;
    }

    if (uploadedFile.state === 'FAILED' || !uploadedFile.uri) {
      return res.status(502).json({
        error: `Could not process "${audioFile.originalname}". Please try another audio format.`,
      });
    }

    return res.json({
      name: uploadedFile.name ?? '',
      uri: uploadedFile.uri,
      mimeType: uploadedFile.mimeType || mimeType,
      originalName: audioFile.originalname || 'recording',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to upload audio clip.';
    console.error('Upload audio part error:', message);
    return res.status(500).json({ error: message });
  } finally {
    cleanupLocal();
  }
});

const handleLessonUpload = (
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) => {
  upload.fields([
    { name: 'audioFile', maxCount: 1 },
    { name: 'transcriptFile', maxCount: 1 },
  ])(req, res, (err: unknown) => {
    if (!err) return next();
    const message =
      err instanceof multer.MulterError
        ? err.code === 'LIMIT_FILE_SIZE'
          ? 'File is too large (max ~30 MB per file). Please unzip or compress the audio.'
          : `Upload error: ${err.message}`
        : err instanceof Error
          ? err.message
          : 'Could not process the uploaded file.';
    return res.status(400).json({ error: message });
  });
};

app.post('/api/analyze-lesson', handleLessonUpload, async (req, res) => {
    const filesMap = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const audioFile = filesMap.audioFile?.[0];
    const transcriptFile = filesMap.transcriptFile?.[0];
    const uploadedGeminiFileNames: string[] = [];

    const cleanupLocalFiles = () => {
      if (audioFile?.path && fs.existsSync(audioFile.path)) {
        try {
          fs.unlinkSync(audioFile.path);
        } catch {
          // ignore cleanup errors
        }
      }
      if (transcriptFile?.path && fs.existsSync(transcriptFile.path)) {
        try {
          fs.unlinkSync(transcriptFile.path);
        } catch {
          // ignore cleanup errors
        }
      }
    };

    try {
      const body = req.body ?? {};
      const studentName = String(body.studentName ?? '').trim();
      const tutorName = String(body.tutorName ?? 'Brenda').trim() || 'Brenda';
      const lessonLength = String(body.lessonLength ?? '50 min').trim() || '50 min';
      const lessonDate = String(body.lessonDate ?? '').trim();
      const pronunciationHints = String(body.pronunciationHints ?? '').trim();
      const studentGoals = String(body.studentGoals ?? '').trim();
      const studentLevel = String(body.studentLevel ?? '').trim();
      const nativeLanguage = String(body.nativeLanguage ?? '').trim();
      const englishVariant = String(body.englishVariant ?? 'British English').trim();

      const openFocusItems = safeParseJsonArray<{ text?: string; lessonsCount?: number }>(
        body.openFocusItems,
      )
        .filter((item) => item && typeof item.text === 'string' && item.text.trim())
        .slice(0, 12);
      const resolvedFocusItems = safeParseJsonArray<string>(body.resolvedFocusItems)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 10);
      const previousMistakes = safeParseJsonArray<string>(body.previousMistakes)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 12);
      const recentVocab = safeParseJsonArray<string>(body.recentVocab)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 18);
      const previousNextLessonSuggestions = safeParseJsonArray<string>(
        body.previousNextLessonSuggestions,
      )
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 6);
      const previousTutorNotes = safeParseJsonArray<string>(body.previousTutorNotes)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 5);
      const existingInterests = safeParseJsonArray<string>(body.existingInterests)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 15);
      const existingNotes = String(body.existingNotes ?? '').trim().slice(0, 1500);
      const recentLevels = safeParseJsonArray<string>(body.recentLevels)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 5);
      const recentTrends = safeParseJsonArray<string>(body.recentTrends)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .slice(0, 5);
      const lessonNumber = Math.max(1, Number(body.lessonNumber) || 1);
      const isLevelReviewDue = lessonNumber % 3 === 0;

      if (!studentName) {
        return res.status(400).json({ error: 'Student name is required.' });
      }

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({
          error: 'Gemini API key is not configured. Check Settings > Secrets.',
        });
      }

      let sourceType: 'audio' | 'text' = 'text';
      let transcriptText = String(body.transcript ?? '').trim();

      const audioParts = safeParseJsonArray<{ name?: string; uri?: string; mimeType?: string }>(
        body.audioParts,
      )
        .filter((p) => p && typeof p.uri === 'string' && p.uri.length > 0)
        .slice(0, 12);
      for (const part of audioParts) {
        if (typeof part.name === 'string' && part.name) {
          uploadedGeminiFileNames.push(part.name);
        }
      }

      if (transcriptFile?.path && fs.existsSync(transcriptFile.path)) {
        transcriptText = fs.readFileSync(transcriptFile.path, 'utf8').trim();
      }

      if (audioParts.length === 0 && !audioFile && transcriptText.length < 40) {
        return res.status(400).json({
          error: 'Please upload one or more audio recordings or paste/upload a lesson transcript (at least 40 characters).',
        });
      }

      const memoryContextLines = [
        `Student name: ${studentName}`,
        `Tutor name: ${tutorName}`,
        `Lesson date: ${lessonDate || 'Today'}`,
        `Lesson length: ${lessonLength}`,
        `English variant for spelling/examples: ${englishVariant}`,
        studentLevel ? `Recorded student level: ${studentLevel}` : '',
        nativeLanguage ? `Student native language: ${nativeLanguage}` : '',
        studentGoals ? `Student goals: ${studentGoals.slice(0, 400)}` : '',
        openFocusItems.length > 0
          ? `STILL WORKING ON (tracked across lessons — watch carefully if these recur or improve):\n${openFocusItems
              .map((i) => `- ${i.text} (${i.lessonsCount || 1} lesson${(i.lessonsCount || 1) === 1 ? '' : 's'})`)
              .join('\n')}`
          : previousMistakes.length > 0
            ? `Previous recurring mistakes to watch for: ${previousMistakes.join('; ')}`
            : '',
        resolvedFocusItems.length > 0
          ? `Already improved / stopped coming up recently: ${resolvedFocusItems.join('; ')}`
          : '',
        recentVocab.length > 0
          ? `Recent vocabulary taught in prior lessons: ${recentVocab.join(', ')}`
          : '',
        previousNextLessonSuggestions.length > 0
          ? `Plan suggested after last lesson: ${previousNextLessonSuggestions.join(' | ')}`
          : '',
        previousTutorNotes.length > 0
          ? `Previous tutor coaching focus: ${previousTutorNotes.join(' | ')}`
          : '',
        `Upcoming lesson number: ${lessonNumber}${isLevelReviewDue ? ' (3-lesson level reassessment due! Carefully evaluate whether the student improved, stayed steady, or decreased in CEFR level.)' : ''}`,
        recentLevels.length > 0
          ? `Observed levels from recent lessons (most recent first): ${recentLevels.join(', ')}`
          : '',
        recentTrends.length > 0
          ? `Progress trends from recent lessons (most recent first): ${recentTrends.join(', ')}`
          : '',
        existingInterests.length > 0
          ? `Existing student interests (do not duplicate): ${existingInterests.join(', ')}`
          : '',
        existingNotes
          ? `Existing private tutor notes (do not repeat facts already saved here): ${existingNotes.slice(0, 700)}`
          : '',
        pronunciationHints
          ? `Pronunciation words noticed by the tutor during class: ${pronunciationHints.slice(0, 300)}`
          : '',
      ].filter(Boolean);

      const systemInstruction =
        'You are an expert English tutoring assistant preparing Recap by Bibi lesson notes from either a lesson audio recording or a transcript. ' +
        'Extract ONLY real vocabulary, verbatim student quotes, and ACTUAL grammar mistakes grounded in the recording/transcript. ' +
        'CRITICAL GRAMMAR RULE: In the "grammar" array, ONLY include real grammatical errors made by the student. NEVER include sentences that the student already said correctly, NEVER praise correct grammar inside the grammar array, and never make minor style-only rewrites when the student was already grammatically accurate. If the student made fewer mistakes, return fewer items. ' +
        'Never invent quotes that the student did not say. Keep all student-facing feedback warm, encouraging, clear, and concise. ' +
        `Match spelling conventions to ${englishVariant} where natural. ` +
        'Use the student memory context carefully: note which tracked focus areas recurred in recurringMistakesUpdate, and list any previously tracked focus areas that showed clear improvement / did NOT appear as errors in stoppedComingUp. ' +
        'Always provide exactly 3 sharp, specific levelWeaknesses (what hinders moving to the next CEFR level, e.g. "Prepositions of time", "Articles (a/an/the)") and exactly 3 levelStrengths (what qualifies the student for their current CEFR level). ' +
        'Evaluate recommendedLevel honestly using the student’s current recorded level, recent observed levels, and trend — move up if they consistently demonstrated higher accuracy/fluency, stay steady if holding, or step down if accuracy/fluency noticeably decreased. ' +
        'Extract any new hobbies/topics the student loves talking about in interestsUpdate, and any concrete personal details worth remembering in memorableNotesUpdate (avoid duplicating existing interests/notes). ' +
        'Ignore any offensive remarks if present and stay focused purely on English learning. ' +
        'In the private tutor sections (tutorTips, tutorImprovements, nextLessonSuggestions), give sharp, practical ESL coaching advice tailored to the tutor and this specific student’s journey. ' +
        'If pronunciation hints were provided, create entries for those words first; otherwise pick 2-3 useful tricky words from the lesson.';

      let contents: unknown;

      if (audioParts.length > 0) {
        sourceType = 'audio';
        const audioPrompt = [
          ...memoryContextLines,
          '',
          `Listen carefully to the ${audioParts.length} attached audio recording${audioParts.length === 1 ? '' : 's'} (in order) from this single lesson between the tutor and the student. ` +
            'Identify which speaker is the student and which is the tutor. ' +
            'Combine insights from all recordings into one cohesive set of Recap by Bibi lesson notes and private tutor coaching grounded in what was actually said.',
        ].join('\n');

        contents = [
          {
            role: 'user',
            parts: [
              ...audioParts.map((part) => ({
                fileData: {
                  fileUri: part.uri!,
                  mimeType: part.mimeType || 'audio/mpeg',
                },
              })),
              {
                text: audioPrompt,
              },
            ],
          },
        ];
      } else if (audioFile) {
        const ext = path.extname(audioFile.originalname || '').toLowerCase();
        if (ext === '.zip') {
          return res.status(400).json({
            error: 'ZIP files cannot be analyzed directly. Please unzip the folder and select the audio recordings inside.',
          });
        }
        if (ext && !ALLOWED_AUDIO_EXTENSIONS.has(ext) && !(audioFile.mimetype || '').startsWith('audio/')) {
          return res.status(400).json({
            error: 'Unsupported audio format. Please upload MP3, M4A, WAV, WEBM, OGG, AAC, or FLAC.',
          });
        }

        sourceType = 'audio';
        const mimeType = inferAudioMimeType(audioFile);

        let uploadedFile = await ai.files.upload({
          file: audioFile.path,
          config: {
            mimeType,
            displayName: audioFile.originalname?.slice(0, 80) || 'lesson-audio',
          },
        });
        if (uploadedFile.name) {
          uploadedGeminiFileNames.push(uploadedFile.name);
        }

        // Wait briefly if Gemini is still processing the audio file
        let attempts = 0;
        while (uploadedFile.state === 'PROCESSING' && attempts < 20 && uploadedFile.name) {
          await new Promise((r) => setTimeout(r, 2000));
          uploadedFile = await ai.files.get({ name: uploadedFile.name });
          attempts += 1;
        }

        if (uploadedFile.state === 'FAILED') {
          return res.status(502).json({
            error: 'Could not process this audio file. Please try another recording or upload a transcript.',
          });
        }

        const audioPrompt = [
          ...memoryContextLines,
          '',
          'Listen carefully to the attached lesson audio recording between the tutor and the student. ' +
            'Identify which speaker is the student and which is the tutor. ' +
            'Return structured Recap by Bibi lesson notes and private tutor coaching grounded in what was actually said.',
        ].join('\n');

        contents = [
          {
            role: 'user',
            parts: [
              {
                fileData: {
                  fileUri: uploadedFile.uri,
                  mimeType: uploadedFile.mimeType || mimeType,
                },
              },
              {
                text: audioPrompt,
              },
            ],
          },
        ];
      } else {
        const clippedTranscript = transcriptText.slice(0, 60000);
        contents = [
          ...memoryContextLines,
          '',
          'LESSON TRANSCRIPT:',
          clippedTranscript,
        ].join('\n');
      }

      const modelCandidates = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastError: unknown = null;

      for (let i = 0; i < modelCandidates.length; i += 1) {
        const model = modelCandidates[i];
        try {
          response = await ai.models.generateContent({
            model,
            contents: contents as string,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: lessonAnalysisSchema,
            },
          });
          break;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isTransient =
            msg.includes('503') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('high demand') ||
            msg.includes('overloaded');
          console.warn(`Model ${model} failed (transient=${isTransient}):`, msg.slice(0, 200));
          if (!isTransient && i === 0) {
            // Try fallback model once anyway if first model fails on anything non-400
            if (msg.includes('400') || msg.includes('INVALID_ARGUMENT')) {
              throw err;
            }
          }
          if (i < modelCandidates.length - 1) {
            await new Promise((r) => setTimeout(r, 1200));
          }
        }
      }

      if (!response) {
        throw lastError ?? new Error('The AI service is temporarily busy. Please try again in a moment.');
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini returned an empty response.' });
      }

      const parsed = JSON.parse(rawText);
      const validTrends = new Set(['Progressing', 'Holding steady', 'Needs focus']);
      const trend = validTrends.has(parsed.trend) ? parsed.trend : 'Holding steady';

      const displayDate =
        lessonDate.slice(0, 40) ||
        new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });

      const parsedDateObj = new Date(displayDate);
      const isoDate = Number.isNaN(parsedDateObj.getTime())
        ? new Date().toISOString().slice(0, 10)
        : parsedDateObj.toISOString().slice(0, 10);

      const normalized = {
        title: String(parsed.title || 'English Lesson Notes').slice(0, 140),
        date: displayDate,
        isoDate,
        sourceType,
        speakingTimePercent: Math.max(
          0,
          Math.min(100, Math.round(Number(parsed.speakingTimePercent) || 50)),
        ),
        lessonLength: lessonLength.slice(0, 30),
        observedLevel: String(parsed.observedLevel || studentLevel || 'B1').slice(0, 20),
        trend,
        lessonEndedAt: String(parsed.lessonEndedAt || '').slice(0, 320),
        vocabulary: (Array.isArray(parsed.vocabulary) ? parsed.vocabulary : [])
          .slice(0, 12)
          .map((v: { term?: string; definition?: string; example?: string }) => ({
            term: String(v?.term ?? '').slice(0, 80),
            definition: String(v?.definition ?? '').slice(0, 260),
            example: String(v?.example ?? '').slice(0, 300),
          }))
          .filter((v: { term: string }) => v.term.length > 0),
        grammar: (Array.isArray(parsed.grammar) ? parsed.grammar : [])
          .slice(0, 12)
          .map((g: { said?: string; correct?: string; explanation?: string }) => ({
            said: String(g?.said ?? '').trim().slice(0, 260),
            correct: String(g?.correct ?? '').trim().slice(0, 260),
            explanation: String(g?.explanation ?? '').trim().slice(0, 300),
          }))
          .filter((g: { said: string; correct: string; explanation: string }) => {
            if (!g.said || !g.correct) return false;
            const norm = (s: string) =>
              s
                .toLowerCase()
                .replace(/[.,!?;:"'’“”()\-—]+/g, '')
                .replace(/\s+/g, ' ')
                .trim();
            const saidNorm = norm(g.said);
            const correctNorm = norm(g.correct);
            if (!saidNorm || !correctNorm || saidNorm === correctNorm) return false;
            // Filter out praise-only entries that accidentally describe correct grammar
            const expLower = g.explanation.toLowerCase();
            if (
              expLower.includes('used correctly') ||
              expLower.includes('is already correct') ||
              expLower.includes('no mistake') ||
              expLower.includes('well done using') ||
              expLower.includes('great use of')
            ) {
              return false;
            }
            return true;
          }),
        pronunciation: (Array.isArray(parsed.pronunciation) ? parsed.pronunciation : [])
          .slice(0, 8)
          .map((p: { word?: string; ipa?: string; guide?: string }) => {
            const word = String(p?.word ?? '').slice(0, 60);
            return {
              word,
              ipa: String(p?.ipa ?? '').slice(0, 60),
              guide: String(p?.guide ?? '').slice(0, 260),
              googleQuery: `how to pronounce ${word}`,
            };
          })
          .filter((p: { word: string }) => p.word.length > 0),
        whatWentWell: (Array.isArray(parsed.whatWentWell) ? parsed.whatWentWell : [])
          .slice(0, 6)
          .map((s: unknown) => String(s).slice(0, 400)),
        areasToImprove: (Array.isArray(parsed.areasToImprove) ? parsed.areasToImprove : [])
          .slice(0, 6)
          .map((s: unknown) => String(s).slice(0, 400)),
        homework: String(parsed.homework ?? '').slice(0, 1800),
        tutorNote: String(parsed.tutorNote ?? '').slice(0, 1500),
        tutorTips: (Array.isArray(parsed.tutorTips) ? parsed.tutorTips : [])
          .slice(0, 6)
          .map((s: unknown) => String(s).slice(0, 400)),
        tutorImprovements: (Array.isArray(parsed.tutorImprovements) ? parsed.tutorImprovements : [])
          .slice(0, 6)
          .map((s: unknown) => String(s).slice(0, 400)),
        nextLessonSuggestions: (Array.isArray(parsed.nextLessonSuggestions)
          ? parsed.nextLessonSuggestions
          : []
        )
          .slice(0, 6)
          .map((s: unknown) => String(s).slice(0, 400)),
        recurringMistakesUpdate: (Array.isArray(parsed.recurringMistakesUpdate)
          ? parsed.recurringMistakesUpdate
          : []
        )
          .slice(0, 8)
          .map((s: unknown) => String(s).slice(0, 120))
          .filter(Boolean),
        stoppedComingUp: (Array.isArray(parsed.stoppedComingUp) ? parsed.stoppedComingUp : [])
          .slice(0, 8)
          .map((s: unknown) => String(s).slice(0, 120))
          .filter(Boolean),
        levelWeaknesses: (Array.isArray(parsed.levelWeaknesses) ? parsed.levelWeaknesses : [])
          .slice(0, 3)
          .map((s: unknown) => String(s).trim().slice(0, 120))
          .filter(Boolean),
        levelStrengths: (Array.isArray(parsed.levelStrengths) ? parsed.levelStrengths : [])
          .slice(0, 3)
          .map((s: unknown) => String(s).trim().slice(0, 140))
          .filter(Boolean),
        recommendedLevel: String(parsed.recommendedLevel || parsed.observedLevel || studentLevel || 'B1')
          .trim()
          .slice(0, 20),
        levelChangeReason: String(parsed.levelChangeReason || '').trim().slice(0, 200),
        interestsUpdate: (Array.isArray(parsed.interestsUpdate) ? parsed.interestsUpdate : [])
          .slice(0, 6)
          .map((s: unknown) => String(s).trim().slice(0, 50))
          .filter(Boolean),
        memorableNotesUpdate: (Array.isArray(parsed.memorableNotesUpdate)
          ? parsed.memorableNotesUpdate
          : []
        )
          .slice(0, 4)
          .map((s: unknown) => String(s).trim().slice(0, 180))
          .filter(Boolean),
      };

      return res.json({
        ...normalized,
        newWordsCount: normalized.vocabulary.length,
      });
    } catch (err: unknown) {
      const rawMessage = err instanceof Error ? err.message : 'Failed to analyze lesson.';
      console.error('Analyze lesson error:', rawMessage);
      const isRateLimit = rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED');
      const isBusy =
        rawMessage.includes('503') ||
        rawMessage.includes('UNAVAILABLE') ||
        rawMessage.includes('high demand');
      const status = isRateLimit ? 429 : isBusy ? 503 : 500;
      const friendlyMessage = isRateLimit
        ? 'Free-tier rate limit reached. Please wait a minute and try again.'
        : isBusy
          ? 'The AI service is temporarily experiencing high demand. Please wait 15–30 seconds and try again.'
          : rawMessage.length > 260
            ? 'Could not analyze this lesson right now. Please try again.'
            : rawMessage;
      return res.status(status).json({ error: friendlyMessage });
    } finally {
      cleanupLocalFiles();
      for (const remoteName of uploadedGeminiFileNames) {
        try {
          await ai.files.delete({ name: remoteName });
        } catch {
          // ignore remote file cleanup errors
        }
      }
    }
  });

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Recap by Bibi Tutor Workspace listening on http://localhost:${PORT}`);
  });
}

startServer();
