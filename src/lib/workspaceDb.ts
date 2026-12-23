import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  deriveForumBadgeId,
  generateAccessCode,
  hashAccessCode,
  makeAccessCodeHint,
} from './accessCode';
import type {
  AnalyzedLessonResponse,
  EnglishVariant,
  FocusItem,
  LessonNoteRecord,
  LessonStatus,
  LessonWithStudent,
  PronunciationItem,
  StudentRecord,
  StudentStatus,
  StudentTrend,
  TeflObservations,
  VocabularyItem,
  GrammarItem,
} from '../types';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in with Google to save and load your students.');
  }
  return uid;
}

function normalizeFocusItems(raw: unknown, fallbackMistakes: string[]): FocusItem[] {
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as { text?: unknown; lessonsCount?: unknown; status?: unknown };
        const text = String(rec.text ?? '').trim().slice(0, 120);
        if (!text) return null;
        return {
          text,
          lessonsCount: Math.max(1, Math.min(999, Math.round(Number(rec.lessonsCount) || 1))),
          status: rec.status === 'resolved' ? 'resolved' : 'open',
        } satisfies FocusItem;
      })
      .filter((x): x is FocusItem => x !== null)
      .slice(0, 30);
  }
  return fallbackMistakes.slice(0, 15).map((text) => ({
    text: text.slice(0, 120),
    lessonsCount: 1,
    status: 'open' as const,
  }));
}

function mapStudentDoc(id: string, data: Record<string, unknown>, uid: string): StudentRecord {
  const recurringMistakes = Array.isArray(data.recurringMistakes)
    ? data.recurringMistakes.map(String)
    : [];
  const rawVariant = String(data.englishVariant ?? 'British English');
  const englishVariant: EnglishVariant =
    rawVariant === 'American English' ? 'American English' : 'British English';
  const rawStatus = String(data.status ?? 'active');
  const status: StudentStatus = rawStatus === 'inactive' ? 'inactive' : 'active';
  const rawTrend = String(data.trend ?? 'Progressing');
  const trend: StudentTrend =
    rawTrend === 'Holding steady' || rawTrend === 'Needs focus' ? rawTrend : 'Progressing';

  return {
    id,
    ownerId: String(data.ownerId ?? uid),
    name: String(data.name ?? 'Unnamed Student'),
    level: String(data.level ?? ''),
    levelWeaknesses: Array.isArray(data.levelWeaknesses)
      ? data.levelWeaknesses.map(String).filter(Boolean).slice(0, 3)
      : [],
    levelStrengths: Array.isArray(data.levelStrengths)
      ? data.levelStrengths.map(String).filter(Boolean).slice(0, 3)
      : [],
    levelStatusNote: String(data.levelStatusNote ?? ''),
    interests: Array.isArray(data.interests)
      ? data.interests.map(String).filter(Boolean).slice(0, 15)
      : [],
    goals: String(data.goals ?? ''),
    learningLanguage: String(data.learningLanguage ?? 'English'),
    nativeLanguage: String(data.nativeLanguage ?? ''),
    englishVariant,
    hourlyRate: String(data.hourlyRate ?? ''),
    email: String(data.email ?? ''),
    emailLower: String(data.emailLower ?? String(data.email ?? '').trim().toLowerCase()),
    accessCodeHash: String(data.accessCodeHash ?? ''),
    accessCodeHint: String(data.accessCodeHint ?? ''),
    studentSuggestion: String(data.studentSuggestion ?? ''),
    studentSuggestionUpdatedAt: String(data.studentSuggestionUpdatedAt ?? ''),
    notes: String(data.notes ?? ''),
    status,
    trend,
    vocabBankCount: Number(data.vocabBankCount ?? 0),
    focusItems: normalizeFocusItems(data.focusItems, recurringMistakes),
    recurringMistakes,
    lessonCount: Number(data.lessonCount ?? 0),
    lastSpeakingTime: Number(data.lastSpeakingTime ?? 0),
    lastLessonDate: String(data.lastLessonDate ?? ''),
  };
}

