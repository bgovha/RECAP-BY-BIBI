import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  AnalyzedLessonResponse,
  EnglishVariant,
  FocusItem,
  LessonNoteRecord,
  LessonStatus,
  LessonWithStudent,
  StudentRecord,
  StudentStatus,
  StudentTrend,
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
    goals: String(data.goals ?? ''),
    learningLanguage: String(data.learningLanguage ?? 'English'),
    nativeLanguage: String(data.nativeLanguage ?? ''),
    englishVariant,
    hourlyRate: String(data.hourlyRate ?? ''),
    email: String(data.email ?? ''),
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
    lessonEndedAt: String(data.lessonEndedAt ?? ''),
    speakingTimePercent: Number(data.speakingTimePercent ?? 50),
    lessonLength: String(data.lessonLength ?? '50 min'),
    newWordsCount: Number(data.newWordsCount ?? 0),
    vocabulary: Array.isArray(data.vocabulary) ? data.vocabulary : [],
    grammar: Array.isArray(data.grammar) ? data.grammar : [],
    pronunciation: Array.isArray(data.pronunciation) ? data.pronunciation : [],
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
    goals: input.goals.trim().slice(0, 500),
    learningLanguage: (input.learningLanguage?.trim() || 'English').slice(0, 40),
    nativeLanguage: (input.nativeLanguage?.trim() || '').slice(0, 60),
    englishVariant: input.englishVariant || 'British English',
    hourlyRate: (input.hourlyRate?.trim() || '').slice(0, 30),
    email: (input.email?.trim() || '').slice(0, 120),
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
  if (updates.email !== undefined) cleanUpdates.email = updates.email.trim().slice(0, 120);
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
  const newLevel = student.level || lessonPayload.observedLevel;
  const newTrend: StudentTrend = analyzed.trend || student.trend || 'Progressing';

  const studentUpdates = {
    level: newLevel,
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
    },
    updatedStudent: {
      ...student,
      level: newLevel,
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
