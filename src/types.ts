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
  heard?: string;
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
  levelWeaknesses: string[];
  levelStrengths: string[];
  levelStatusNote: string;
  interests: string[];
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

export interface TeflObservations {
  correctionTiming: string;
  ccqUsage: string;
  scaffoldingAndTasks: string;
  pacingAndClarity: string;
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
  ceflCanDo?: string;
  learnerStrategies?: string[];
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
  teflObservations?: TeflObservations;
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
  ceflCanDo: string;
  learnerStrategies: string[];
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
  teflObservations: TeflObservations;
  recurringMistakesUpdate: string[];
  stoppedComingUp: string[];
  levelWeaknesses: string[];
  levelStrengths: string[];
  recommendedLevel: string;
  levelChangeReason: string;
  interestsUpdate: string[];
  memorableNotesUpdate: string[];
}

export type ForumCategory = 'connect' | 'materials' | 'question' | 'wins';
export type ForumAuthorRole = 'student' | 'tutor';

export interface ForumActor {
  role: ForumAuthorRole;
  studentId: string;
  name: string;
  badgeId?: string;
}

export interface ForumPostRecord {
  id: string;
  authorStudentId: string;
  authorName: string;
  authorRole: ForumAuthorRole;
  category: ForumCategory;
  title: string;
  body: string;
  resourceUrl: string;
  resourceLabel: string;
  commentCount: number;
  createdAtMs: number;
  createdAtLabel: string;
}

export interface ForumCommentRecord {
  id: string;
  postId: string;
  authorStudentId: string;
  authorName: string;
  authorRole: ForumAuthorRole;
  body: string;
  createdAtMs: number;
  createdAtLabel: string;
}

export interface ForumReportRecord {
  id: string;
  postId: string;
  postTitle: string;
  postAuthorName: string;
  postExcerpt: string;
  reason: string;
  reporterStudentId: string;
  reporterName: string;
  createdAtMs: number;
  createdAtLabel: string;
}