function mapLessonDoc(
  id: string,
  data: Record<string, unknown>,
  studentId: string,
  uid: string,
  fallbackNumber: number,
): LessonNoteRecord {
  const rawStatus = String(data.status ?? 'draft');
  const status: LessonStatus =
    rawStatus === 'confirmed' || rawStatus === 'sent' ? rawStatus : 'draft';
  const dateStr = String(data.date ?? '');
  const rawIso = String(data.isoDate ?? '');
  const isoDate =
    rawIso ||
    (() => {
      const parsed = new Date(dateStr);
      return Number.isNaN(parsed.getTime()) ? '' : parsed.toISOString().slice(0, 10);
    })();
  return {
    id,
    ownerId: String(data.ownerId ?? uid),
    studentId: String(data.studentId ?? studentId),
    lessonNumber: Number(data.lessonNumber ?? fallbackNumber),
    status,
    title: String(data.title ?? 'Lesson Notes'),
    date: dateStr,
    isoDate,
    sourceType: data.sourceType === 'audio' ? 'audio' : 'text',
    observedLevel: String(data.observedLevel ?? ''),
    ceflCanDo: typeof data.ceflCanDo === 'string' ? data.ceflCanDo : '',
    learnerStrategies: Array.isArray(data.learnerStrategies)
      ? data.learnerStrategies.map(String).filter(Boolean).slice(0, 8)
      : [],
    lessonEndedAt: String(data.lessonEndedAt ?? ''),
    speakingTimePercent: Number(data.speakingTimePercent ?? 50),
    lessonLength: String(data.lessonLength ?? '50 min'),
    newWordsCount: Number(data.newWordsCount ?? 0),
    vocabulary: Array.isArray(data.vocabulary) ? data.vocabulary : [],
    grammar: Array.isArray(data.grammar) ? data.grammar : [],
    pronunciation: Array.isArray(data.pronunciation)
      ? data.pronunciation.map((p: Record<string, unknown>) => ({
          word: String(p?.word ?? ''),
          ...(typeof p?.heard === 'string' && p.heard.trim() ? { heard: p.heard.trim() } : {}),
          ipa: String(p?.ipa ?? ''),
          guide: String(p?.guide ?? ''),
          googleQuery: String(p?.googleQuery ?? `how to pronounce ${String(p?.word ?? '')}`),
        }))
      : [],
    whatWentWell: Array.isArray(data.whatWentWell) ? data.whatWentWell.map(String) : [],
    areasToImprove: Array.isArray(data.areasToImprove) ? data.areasToImprove.map(String) : [],
    homework: String(data.homework ?? ''),
    tutorNote: String(data.tutorNote ?? ''),
    tutorTips: Array.isArray(data.tutorTips) ? data.tutorTips.map(String) : [],
    tutorImprovements: Array.isArray(data.tutorImprovements)
      ? data.tutorImprovements.map(String)
      : [],
    nextLessonSuggestions: Array.isArray(data.nextLessonSuggestions)
      ? data.nextLessonSuggestions.map(String)
      : [],
    teflObservations:
      data.teflObservations && typeof data.teflObservations === 'object'
        ? {
            correctionTiming: String(
              (data.teflObservations as Record<string, unknown>).correctionTiming ?? '',
            ),
            ccqUsage: String((data.teflObservations as Record<string, unknown>).ccqUsage ?? ''),
            scaffoldingAndTasks: String(
              (data.teflObservations as Record<string, unknown>).scaffoldingAndTasks ?? '',
            ),
            pacingAndClarity: String(
              (data.teflObservations as Record<string, unknown>).pacingAndClarity ?? '',
            ),
          }
        : undefined,
  };
}

export async function fetchStudents(): Promise<StudentRecord[]> {
  const uid = requireUid();
  const path = 'students';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapStudentDoc(d.id, d.data(), uid))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateStudentInput {
  name: string;
  level: string;
  goals: string;
  learningLanguage?: string;
  nativeLanguage?: string;
  englishVariant?: EnglishVariant;
  hourlyRate?: string;
  email?: string;
  notes?: string;
}

