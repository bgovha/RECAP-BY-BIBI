export interface VocabularyItem {
  term: string;
  definition: string;
  example: string;
}

export interface GrammarItem {
  said: string;
  correct: string;
  explanation: string;
}

export interface PronunciationItem {
  word: string;
  ipa: string;
  guide: string;
  googleQuery: string;
}

export interface FocusItem {
  text: string;
  lessonsCount: number;
  status: 'open' | 'resolved';
}

export type StudentStatus = 'active' | 'inactive';
export type StudentTrend = 'Progressing' | 'Holding steady' | 'Needs focus';
export type LessonStatus = 'draft' | 'confirmed' | 'sent';
export type EnglishVariant = 'British English' | 'American English';

export interface StudentRecord {
  id: string;
  ownerId: string;
  name: string;
  level: string;
  goals: string;
  learningLanguage: string;
  nativeLanguage: string;
  englishVariant: EnglishVariant;
  hourlyRate: string;
  email: string;
  emailLower: string;
  accessCodeHash: string;
  accessCodeHint: string;
  studentSuggestion: string;
  studentSuggestionUpdatedAt: string;
  notes: string;
  status: StudentStatus;
  trend: StudentTrend;
  vocabBankCount: number;
  focusItems: FocusItem[];
  recurringMistakes: string[];
  lessonCount: number;
  lastSpeakingTime: number;
  lastLessonDate: string;
}

export interface LessonNoteRecord {
  id: string;
  ownerId: string;
  studentId: string;
  lessonNumber: number;
  status: LessonStatus;
  title: string;
  date: string;
  isoDate: string;
  sourceType: 'audio' | 'text';
  observedLevel: string;
  lessonEndedAt: string;
  speakingTimePercent: number;
  lessonLength: string;
  newWordsCount: number;
  vocabulary: VocabularyItem[];
  grammar: GrammarItem[];
  pronunciation: PronunciationItem[];
  whatWentWell: string[];
  areasToImprove: string[];
  homework: string;
  tutorNote: string;
  tutorTips: string[];
  tutorImprovements: string[];
  nextLessonSuggestions: string[];
}

export interface LessonWithStudent extends LessonNoteRecord {
  studentName: string;
  studentLevel: string;
}

export interface AnalyzedLessonResponse {
  title: string;
  date: string;
  isoDate: string;
  sourceType: 'audio' | 'text';
  observedLevel: string;
  trend: StudentTrend;
  lessonEndedAt: string;
  speakingTimePercent: number;
  lessonLength: string;
  newWordsCount: number;
  vocabulary: VocabularyItem[];
  grammar: GrammarItem[];
  pronunciation: PronunciationItem[];
  whatWentWell: string[];
  areasToImprove: string[];
  homework: string;
  tutorNote: string;
  tutorTips: string[];
  tutorImprovements: string[];
  nextLessonSuggestions: string[];
  recurringMistakesUpdate: string[];
  stoppedComingUp: string[];
}
