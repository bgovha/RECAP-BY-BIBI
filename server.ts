import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { GoogleGenAI, Type } from '@google/genai';
import {
  CALIBRATION_RULES,
  formatExemplarsForPrompt,
  selectTrainingExemplars,
} from './src/data/trainingExamples.ts';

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
      description: 'Observed CEFR English level during this lesson calibrated strictly to the CEFR Global Scale (one of: A1, A1+, A2, A2+, B1, B1+, B2, B2+, C1, C2).',
    },
    ceflCanDo: {
      type: Type.STRING,
      description: 'One clear, observable TEFL Can-Do statement describing what the student demonstrated or practised in this lesson (e.g., "Can narrate past personal events and recover unknown words through description.").',
    },
    learnerStrategies: {
      type: Type.ARRAY,
      description: '0 to 4 TEFL Ch. 8 effective communication/learning strategies observed from the student in this lesson (e.g., "Circumlocution — described an unknown term using simpler English", "Clarification check — asked for an example or meaning", "Self-monitoring — caught and corrected a verb ending mid-turn").',
      items: { type: Type.STRING },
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
      description: '0 to 4 pronunciation guides based on words actually mispronounced in class or tricky target words. Omit/keep empty if pronunciation was already clear.',
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          heard: {
            type: Type.STRING,
            description: 'Optional readable phonetic approximation of how the student pronounced the word (e.g., "TEN-der" for tenant, "RE-sy-klo" for recycled, "PAY-per" for pepper). Omit if analyzing text without audio cues.',
          },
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
      description: 'Private coaching tips for the tutor highlighting KASH strengths, rapport, low TTT / high STT facilitation, timely scaffolding, and delayed correction observed in this lesson.',
      items: { type: Type.STRING },
    },
    tutorImprovements: {
      type: Type.ARRAY,
      description: 'Private, constructive TEFL coaching on how the tutor can sharpen correction timing (delayed vs interrupting fluency, eliciting self-correction), use Concept Checking Questions (CCQs instead of "Do you understand?"), grade teacher talk, or strengthen Prep → Engage → Present → Practise → Produce staging.',
      items: { type: Type.STRING },
    },
    nextLessonSuggestions: {
      type: Type.ARRAY,
      description: '3 to 4 concrete CLT ideas for the next lesson: (1) a 3-5 min warmer linked to prior lesson vocab/topic, (2) a communicative real-world roleplay/task tied to student goals & interests, (3) a targeted grammar/strategy focus.',
      items: { type: Type.STRING },
    },
    teflObservations: {
      type: Type.OBJECT,
      description: 'Private TEFL peer-observation rubric notes grounded in evidence from the lesson recording/transcript.',
      properties: {
        correctionTiming: {
          type: Type.STRING,
          description: 'Short evidence-based note on whether corrections protected fluency (delayed feedback & self-correction prompts vs interrupting mid-sentence).',
        },
        ccqUsage: {
          type: Type.STRING,
          description: 'Short note on Concept Checking Questions (CCQs) and checking meaning in context rather than asking "Do you understand?".',
        },
        scaffoldingAndTasks: {
          type: Type.STRING,
          description: 'Short note on lesson staging (Prep → Engage → Present → Practise → Produce) and real-life outside-classroom utility of activities.',
        },
        pacingAndClarity: {
          type: Type.STRING,
          description: 'Short note on Student Talking Time (STT) vs Teacher Talking Time (TTT), wait time after questions, instruction clarity, and rapport.',
        },
      },
      required: ['correctionTiming', 'ccqUsage', 'scaffoldingAndTasks', 'pacingAndClarity'],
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
    'ceflCanDo',
    'learnerStrategies',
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
    'teflObservations',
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

      const matchedExemplars = selectTrainingExemplars({
        studentLevel,
        englishVariant,
        studentGoals,
      });
      const calibrationBlock = CALIBRATION_RULES.map(
        (r) => `- ${r.title}: ${r.rule}`,
      ).join('\n');
      const exemplarsBlock = formatExemplarsForPrompt(matchedExemplars);

      const systemInstruction =
        'You are an expert ACCREDITAT-certified TEFL tutor trainer and Recap by Bibi lesson analyst assisting tutor ' +
        `${tutorName}. Prepare structured lesson notes and private TEFL coaching from the attached lesson audio recording(s) or transcript.\n\n` +
        '0. NON-NEGOTIABLE CALIBRATION RULES & DYNAMIC GOLDEN EXEMPLARS:\n' +
        `${calibrationBlock}\n\n` +
        `${exemplarsBlock}\n\n` +
        '1. CEFR LEVEL ASSIGNMENT RUBRIC (TEFL Ch. 12 & L1 Diagnostics Ch. 2 & 7):\n' +
        '- Ground observedLevel and recommendedLevel strictly in observed spoken output against the CEFR Global Scale:\n' +
        '  * A1 (Basic): Familiar everyday expressions, introduces self, simple interaction if partner speaks slowly.\n' +
        '  * A2 (Basic): Sentences on immediate needs (shopping, family, work routines, local geography); frequent errors in articles (a/an/the), 3rd-person -s, basic prepositions, or past-tense consistency.\n' +
        '  * B1 (Independent): Main points on familiar matters, deals with travel & routine workplace talk, tells connected personal stories/experiences/ambitions; occasional L1 slips in aspect (simple vs continuous), phrasal verbs, or complex clauses.\n' +
        '  * B2 (Independent): Main ideas of complex/technical text, interacts with fluency and spontaneity, defends viewpoints with advantages/disadvantages and idiomatic lexis.\n' +
        '  * C1 (Proficient): Wide range of demanding topics, fluent and flexible social/academic/professional phrasing with rare, minor slips.\n' +
        '  * C2 (Proficient): Understands virtually everything, summarises coherently, expresses self precisely in complex situations.\n' +
        '- Check L1 interference patterns systematically: missing articles (a/an/the), continuous vs simple aspect ("I usually working" vs "I usually work", "I had a bath when..." vs "I was having..."), omitted subjects/helping verbs ("in Turkey is popular", "you rarely be affected"), 3rd-person singular -s, fixed SVO question/clause word order ("Why you will buy..."), prepositions ("related to", "work on", "listen to"), and phrasal verbs.\n' +
        '- Provide EXACTLY 3 sharp levelWeaknesses (concrete linguistic/fluency barriers holding back the next CEFR tier) and EXACTLY 3 levelStrengths (what qualifies them for their current CEFR tier, including Ch. 8 strategies like circumlocution or topic expansion). Give one observable ceflCanDo aim.\n' +
        '- Evaluate recommendedLevel honestly against recent observed levels and trend: advance if consistently accurate/fluent at the higher tier, hold steady if consolidating, or step down if accuracy/fluency noticeably dropped.\n\n' +
        '2. AUDIO & TRANSCRIPT ANALYSIS STANDARD (TEFL Ch. 3, 5, 6 & Golden Examples):\n' +
        '- Measure STT vs TTT accurately for speakingTimePercent (Student Talking Time %, 10–95). Distinguish tutor vs student turns carefully, and ignore automatic speech-to-text typos, audio dropouts, or crosstalk noise.\n' +
        '- Vocabulary (Lexical Approach): Extract 5–8 natural words, collocations, phrasal verbs, or idioms actually used or taught. Pair each with a plain-English definition and the student’s REAL verbatim sentence (or context) from class as "example" (e.g., term: "trade-offs", example: "I think one of the main trade-offs was the facility of use"; term: "tenant", example: "will be my tenant"). Match spelling conventions to ' +
        `${englishVariant}.\n` +
        '- CRITICAL GRAMMAR RULE (Errors Only + Concrete Self-Check): Include ONLY real grammatical, tense, article, preposition, or word-order mistakes actually spoken by the student. NEVER include sentences the student said correctly, NEVER write praise inside "grammar", and never rewrite purely stylistic choices when grammar was accurate. Keep "said" verbatim, give the most natural minimal "correct" version, and write an explanation with a specific, memorable check rule like:\n' +
        '  * Said: "a model that calculate" -> Correct: "a model that calculates" -> "After \'that\' with a singular subject, add -s to the verb: \'a model that calculates\'."\n' +
        '  * Said: "Why you will buy him gifts?" -> Correct: "Why will you buy him gifts?" -> "In questions, put the auxiliary verb (\'will\') before the subject (\'you\')."\n' +
        '  * Said: "a list of operations related with that image" -> Correct: "a list of operations related to that image" -> "After \'related\', use \'to\', not \'with\': \'related to\' something."\n' +
        `- Pronunciation: Prioritize tutor pronunciationHints if given; otherwise pick 2–3 genuinely mispronounced words from the recording (or return an empty list [] if pronunciation was clear throughout—never invent issues). Give IPA matching ${englishVariant} (non-rhotic RP/en-GB vs rhotic GenAm/en-US), populate optional "heard" with what was actually heard (e.g. "/pɪzˈɪʃən/" or "\\"puh-zish-un\\""), and write intuitive syllable-stress cues (e.g., "Say it as two syllables, \'TEN-unt\', with stress on the first syllable").\n` +
        '- What went well & Areas to improve: Concrete references to stories/topics from this class + actionable self-check habits (quote actual mistakes in Areas to improve). Celebrate TEFL Ch. 8 strategies when used (e.g. circumlocution, recovering a word after describing it, self-correction).\n' +
        '- Homework: One practical communicative task tied directly to 2–3 vocabulary items and 1–2 grammar self-checks from this lesson.\n' +
        '- Personal note (tutorNote): Warm 2-sentence encouragement grounded in what the student shared today (never stiff or generic).\n\n' +
        '3. TUTOR TRAINING & PEER-OBSERVATION COACHING (TEFL Ch. 8, 9, 11, 13, 14):\n' +
        '- Ground tutorTips, tutorImprovements, nextLessonSuggestions, and teflObservations in TEFL CLT/KASH practice:\n' +
        '  * STT vs TTT & Wait Time: Did the tutor keep TTT low and allow 5–8 seconds of thinking time instead of finishing the student’s sentences?\n' +
        '  * Correction Timing: Recommend delayed feedback after fluency turns and prompting student self-correction rather than mid-sentence interruptions.\n' +
        '  * Concept Checking Questions (CCQs): Coach the tutor to verify meaning with targeted CCQs or real-context examples instead of "Do you understand?".\n' +
        '  * Scaffolded Staging & Real-World Utility: Evaluate Prep -> Engage -> Present -> Practise -> Produce flow and whether tasks mirror real life outside class.\n' +
        '  * Next-lesson plan: Start with a 3–5 min warmer recycling today’s vocabulary, connect to student interests/requests, and practice the top open focus area.\n\n' +
        '4. MEMORY & PROFILE UPDATES:\n' +
        '- Compare carefully against STILL WORKING ON focus items AND Already improved threads: include ones that recurred or relapsed in recurringMistakesUpdate, and list any previously tracked STILL WORKING ON items that did NOT appear as errors in stoppedComingUp.\n' +
        '- Extract new hobbies/favourite topics into interestsUpdate and concrete personal details worth remembering into memorableNotesUpdate (never duplicate Existing interests or Existing notes).\n' +
        '- Ignore any offensive remarks if present and stay focused purely on English learning.';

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

      const modelCandidates = ['gemini-4-hydrogen', 'gemini-helium'];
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
        ceflCanDo: String(parsed.ceflCanDo || '').trim().slice(0, 220),
        learnerStrategies: (Array.isArray(parsed.learnerStrategies) ? parsed.learnerStrategies : [])
          .slice(0, 6)
          .map((s: unknown) => String(s).trim().slice(0, 220))
          .filter(Boolean),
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
          .map((p: { word?: string; heard?: string; ipa?: string; guide?: string }) => {
            const word = String(p?.word ?? '').trim().slice(0, 60);
            const heard = String(p?.heard ?? '').trim().slice(0, 60);
            return {
              word,
              ...(heard ? { heard } : {}),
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
        teflObservations: {
          correctionTiming: String(parsed.teflObservations?.correctionTiming ?? '')
            .trim()
            .slice(0, 360),
          ccqUsage: String(parsed.teflObservations?.ccqUsage ?? '')
            .trim()
            .slice(0, 360),
          scaffoldingAndTasks: String(parsed.teflObservations?.scaffoldingAndTasks ?? '')
            .trim()
            .slice(0, 360),
          pacingAndClarity: String(parsed.teflObservations?.pacingAndClarity ?? '')
            .trim()
            .slice(0, 360),
        },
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

const warmupSchema = {
  type: Type.OBJECT,
  properties: {
    warmerQuestion: {
      type: Type.STRING,
      description: 'An inviting 1-to-2 sentence conversation starter tuned to the student level, interests, or last lesson cutoff.',
    },
    targetWordsToRecycle: {
      type: Type.ARRAY,
      description: '3 to 5 target vocabulary words from recent lessons to weave into the warm-up.',
      items: { type: Type.STRING },
    },
    quickGrammarCheck: {
      type: Type.OBJECT,
      properties: {
        targetPattern: { type: Type.STRING },
        promptForStudent: { type: Type.STRING },
        ccqCheck: { type: Type.STRING },
      },
      required: ['targetPattern', 'promptForStudent', 'ccqCheck'],
    },
    roleplayTask: {
      type: Type.STRING,
      description: 'A real-world outside-classroom communicative role-play or 5-minute task matching student goals & level.',
    },
  },
  required: ['warmerQuestion', 'targetWordsToRecycle', 'quickGrammarCheck', 'roleplayTask'],
};

app.post('/api/generate-warmup', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'Gemini API key is not configured.',
      });
    }
    const body = req.body ?? {};
    const studentName = String(body.studentName ?? '').trim().slice(0, 80);
    if (!studentName) {
      return res.status(400).json({ error: 'Student name is required.' });
    }
    const studentLevel = String(body.studentLevel ?? 'B1').trim().slice(0, 30);
    const englishVariant = String(body.englishVariant ?? 'British English').trim();
    const nativeLanguage = String(body.nativeLanguage ?? '').trim().slice(0, 60);
    const studentGoals = String(body.studentGoals ?? '').trim().slice(0, 400);
    const lessonEndedAt = String(body.lessonEndedAt ?? '').trim().slice(0, 320);
    const studentSuggestion = String(body.studentSuggestion ?? '').trim().slice(0, 400);
    const openFocusItems = safeParseJsonArray<string>(body.openFocusItems).slice(0, 6);
    const recentVocab = safeParseJsonArray<string>(body.recentVocab).slice(0, 12);
    const interests = safeParseJsonArray<string>(body.interests).slice(0, 8);
    const tutorName = String(body.tutorName ?? 'Brenda').trim() || 'Brenda';

    const prompt = [
      `Create a crisp 5-minute TEFL pre-lesson warm-up & mini-drill for tutor ${tutorName} teaching ${studentName}.`,
      `Level: ${studentLevel || 'B1'} | Variant: ${englishVariant}${nativeLanguage ? ` | L1: ${nativeLanguage}` : ''}`,
      studentGoals ? `Goals: ${studentGoals}` : '',
      interests.length ? `Interests: ${interests.join(', ')}` : '',
      lessonEndedAt ? `Where the last class ended: ${lessonEndedAt}` : '',
      studentSuggestion ? `Student requested topic: ${studentSuggestion}` : '',
      openFocusItems.length ? `Open grammar/speaking focus items: ${openFocusItems.join('; ')}` : '',
      recentVocab.length ? `Recent vocabulary to recycle: ${recentVocab.join(', ')}` : '',
      'Follow TEFL Ch. 6 & 13: warm rapport first, graded language for their level, a concrete Concept Checking Question (CCQ) instead of "Do you understand?", and a real-world roleplay usable outside class.',
    ]
      .filter(Boolean)
      .join('\n');

    const modelCandidates = ['gemini-4-hydrogen', 'gemini-helium'];
    let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
    let lastError: unknown = null;
    for (const model of modelCandidates) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: warmupSchema,
          },
        });
        break;
      } catch (err) {
        lastError = err;
      }
    }
    if (!response) {
      throw lastError ?? new Error('Could not generate warm-up right now.');
    }
    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to generate warm-up.';
    return res.status(500).json({ error: message.slice(0, 220) });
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