export async function createStudent(input: CreateStudentInput): Promise<StudentRecord> {
  const uid = requireUid();
  const path = 'students';
  const payload = {
    ownerId: uid,
    name: input.name.trim().slice(0, 80),
    level: input.level.trim().slice(0, 40),
    levelWeaknesses: [] as string[],
    levelStrengths: [] as string[],
    levelStatusNote: '',
    interests: [] as string[],
    goals: input.goals.trim().slice(0, 500),
    learningLanguage: (input.learningLanguage?.trim() || 'English').slice(0, 40),
    nativeLanguage: (input.nativeLanguage?.trim() || '').slice(0, 60),
    englishVariant: input.englishVariant || 'British English',
    hourlyRate: (input.hourlyRate?.trim() || '').slice(0, 30),
    email: (input.email?.trim() || '').slice(0, 120),
    emailLower: (input.email?.trim().toLowerCase() || '').slice(0, 120),
    accessCodeHash: '',
    accessCodeHint: '',
    studentSuggestion: '',
    studentSuggestionUpdatedAt: '',
    notes: (input.notes?.trim() || '').slice(0, 2000),
    status: 'active' as StudentStatus,
    trend: 'Progressing' as StudentTrend,
    vocabBankCount: 0,
    focusItems: [] as FocusItem[],
    recurringMistakes: [] as string[],
    lessonCount: 0,
    lastSpeakingTime: 0,
    lastLessonDate: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(db, path), payload);
    return mapStudentDoc(ref.id, payload, uid);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudentProfile(
  studentId: string,
  updates: Partial<{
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
    notes: string;
    status: StudentStatus;
    trend: StudentTrend;
    focusItems: FocusItem[];
    recurringMistakes: string[];
  }>,
): Promise<void> {
  requireUid();
  const path = `students/${studentId}`;
  const cleanUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.name !== undefined) cleanUpdates.name = updates.name.trim().slice(0, 80);
  if (updates.level !== undefined) cleanUpdates.level = updates.level.trim().slice(0, 40);
  if (updates.levelWeaknesses !== undefined) {
    cleanUpdates.levelWeaknesses = updates.levelWeaknesses
      .map((s) => s.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 3);
  }
  if (updates.levelStrengths !== undefined) {
    cleanUpdates.levelStrengths = updates.levelStrengths
      .map((s) => s.trim().slice(0, 140))
      .filter(Boolean)
      .slice(0, 3);
  }
  if (updates.levelStatusNote !== undefined) {
    cleanUpdates.levelStatusNote = updates.levelStatusNote.trim().slice(0, 160);
  }
  if (updates.interests !== undefined) {
    cleanUpdates.interests = updates.interests
      .map((s) => s.trim().slice(0, 50))
      .filter(Boolean)
      .slice(0, 15);
  }
  if (updates.goals !== undefined) cleanUpdates.goals = updates.goals.trim().slice(0, 500);
  if (updates.learningLanguage !== undefined) {
    cleanUpdates.learningLanguage = updates.learningLanguage.trim().slice(0, 40);
  }
  if (updates.nativeLanguage !== undefined) {
    cleanUpdates.nativeLanguage = updates.nativeLanguage.trim().slice(0, 60);
  }
  if (updates.englishVariant !== undefined) cleanUpdates.englishVariant = updates.englishVariant;
  if (updates.hourlyRate !== undefined) {
    cleanUpdates.hourlyRate = updates.hourlyRate.trim().slice(0, 30);
  }
  if (updates.email !== undefined) {
    const cleanEmail = updates.email.trim().slice(0, 120);
    cleanUpdates.email = cleanEmail;
    cleanUpdates.emailLower = cleanEmail.toLowerCase();
  }
  if (updates.notes !== undefined) cleanUpdates.notes = updates.notes.slice(0, 2000);
  if (updates.status !== undefined) cleanUpdates.status = updates.status;
  if (updates.trend !== undefined) cleanUpdates.trend = updates.trend;
  if (updates.focusItems !== undefined) {
    const bounded = updates.focusItems.slice(0, 30);
    cleanUpdates.focusItems = bounded;
    cleanUpdates.recurringMistakes = bounded
      .filter((i) => i.status === 'open')
      .map((i) => i.text)
      .slice(0, 15);
  } else if (updates.recurringMistakes !== undefined) {
    cleanUpdates.recurringMistakes = updates.recurringMistakes.slice(0, 15);
  }

  try {
    await updateDoc(doc(db, 'students', studentId), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeStudent(studentId: string): Promise<void> {
  requireUid();
  const path = `students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchLessonsForStudent(
  studentId: string,
): Promise<LessonNoteRecord[]> {
  const uid = requireUid();
  const path = `students/${studentId}/lessons`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100),
    );
    const snap = await getDocs(q);
    const total = snap.docs.length;
    return snap.docs.map((d, idx) =>
      mapLessonDoc(d.id, d.data(), studentId, uid, Math.max(1, total - idx)),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllLessons(
  students: StudentRecord[],
): Promise<LessonWithStudent[]> {
  if (students.length === 0) return [];
  const results = await Promise.all(
    students.map(async (student) => {
      const lessons = await fetchLessonsForStudent(student.id);
      return lessons.map(
        (lesson) =>
          ({
            ...lesson,
            studentName: student.name,
            studentLevel: student.level,
          }) satisfies LessonWithStudent,
      );
    }),
  );
  return results.flat().sort((a, b) => {
    if (a.isoDate && b.isoDate && a.isoDate !== b.isoDate) {
      return b.isoDate.localeCompare(a.isoDate);
    }
    return b.lessonNumber - a.lessonNumber;
  });
}

function mergeFocusItems(
  existingItems: FocusItem[],
  newMistakes: string[],
  stoppedComingUp: string[],
): FocusItem[] {
  const map = new Map<string, FocusItem>();
  for (const item of existingItems) {
    map.set(item.text.toLowerCase(), { ...item });
  }

  for (const resolvedRaw of stoppedComingUp) {
    const key = resolvedRaw.trim().toLowerCase();
    if (!key) continue;
    for (const [existingKey, item] of map.entries()) {
      if (
        existingKey === key ||
        existingKey.includes(key) ||
        key.includes(existingKey)
      ) {
        map.set(existingKey, { ...item, status: 'resolved' });
      }
    }
  }

  for (const raw of newMistakes) {
    const text = raw.trim().slice(0, 120);
    if (!text) continue;
    const key = text.toLowerCase();
    const exact = map.get(key);
    if (exact) {
      map.set(key, {
        ...exact,
        lessonsCount: exact.lessonsCount + 1,
        status: 'open',
      });
    } else {
      // Check loose substring match so recurring patterns increment nicely
      let matchedKey: string | null = null;
      for (const existingKey of map.keys()) {
        if (existingKey.includes(key) || key.includes(existingKey)) {
          matchedKey = existingKey;
          break;
        }
      }
      if (matchedKey) {
        const matched = map.get(matchedKey)!;
        map.set(matchedKey, {
          ...matched,
          lessonsCount: matched.lessonsCount + 1,
          status: 'open',
        });
      } else {
        map.set(key, { text, lessonsCount: 1, status: 'open' });
      }
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return b.lessonsCount - a.lessonsCount;
    })
    .slice(0, 30);
}

export async function saveLessonForStudent(
  student: StudentRecord,
  analyzed: AnalyzedLessonResponse,
): Promise<{ lesson: LessonNoteRecord; updatedStudent: StudentRecord }> {
  const uid = requireUid();
  const lessonPath = `students/${student.id}/lessons`;
  const newLessonNumber = student.lessonCount + 1;

  const lessonPayload = {
    ownerId: uid,
    studentId: student.id,
    lessonNumber: newLessonNumber,
    status: 'draft' as LessonStatus,
    title: analyzed.title.slice(0, 140),
    date: analyzed.date.slice(0, 40),
    isoDate: (analyzed.isoDate || new Date().toISOString().slice(0, 10)).slice(0, 20),
    sourceType: (analyzed.sourceType === 'audio' ? 'audio' : 'text') as 'audio' | 'text',
    observedLevel: (analyzed.observedLevel || student.level || '').slice(0, 30),
    ceflCanDo: String(analyzed.ceflCanDo || '').trim().slice(0, 240),
    learnerStrategies: (Array.isArray(analyzed.learnerStrategies)
      ? analyzed.learnerStrategies
      : []
    )
      .map((s) => String(s).trim().slice(0, 220))
      .filter(Boolean)
      .slice(0, 8),
    lessonEndedAt: (analyzed.lessonEndedAt || '').slice(0, 400),
    speakingTimePercent: Math.max(0, Math.min(100, Math.round(analyzed.speakingTimePercent))),
    lessonLength: analyzed.lessonLength.slice(0, 30),
    newWordsCount: Math.min(50, analyzed.vocabulary.length),
    vocabulary: analyzed.vocabulary.slice(0, 20),
    grammar: analyzed.grammar.slice(0, 20),
    pronunciation: analyzed.pronunciation.slice(0, 15),
    whatWentWell: analyzed.whatWentWell.slice(0, 10),
    areasToImprove: analyzed.areasToImprove.slice(0, 10),
    homework: analyzed.homework.slice(0, 2000),
    tutorNote: analyzed.tutorNote.slice(0, 2000),
    tutorTips: analyzed.tutorTips.slice(0, 10),
    tutorImprovements: analyzed.tutorImprovements.slice(0, 10),
    nextLessonSuggestions: analyzed.nextLessonSuggestions.slice(0, 10),
    teflObservations: {
      correctionTiming: String(analyzed.teflObservations?.correctionTiming ?? '')
        .trim()
        .slice(0, 360),
      ccqUsage: String(analyzed.teflObservations?.ccqUsage ?? '').trim().slice(0, 360),
      scaffoldingAndTasks: String(analyzed.teflObservations?.scaffoldingAndTasks ?? '')
        .trim()
        .slice(0, 360),
      pacingAndClarity: String(analyzed.teflObservations?.pacingAndClarity ?? '')
        .trim()
        .slice(0, 360),
    } satisfies TeflObservations,
    createdAt: serverTimestamp(),
  };

  let createdLessonId = '';
  try {
    const ref = await addDoc(collection(db, lessonPath), lessonPayload);
    createdLessonId = ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, lessonPath);
  }

  const mergedFocusItems = mergeFocusItems(
    student.focusItems,
    analyzed.recurringMistakesUpdate,
    analyzed.stoppedComingUp || [],
  );
  const openMistakes = mergedFocusItems
    .filter((i) => i.status === 'open')
    .map((i) => i.text)
    .slice(0, 15);
  const newVocabBankCount = student.vocabBankCount + lessonPayload.newWordsCount;
  const previousLevel = student.level.trim();
  const candidateLevel = (analyzed.recommendedLevel || lessonPayload.observedLevel || previousLevel)
    .trim()
    .slice(0, 40);
  const isThreeLessonReview = newLessonNumber % 3 === 0;
  let newLevel = previousLevel || candidateLevel;
  let newLevelStatusNote = student.levelStatusNote || '';

  if (isThreeLessonReview && candidateLevel) {
    newLevel = candidateLevel;
    const reasonSuffix = analyzed.levelChangeReason
      ? ` — ${analyzed.levelChangeReason.trim()}`
      : '';
    if (previousLevel && previousLevel.toUpperCase() !== candidateLevel.toUpperCase()) {
      newLevelStatusNote = `Updated ${previousLevel} → ${candidateLevel} after Lesson ${newLessonNumber}${reasonSuffix}`.slice(
        0,
        160,
      );
    } else {
      newLevelStatusNote = `Reviewed after Lesson ${newLessonNumber}: holding ${candidateLevel}${reasonSuffix}`.slice(
        0,
        160,
      );
    }
  }

  const nextLevelWeaknesses =
    Array.isArray(analyzed.levelWeaknesses) && analyzed.levelWeaknesses.length > 0
      ? analyzed.levelWeaknesses.map((s) => s.trim().slice(0, 120)).filter(Boolean).slice(0, 3)
      : student.levelWeaknesses.slice(0, 3);
  const nextLevelStrengths =
    Array.isArray(analyzed.levelStrengths) && analyzed.levelStrengths.length > 0
      ? analyzed.levelStrengths.map((s) => s.trim().slice(0, 140)).filter(Boolean).slice(0, 3)
      : student.levelStrengths.slice(0, 3);

  // Merge newly discovered interests (case-insensitive dedupe, max 15)
  const interestSeen = new Set<string>();
  const mergedInterests: string[] = [];
  for (const raw of [...student.interests, ...(analyzed.interestsUpdate || [])]) {
    const clean = String(raw ?? '').trim().slice(0, 50);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (interestSeen.has(key)) continue;
    interestSeen.add(key);
    mergedInterests.push(clean);
    if (mergedInterests.length >= 15) break;
  }

  // Append newly discovered memorable facts to private tutor notes (avoid duplicates)
  let updatedNotes = student.notes || '';
  const notesLower = updatedNotes.toLowerCase();
  const freshNotes = (analyzed.memorableNotesUpdate || [])
    .map((n) => String(n ?? '').trim().slice(0, 180))
    .filter((n) => n && !notesLower.includes(n.toLowerCase()));
  if (freshNotes.length > 0) {
    const lines = freshNotes.map((n) => `• ${n}`).join('\n');
    const combined = updatedNotes.trim() ? `${updatedNotes.trim()}\n${lines}` : lines;
    updatedNotes = combined.slice(0, 2000);
  }

  const newTrend: StudentTrend = analyzed.trend || student.trend || 'Progressing';

  const studentUpdates = {
    level: newLevel,
    levelWeaknesses: nextLevelWeaknesses,
    levelStrengths: nextLevelStrengths,
    levelStatusNote: newLevelStatusNote,
    interests: mergedInterests,
    notes: updatedNotes,
    trend: newTrend,
    vocabBankCount: newVocabBankCount,
    focusItems: mergedFocusItems,
    recurringMistakes: openMistakes,
    lessonCount: newLessonNumber,
    lastSpeakingTime: lessonPayload.speakingTimePercent,
    lastLessonDate: lessonPayload.date,
    updatedAt: serverTimestamp(),
  };

  const studentPath = `students/${student.id}`;
  try {
    await updateDoc(doc(db, 'students', student.id), studentUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, studentPath);
  }

  return {
    lesson: {
      id: createdLessonId,
      ownerId: uid,
      studentId: student.id,
      lessonNumber: newLessonNumber,
      status: 'draft',
      title: lessonPayload.title,
      date: lessonPayload.date,
      isoDate: lessonPayload.isoDate,
      sourceType: lessonPayload.sourceType,
      observedLevel: lessonPayload.observedLevel,
      ceflCanDo: lessonPayload.ceflCanDo,
      learnerStrategies: lessonPayload.learnerStrategies,
      lessonEndedAt: lessonPayload.lessonEndedAt,
      speakingTimePercent: lessonPayload.speakingTimePercent,
      lessonLength: lessonPayload.lessonLength,
      newWordsCount: lessonPayload.newWordsCount,
      vocabulary: lessonPayload.vocabulary,
      grammar: lessonPayload.grammar,
      pronunciation: lessonPayload.pronunciation,
      whatWentWell: lessonPayload.whatWentWell,
      areasToImprove: lessonPayload.areasToImprove,
      homework: lessonPayload.homework,
      tutorNote: lessonPayload.tutorNote,
      tutorTips: lessonPayload.tutorTips,
      tutorImprovements: lessonPayload.tutorImprovements,
      nextLessonSuggestions: lessonPayload.nextLessonSuggestions,
      teflObservations: lessonPayload.teflObservations,
    },
    updatedStudent: {
      ...student,
      level: newLevel,
      levelWeaknesses: nextLevelWeaknesses,
      levelStrengths: nextLevelStrengths,
      levelStatusNote: newLevelStatusNote,
      interests: mergedInterests,
      notes: updatedNotes,
      trend: newTrend,
      vocabBankCount: newVocabBankCount,
      focusItems: mergedFocusItems,
      recurringMistakes: openMistakes,
      lessonCount: newLessonNumber,
      lastSpeakingTime: lessonPayload.speakingTimePercent,
      lastLessonDate: lessonPayload.date,
    },
  };
}

export async function updateLessonStatus(
  studentId: string,
  lessonId: string,
  status: LessonStatus,
): Promise<void> {
  requireUid();
  const path = `students/${studentId}/lessons/${lessonId}`;
  try {
    await updateDoc(doc(db, 'students', studentId, 'lessons', lessonId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameLesson(
  studentId: string,
  lessonId: string,
  title: string,
): Promise<void> {
  requireUid();
  const path = `students/${studentId}/lessons/${lessonId}`;
  try {
    await updateDoc(doc(db, 'students', studentId, 'lessons', lessonId), {
      title: title.trim().slice(0, 140),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface EditableLessonUpdates {
  title?: string;
  lessonLength?: string;
  speakingTimePercent?: number;
  ceflCanDo?: string;
  vocabulary?: VocabularyItem[];
  grammar?: GrammarItem[];
  pronunciation?: PronunciationItem[];
  whatWentWell?: string[];
  areasToImprove?: string[];
  homework?: string;
  tutorNote?: string;
}

export async function updateLessonContent(
  studentId: string,
  lessonId: string,
  updates: EditableLessonUpdates,
): Promise<Partial<LessonNoteRecord>> {
  requireUid();
  const path = `students/${studentId}/lessons/${lessonId}`;
  const clean: Record<string, unknown> = {};

  if (updates.title !== undefined) {
    clean.title = (updates.title.trim() || 'Lesson Notes').slice(0, 140);
  }
  if (updates.lessonLength !== undefined) {
    clean.lessonLength = (updates.lessonLength.trim() || '50 min').slice(0, 30);
  }
  if (updates.speakingTimePercent !== undefined) {
    clean.speakingTimePercent = Math.max(
      0,
      Math.min(100, Math.round(Number(updates.speakingTimePercent) || 50)),
    );
  }
  if (updates.ceflCanDo !== undefined) {
    clean.ceflCanDo = updates.ceflCanDo.trim().slice(0, 240);
  }
  if (updates.vocabulary !== undefined) {
    const cleanVocab = updates.vocabulary
      .map((v) => ({
        term: String(v.term ?? '').trim().slice(0, 80),
        definition: String(v.definition ?? '').trim().slice(0, 260),
        example: String(v.example ?? '').trim().slice(0, 300),
      }))
      .filter((v) => v.term.length > 0)
      .slice(0, 20);
    clean.vocabulary = cleanVocab;
    clean.newWordsCount = Math.min(50, cleanVocab.length);
  }
  if (updates.grammar !== undefined) {
    clean.grammar = updates.grammar
      .map((g) => ({
        said: String(g.said ?? '').trim().slice(0, 260),
        correct: String(g.correct ?? '').trim().slice(0, 260),
        explanation: String(g.explanation ?? '').trim().slice(0, 300),
      }))
      .filter((g) => g.said.length > 0 && g.correct.length > 0)
      .slice(0, 20);
  }
  if (updates.pronunciation !== undefined) {
    clean.pronunciation = updates.pronunciation
      .map((p) => {
        const word = String(p.word ?? '').trim().slice(0, 60);
        const heard = String(p.heard ?? '').trim().slice(0, 60);
        return {
          word,
          ...(heard ? { heard } : {}),
          ipa: String(p.ipa ?? '').trim().slice(0, 60),
          guide: String(p.guide ?? '').trim().slice(0, 260),
          googleQuery: `how to pronounce ${word}`,
        };
      })
      .filter((p) => p.word.length > 0)
      .slice(0, 15);
  }
  if (updates.whatWentWell !== undefined) {
    clean.whatWentWell = updates.whatWentWell
      .map((s) => String(s).trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 10);
  }
  if (updates.areasToImprove !== undefined) {
    clean.areasToImprove = updates.areasToImprove
      .map((s) => String(s).trim().slice(0, 400))
      .filter(Boolean)
      .slice(0, 10);
  }
  if (updates.homework !== undefined) {
    clean.homework = updates.homework.trim().slice(0, 2000);
  }
  if (updates.tutorNote !== undefined) {
    clean.tutorNote = updates.tutorNote.trim().slice(0, 2000);
  }

  try {
    await updateDoc(doc(db, 'students', studentId, 'lessons', lessonId), clean);
    return clean as Partial<LessonNoteRecord>;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeLesson(
  studentId: string,
  lessonId: string,
): Promise<void> {
  requireUid();
  const path = `students/${studentId}/lessons/${lessonId}`;
  try {
    await deleteDoc(doc(db, 'students', studentId, 'lessons', lessonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchMyStudentProfiles(): Promise<StudentRecord[]> {
  requireUid();
  const email = auth.currentUser?.email?.trim().toLowerCase();
  if (!email) return [];
  const path = 'students';
  try {
    const q = query(collection(db, path), where('emailLower', '==', email), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapStudentDoc(d.id, d.data(), String(d.data().ownerId ?? '')));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchSharedLessonsForStudent(
  studentId: string,
): Promise<LessonNoteRecord[]> {
  const uid = requireUid();
  const path = `students/${studentId}/lessons`;
  try {
    const q = query(
      collection(db, path),
      where('status', 'in', ['confirmed', 'sent']),
      limit(100),
    );
    const snap = await getDocs(q);
    const total = snap.docs.length;
    return snap.docs
      .map((d, idx) =>
        mapLessonDoc(d.id, d.data(), studentId, uid, Math.max(1, total - idx)),
      )
      .sort((a, b) => {
        if (a.isoDate && b.isoDate && a.isoDate !== b.isoDate) {
          return b.isoDate.localeCompare(a.isoDate);
        }
        return b.lessonNumber - a.lessonNumber;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveStudentSuggestion(
  studentId: string,
  suggestion: string,
): Promise<string> {
  requireUid();
  const path = `students/${studentId}`;
  const updatedLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  try {
    await updateDoc(doc(db, 'students', studentId), {
      studentSuggestion: suggestion.trim().slice(0, 1000),
      studentSuggestionUpdatedAt: updatedLabel,
      updatedAt: serverTimestamp(),
    });
    return updatedLabel;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function sanitizeLessonsForPortal(lessons: LessonNoteRecord[]) {
  return lessons
    .filter((l) => l.status === 'confirmed' || l.status === 'sent')
    .slice(0, 100)
    .map((l) => ({
      id: l.id,
      ownerId: '',
      studentId: l.studentId,
      lessonNumber: l.lessonNumber,
      status: l.status,
      title: l.title,
      date: l.date,
      isoDate: l.isoDate,
      sourceType: l.sourceType,
      observedLevel: '',
      ceflCanDo: l.ceflCanDo || '',
      learnerStrategies: [],
      lessonEndedAt: '',
      speakingTimePercent: l.speakingTimePercent,
      lessonLength: l.lessonLength,
      newWordsCount: l.newWordsCount,
      vocabulary: l.vocabulary,
      grammar: l.grammar,
      pronunciation: l.pronunciation,
      whatWentWell: l.whatWentWell,
      areasToImprove: l.areasToImprove,
      homework: l.homework,
      tutorNote: l.tutorNote,
      tutorTips: [],
      tutorImprovements: [],
      nextLessonSuggestions: [],
    }));
}

export async function syncStudentPortalMirror(
  student: StudentRecord,
  lessons: LessonNoteRecord[],
): Promise<string | null> {
  const uid = requireUid();
  if (!student.accessCodeHash) return null;
  const path = `studentPortal/${student.accessCodeHash}`;
  let latestSuggestion = student.studentSuggestion || '';
  let latestSuggestionAt = student.studentSuggestionUpdatedAt || '';

  // Preserve any newer suggestion submitted directly via access code portal
  try {
    const existingSnap = await getDoc(doc(db, 'studentPortal', student.accessCodeHash));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (
        typeof existingData.studentSuggestion === 'string' &&
        existingData.studentSuggestion.trim() &&
        existingData.studentSuggestion !== latestSuggestion
      ) {
        latestSuggestion = existingData.studentSuggestion;
        latestSuggestionAt = String(existingData.studentSuggestionUpdatedAt ?? '');
      }
    }
  } catch {
    // ignore read error if creating fresh
  }

  try {
    await setDoc(doc(db, 'studentPortal', student.accessCodeHash), {
      ownerId: uid,
      studentId: student.id,
      name: student.name.slice(0, 80),
      level: student.level.slice(0, 40),
      levelWeaknesses: student.levelWeaknesses.slice(0, 3),
      levelStrengths: student.levelStrengths.slice(0, 3),
      levelStatusNote: (student.levelStatusNote || '').slice(0, 160),
      englishVariant: student.englishVariant,
      trend: student.trend,
      vocabBankCount: student.vocabBankCount,
      lessonCount: student.lessonCount,
      lastSpeakingTime: student.lastSpeakingTime,
      focusItems: student.focusItems.slice(0, 30),
      lessons: sanitizeLessonsForPortal(lessons),
      studentSuggestion: latestSuggestion.slice(0, 1000),
      studentSuggestionUpdatedAt: latestSuggestionAt.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    const badgeId = await deriveForumBadgeId(student.accessCodeHash);
    await setDoc(doc(db, 'forumMembers', badgeId), {
      ownerId: uid,
      studentId: student.id,
      name: student.name.slice(0, 80),
      active: true,
      updatedAt: serverTimestamp(),
    });
    return latestSuggestion !== student.studentSuggestion ? latestSuggestion : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncForumMembersForTutor(students: StudentRecord[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const withCodes = students.filter((s) => Boolean(s.accessCodeHash));
  if (withCodes.length === 0) return;
  await Promise.all(
    withCodes.map(async (student) => {
      try {
        const badgeId = await deriveForumBadgeId(student.accessCodeHash);
        await setDoc(doc(db, 'forumMembers', badgeId), {
          ownerId: uid,
          studentId: student.id,
          name: student.name.slice(0, 80),
          active: true,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // best-effort backfill
      }
    }),
  );
}

export async function generateStudentAccessCode(
  student: StudentRecord,
  lessons: LessonNoteRecord[],
): Promise<{ plainCode: string; codeHash: string; codeHint: string }> {
  requireUid();
  const plainCode = generateAccessCode();
  const codeHash = await hashAccessCode(plainCode);
  const codeHint = makeAccessCodeHint(plainCode);

  // Remove old portal mirror & forum badge if resetting code
  if (student.accessCodeHash && student.accessCodeHash !== codeHash) {
    try {
      await deleteDoc(doc(db, 'studentPortal', student.accessCodeHash));
    } catch {
      // ignore missing old doc
    }
    try {
      const oldBadgeId = await deriveForumBadgeId(student.accessCodeHash);
      await deleteDoc(doc(db, 'forumMembers', oldBadgeId));
    } catch {
      // ignore missing old badge
    }
  }

  await updateDoc(doc(db, 'students', student.id), {
    accessCodeHash: codeHash,
    accessCodeHint: codeHint,
    updatedAt: serverTimestamp(),
  });

  await syncStudentPortalMirror(
    { ...student, accessCodeHash: codeHash, accessCodeHint: codeHint },
    lessons,
  );

  return { plainCode, codeHash, codeHint };
}

export async function revokeStudentAccessCode(student: StudentRecord): Promise<void> {
  requireUid();
  if (student.accessCodeHash) {
    try {
      await deleteDoc(doc(db, 'studentPortal', student.accessCodeHash));
    } catch {
      // ignore missing doc
    }
    try {
      const oldBadgeId = await deriveForumBadgeId(student.accessCodeHash);
      await deleteDoc(doc(db, 'forumMembers', oldBadgeId));
    } catch {
      // ignore missing badge
    }
  }
  await updateDoc(doc(db, 'students', student.id), {
    accessCodeHash: '',
    accessCodeHint: '',
    updatedAt: serverTimestamp(),
  });
}

export async function fetchPortalSuggestionIfAny(
  codeHash: string,
): Promise<{ suggestion: string; updatedAt: string } | null> {
  if (!codeHash) return null;
  try {
    const snap = await getDoc(doc(db, 'studentPortal', codeHash));
    if (!snap.exists()) return null;
    const data = snap.data();
    const suggestion = String(data.studentSuggestion ?? '').trim();
    if (!suggestion) return null;
    return {
      suggestion,
      updatedAt: String(data.studentSuggestionUpdatedAt ?? ''),
    };
  } catch {
    return null;
  }
}

export async function fetchPortalByAccessCode(
  plainCode: string,
): Promise<{ student: StudentRecord; lessons: LessonNoteRecord[]; codeHash: string } | null> {
  const codeHash = await hashAccessCode(plainCode);
  const snap = await getDoc(doc(db, 'studentPortal', codeHash));
  if (!snap.exists()) return null;
  const data = snap.data();
  const student: StudentRecord = {
    id: String(data.studentId ?? ''),
    ownerId: '',
    name: String(data.name ?? 'Student'),
    level: String(data.level ?? ''),
    levelWeaknesses: Array.isArray(data.levelWeaknesses)
      ? data.levelWeaknesses.map(String).filter(Boolean).slice(0, 3)
      : [],
    levelStrengths: Array.isArray(data.levelStrengths)
      ? data.levelStrengths.map(String).filter(Boolean).slice(0, 3)
      : [],
    levelStatusNote: String(data.levelStatusNote ?? ''),
    interests: [],
    goals: '',
    learningLanguage: 'English',
    nativeLanguage: '',
    englishVariant:
      String(data.englishVariant ?? 'British English') === 'American English'
        ? 'American English'
        : 'British English',
    hourlyRate: '',
    email: '',
    emailLower: '',
    accessCodeHash: '',
    accessCodeHint: '',
    studentSuggestion: String(data.studentSuggestion ?? ''),
    studentSuggestionUpdatedAt: String(data.studentSuggestionUpdatedAt ?? ''),
    notes: '',
    status: 'active',
    trend:
      data.trend === 'Holding steady' || data.trend === 'Needs focus'
        ? data.trend
        : 'Progressing',
    vocabBankCount: Number(data.vocabBankCount ?? 0),
    focusItems: normalizeFocusItems(data.focusItems, []),
    recurringMistakes: [],
    lessonCount: Number(data.lessonCount ?? 0),
    lastSpeakingTime: Number(data.lastSpeakingTime ?? 0),
    lastLessonDate: '',
  };
  const lessons = Array.isArray(data.lessons)
    ? (data.lessons as Record<string, unknown>[]).map((l, idx) =>
        mapLessonDoc(String(l.id ?? idx), l, student.id, '', idx + 1),
      )
    : [];
  return { student, lessons, codeHash };
}

export async function savePortalSuggestionByCode(
  codeHash: string,
  suggestion: string,
): Promise<string> {
  const updatedLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  await updateDoc(doc(db, 'studentPortal', codeHash), {
    studentSuggestion: suggestion.trim().slice(0, 1000),
    studentSuggestionUpdatedAt: updatedLabel,
    updatedAt: serverTimestamp(),
  });
  return updatedLabel;
}
