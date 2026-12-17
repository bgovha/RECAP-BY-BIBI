import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ForumActor,
  ForumCategory,
  ForumCommentRecord,
  ForumPostRecord,
  ForumReportRecord,
} from '../types';

function formatTimestampLabel(ts: unknown): { ms: number; label: string } {
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return {
      ms: d.getTime(),
      label: d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    };
  }
  const now = new Date();
  return {
    ms: now.getTime(),
    label: now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}

function normalizeResourceUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 500);
  return `https://${trimmed}`.slice(0, 500);
}

export async function fetchForumPosts(): Promise<ForumPostRecord[]> {
  const path = 'forumPosts';
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const { ms, label } = formatTimestampLabel(data.createdAt);
        const rawCategory = String(data.category ?? 'connect');
        const category: ForumCategory =
          rawCategory === 'materials' || rawCategory === 'question' || rawCategory === 'wins'
            ? rawCategory
            : 'connect';
        return {
          id: d.id,
          authorStudentId: String(data.authorStudentId ?? ''),
          authorName: String(data.authorName ?? 'Student'),
          authorRole: data.authorRole === 'tutor' ? 'tutor' : 'student',
          category,
          title: String(data.title ?? ''),
          body: String(data.body ?? ''),
          resourceUrl: String(data.resourceUrl ?? ''),
          resourceLabel: String(data.resourceLabel ?? ''),
          commentCount: Number(data.commentCount ?? 0),
          createdAtMs: ms,
          createdAtLabel: label,
        } satisfies ForumPostRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createForumPost(
  actor: ForumActor,
  input: {
    category: ForumCategory;
    title: string;
    body: string;
    resourceUrl?: string;
    resourceLabel?: string;
  },
): Promise<ForumPostRecord> {
  const path = 'forumPosts';
  const cleanUrl = normalizeResourceUrl(input.resourceUrl ?? '');
  const cleanLabel = (input.resourceLabel ?? '').trim().slice(0, 100);
  const payload = {
    authorStudentId: actor.studentId.slice(0, 128),
    authorName: actor.name.trim().slice(0, 80) || 'Student',
    authorRole: actor.role,
    authorBadgeId: (actor.badgeId ?? '').slice(0, 64),
    category: input.category,
    title: input.title.trim().slice(0, 140),
    body: input.body.trim().slice(0, 2500),
    resourceUrl: cleanUrl,
    resourceLabel: cleanUrl ? cleanLabel || 'Shared study material' : '',
    status: 'published' as const,
    commentCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), payload);
    const { ms, label } = formatTimestampLabel(null);
    return {
      id: ref.id,
      authorStudentId: payload.authorStudentId,
      authorName: payload.authorName,
      authorRole: payload.authorRole,
      category: payload.category,
      title: payload.title,
      body: payload.body,
      resourceUrl: payload.resourceUrl,
      resourceLabel: payload.resourceLabel,
      commentCount: 0,
      createdAtMs: ms,
      createdAtLabel: label,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchCommentsForPost(postId: string): Promise<ForumCommentRecord[]> {
  const path = `forumPosts/${postId}/comments`;
  try {
    const q = query(collection(db, path), where('status', '==', 'published'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const { ms, label } = formatTimestampLabel(data.createdAt);
        return {
          id: d.id,
          postId,
          authorStudentId: String(data.authorStudentId ?? ''),
          authorName: String(data.authorName ?? 'Student'),
          authorRole: data.authorRole === 'tutor' ? 'tutor' : 'student',
          body: String(data.body ?? ''),
          createdAtMs: ms,
          createdAtLabel: label,
        } satisfies ForumCommentRecord;
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createForumComment(
  post: ForumPostRecord,
  actor: ForumActor,
  body: string,
): Promise<ForumCommentRecord> {
  const path = `forumPosts/${post.id}/comments`;
  const payload = {
    postId: post.id,
    authorStudentId: actor.studentId.slice(0, 128),
    authorName: actor.name.trim().slice(0, 80) || 'Student',
    authorRole: actor.role,
    authorBadgeId: (actor.badgeId ?? '').slice(0, 64),
    body: body.trim().slice(0, 1200),
    status: 'published' as const,
    createdAt: serverTimestamp(),
  };

  try {
    const ref = await addDoc(collection(db, path), payload);
    // Best-effort increment of commentCount on the parent post
    try {
      await updateDoc(doc(db, 'forumPosts', post.id), {
        commentCount: post.commentCount + 1,
        lastActivityStudentId: actor.studentId.slice(0, 128),
        lastActivityBadgeId: (actor.badgeId ?? '').slice(0, 64),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore if another comment incremented simultaneously
    }
    const { ms, label } = formatTimestampLabel(null);
    return {
      id: ref.id,
      postId: post.id,
      authorStudentId: payload.authorStudentId,
      authorName: payload.authorName,
      authorRole: payload.authorRole,
      body: payload.body,
      createdAtMs: ms,
      createdAtLabel: label,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteForumComment(postId: string, commentId: string): Promise<void> {
  const path = `forumPosts/${postId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'forumPosts', postId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reportForumPost(
  post: ForumPostRecord,
  actor: ForumActor,
  reason: string,
): Promise<void> {
  const path = 'forumReports';
  const payload = {
    postId: post.id,
    postTitle: post.title.slice(0, 140) || 'Forum post',
    postAuthorName: post.authorName.slice(0, 80) || 'Student',
    postExcerpt: post.body.slice(0, 300),
    reason: reason.trim().slice(0, 500) || 'Inappropriate or aggressive content',
    reporterStudentId: actor.studentId.slice(0, 128),
    reporterName: actor.name.trim().slice(0, 80) || 'Student',
    reporterBadgeId: (actor.badgeId ?? '').slice(0, 64),
    status: 'open' as const,
    createdAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchOpenForumReports(): Promise<ForumReportRecord[]> {
  const path = 'forumReports';
  try {
    const q = query(collection(db, path), where('status', '==', 'open'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const { ms, label } = formatTimestampLabel(data.createdAt);
        return {
          id: d.id,
          postId: String(data.postId ?? ''),
          postTitle: String(data.postTitle ?? ''),
          postAuthorName: String(data.postAuthorName ?? 'Student'),
          postExcerpt: String(data.postExcerpt ?? ''),
          reason: String(data.reason ?? ''),
          reporterStudentId: String(data.reporterStudentId ?? ''),
          reporterName: String(data.reporterName ?? 'Student'),
          createdAtMs: ms,
          createdAtLabel: label,
        } satisfies ForumReportRecord;
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function dismissForumReport(reportId: string): Promise<void> {
  const path = `forumReports/${reportId}`;
  try {
    await deleteDoc(doc(db, 'forumReports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteForumPostAndCleanup(
  postId: string,
  isTutorModerator: boolean,
): Promise<void> {
  const path = `forumPosts/${postId}`;
  try {
    if (isTutorModerator) {
      // Best-effort cleanup of comments and open reports for this post
      try {
        const commentsSnap = await getDocs(
          query(collection(db, `forumPosts/${postId}/comments`), where('status', '==', 'published'), limit(100)),
        );
        await Promise.all(commentsSnap.docs.map((d) => deleteDoc(d.ref)));
      } catch {
        // ignore subcollection cleanup errors
      }
      try {
        const reportsSnap = await getDocs(
          query(collection(db, 'forumReports'), where('status', '==', 'open'), limit(50)),
        );
        const matching = reportsSnap.docs.filter((d) => d.data().postId === postId);
        await Promise.all(matching.map((d) => deleteDoc(d.ref)));
      } catch {
        // ignore report cleanup errors
      }
    }
    await deleteDoc(doc(db, 'forumPosts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
