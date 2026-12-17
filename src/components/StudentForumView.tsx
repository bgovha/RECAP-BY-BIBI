import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ExternalLink,
  Flag,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  createForumComment,
  createForumPost,
  deleteForumComment,
  deleteForumPostAndCleanup,
  dismissForumReport,
  fetchCommentsForPost,
  fetchForumPosts,
  fetchOpenForumReports,
  reportForumPost,
} from '../lib/forumDb';
import type {
  ForumActor,
  ForumCategory,
  ForumCommentRecord,
  ForumPostRecord,
  ForumReportRecord,
} from '../types';

interface StudentForumViewProps {
  actor: ForumActor;
  isTutor: boolean;
  canDeleteOwnEmailPosts: boolean;
  onReportsCountChange?: (count: number) => void;
}

const CATEGORY_META: { id: ForumCategory; label: string; helper: string }[] = [
  { id: 'connect', label: 'Connect', helper: 'Introduce yourself or find a practice buddy' },
  { id: 'materials', label: 'Study Materials', helper: 'Podcasts, videos, books, or websites you use' },
  { id: 'question', label: 'Questions & Tips', helper: 'Ask a language question or share a tip' },
  { id: 'wins', label: 'Wins', helper: 'Celebrate a milestone or real-life conversation' },
];

const QUICK_REPORT_REASONS = [
  'Aggressive or disrespectful language',
  'Harassment or bullying',
  'Spam or unrelated promotion',
];

function getCategoryLabel(category: ForumCategory): string {
  return CATEGORY_META.find((c) => c.id === category)?.label ?? 'Connect';
}

function getSafeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function StudentForumView({
  actor,
  isTutor,
  canDeleteOwnEmailPosts,
  onReportsCountChange,
}: StudentForumViewProps) {
  const [posts, setPosts] = useState<ForumPostRecord[]>([]);
  const [reports, setReports] = useState<ForumReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<'all' | ForumCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Composer state
  const [showComposer, setShowComposer] = useState(false);
  const [newCategory, setNewCategory] = useState<ForumCategory>('connect');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newResourceUrl, setNewResourceUrl] = useState('');
  const [newResourceLabel, setNewResourceLabel] = useState('');
  const [submittingPost, setSubmittingPost] = useState(false);

  // Expanded comments cache per post
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, ForumCommentRecord[]>>({});
  const [loadingComments, setLoadingComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingComment, setSubmittingComment] = useState<Record<string, boolean>>({});

  // Reporting state
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState(QUICK_REPORT_REASONS[0]);
  const [reportCustomNote, setReportCustomNote] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportedPostIds, setReportedPostIds] = useState<Record<string, boolean>>({});

  // Inline delete confirmation state (avoids window.confirm in iframe)
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const loadForumData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [loadedPosts, loadedReports] = await Promise.all([
        fetchForumPosts(),
        isTutor ? fetchOpenForumReports() : Promise.resolve([]),
      ]);
      setPosts(loadedPosts);
      if (isTutor) {
        setReports(loadedReports);
        onReportsCountChange?.(loadedReports.length);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not load forum posts.');
    } finally {
      setLoading(false);
    }
  }, [isTutor, onReportsCountChange]);

  useEffect(() => {
    void loadForumData();
  }, [loadForumData]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (activeFilter !== 'all' && post.category !== activeFilter) return false;
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.body.toLowerCase().includes(q) ||
        post.authorName.toLowerCase().includes(q) ||
        post.resourceLabel.toLowerCase().includes(q)
      );
    });
  }, [posts, activeFilter, searchQuery]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!newTitle.trim() || !newBody.trim()) {
      setErrorMsg('Please add both a title and a message for your post.');
      return;
    }
    setSubmittingPost(true);
    try {
      const created = await createForumPost(actor, {
        category: newCategory,
        title: newTitle,
        body: newBody,
        resourceUrl: newResourceUrl,
        resourceLabel: newResourceLabel,
      });
      setPosts((prev) => [created, ...prev]);
      setNewTitle('');
      setNewBody('');
      setNewResourceUrl('');
      setNewResourceLabel('');
      setShowComposer(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not publish your post.');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleToggleComments = async (postId: string) => {
    const currentlyOpen = Boolean(expandedPostIds[postId]);
    setExpandedPostIds((prev) => ({ ...prev, [postId]: !currentlyOpen }));
    if (!currentlyOpen && !commentsByPost[postId]) {
      setLoadingComments((prev) => ({ ...prev, [postId]: true }));
      try {
        const list = await fetchCommentsForPost(postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: list }));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Could not load comments.');
      } finally {
        setLoadingComments((prev) => ({ ...prev, [postId]: false }));
      }
    }
  };

  const handleAddComment = async (post: ForumPostRecord) => {
    const draft = (commentDrafts[post.id] ?? '').trim();
    if (!draft) return;
    setErrorMsg(null);
    setSubmittingComment((prev) => ({ ...prev, [post.id]: true }));
    try {
      const created = await createForumComment(post, actor, draft);
      setCommentsByPost((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] ?? []), created],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, commentCount: p.commentCount + 1 } : p)),
      );
      setCommentDrafts((prev) => ({ ...prev, [post.id]: '' }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not post comment.');
    } finally {
      setSubmittingComment((prev) => ({ ...prev, [post.id]: false }));
    }
  };

  const handleDeletePost = async (postId: string) => {
    setDeletingPostId(postId);
    setErrorMsg(null);
    try {
      await deleteForumPostAndCleanup(postId, isTutor);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      if (isTutor) {
        const nextReports = reports.filter((r) => r.postId !== postId);
        setReports(nextReports);
        onReportsCountChange?.(nextReports.length);
      }
      setConfirmDeletePostId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete post.');
    } finally {
      setDeletingPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    setErrorMsg(null);
    try {
      await deleteForumComment(postId, commentId);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: (prev[postId] ?? []).filter((c) => c.id !== commentId),
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not delete comment.');
    }
  };

  const handleSubmitReport = async (post: ForumPostRecord) => {
    setSubmittingReport(true);
    setErrorMsg(null);
    const combinedReason = reportCustomNote.trim()
      ? `${reportReason} — ${reportCustomNote.trim()}`
      : reportReason;
    try {
      await reportForumPost(post, actor, combinedReason);
      setReportedPostIds((prev) => ({ ...prev, [post.id]: true }));
      setReportingPostId(null);
      setReportCustomNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit report.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleDismissReport = async (reportId: string) => {
    setErrorMsg(null);
    try {
      await dismissForumReport(reportId);
      const nextReports = reports.filter((r) => r.id !== reportId);
      setReports(nextReports);
      onReportsCountChange?.(nextReports.length);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not dismiss report.');
    }
  };

  const canDeletePost = (post: ForumPostRecord) => {
    if (isTutor) return true;
    return canDeleteOwnEmailPosts && post.authorRole === 'student' && post.authorStudentId === actor.studentId;
  };

  const canDeleteComment = (comment: ForumCommentRecord) => {
    if (isTutor) return true;
    return (
      canDeleteOwnEmailPosts &&
      comment.authorRole === 'student' &&
      comment.authorStudentId === actor.studentId
    );
  };

  return (
    <div className="max-w-[960px] mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[28px] sm:text-[32px] leading-tight text-ink [text-wrap:balance]">
            Student Forum
          </h1>
          <p className="text-sm text-ink-subtle mt-1">
            Connect with fellow learners, share helpful study materials, and support each other.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowComposer((prev) => !prev)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {showComposer ? (
            <>
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>New post</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#fdf2f1] border border-[#efc9c5] px-4 py-3 text-xs text-[#8f2d24]">
          {errorMsg}
        </div>
      )}

      {/* Tutor-Only Moderation Queue for Reported Posts */}
      {isTutor && reports.length > 0 && (
        <section className="rounded-2xl bg-[#fdf2f1] border border-[#efc9c5] p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#8f2d24]">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Reported posts needing review ({reports.length})</span>
            </div>
          </div>
          <div className="space-y-2.5">
            {reports.map((report) => (
              <div
                key={report.id}
                className="rounded-xl bg-white border border-[#efc9c5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-xs font-semibold text-ink truncate">
                    “{report.postTitle}” by {report.postAuthorName}
                  </p>
                  <p className="text-xs text-[#8f2d24]">
                    Reported by {report.reporterName} · {report.createdAtLabel}: {report.reason}
                  </p>
                  {report.postExcerpt && (
                    <p className="text-xs text-ink-subtle line-clamp-2">{report.postExcerpt}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleDismissReport(report.id)}
                    className="px-3 py-1.5 rounded-lg border border-hairline bg-white hover:bg-desk text-xs font-semibold text-ink cursor-pointer whitespace-nowrap"
                  >
                    Keep post
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePost(report.postId)}
                    disabled={deletingPostId === report.postId}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#b5372a] text-white hover:bg-[#932b20] text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{deletingPostId === report.postId ? 'Deleting…' : 'Delete post'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Post Composer */}
      {showComposer && (
        <form
          onSubmit={handleCreatePost}
          className="rounded-2xl bg-white border border-hairline p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-serif text-xl text-ink">Share with the community</h2>
            <span className="text-xs text-ink-subtle">Posting as {actor.name}</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_META.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setNewCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  newCategory === cat.id
                    ? 'bg-mist text-[#2d587a] border border-mist-line'
                    : 'bg-desk/60 text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="forum-post-title" className="block text-xs font-semibold text-ink mb-1">
              Title
            </label>
            <input
              id="forum-post-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              maxLength={140}
              placeholder={
                newCategory === 'materials'
                  ? 'e.g. Great podcast for practicing everyday British English'
                  : newCategory === 'connect'
                    ? 'e.g. Hi everyone! Looking for a weekend speaking buddy'
                    : 'Give your post a clear title…'
              }
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
            />
          </div>

          <div>
            <label htmlFor="forum-post-body" className="block text-xs font-semibold text-ink mb-1">
              Message
            </label>
            <textarea
              id="forum-post-body"
              rows={4}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              maxLength={2500}
              placeholder="Write your thoughts, introduce yourself, or explain how this study material helps you…"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line resize-y"
            />
          </div>

          <div className="pt-2 border-t border-hairline grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="forum-resource-url" className="block text-xs font-semibold text-ink mb-1">
                Study material link <span className="font-normal text-ink-subtle">(optional)</span>
              </label>
              <input
                id="forum-resource-url"
                type="text"
                value={newResourceUrl}
                onChange={(e) => setNewResourceUrl(e.target.value)}
                maxLength={500}
                placeholder="https://…"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
            <div>
              <label htmlFor="forum-resource-label" className="block text-xs font-semibold text-ink mb-1">
                Material name <span className="font-normal text-ink-subtle">(optional)</span>
              </label>
              <input
                id="forum-resource-label"
                type="text"
                value={newResourceLabel}
                onChange={(e) => setNewResourceLabel(e.target.value)}
                maxLength={100}
                placeholder="e.g. BBC 6-Minute English, Graded Reader PDF…"
                className="w-full px-3.5 py-2 text-xs rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="px-4 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingPost}
              className="px-5 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] disabled:opacity-60 cursor-pointer"
            >
              {submittingPost ? 'Publishing…' : 'Publish post'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white border border-hairline rounded-xl overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeFilter === 'all'
                ? 'bg-mist text-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            All posts
          </button>
          {CATEGORY_META.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveFilter(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeFilter === cat.id
                  ? 'bg-mist text-ink'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="relative sm:w-64">
          <Search
            className="w-3.5 h-3.5 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts or materials…"
            aria-label="Search forum posts"
            className="w-full pl-8 pr-3 py-2 text-xs rounded-xl bg-white border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
          />
        </div>
      </div>

      {/* Posts Feed */}
      {loading ? (
        <div className="space-y-4">
          <div className="h-32 rounded-2xl bg-white border border-hairline animate-pulse" />
          <div className="h-32 rounded-2xl bg-white border border-hairline animate-pulse" />
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-hairline p-10 text-center space-y-3">
          <MessageSquare className="w-8 h-8 text-ink-subtle mx-auto" aria-hidden="true" />
          <h2 className="font-serif text-xl text-ink">
            {posts.length === 0 ? 'Start the conversation' : 'No matching posts'}
          </h2>
          <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
            {posts.length === 0
              ? 'Say hello, ask a question, or share a podcast, book, or website that is helping you learn.'
              : 'Try clearing your search or switching category filters.'}
          </p>
          {posts.length === 0 && (
            <button
              type="button"
              onClick={() => setShowComposer(true)}
              className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Write the first post</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => {
            const isExpanded = Boolean(expandedPostIds[post.id]);
            const postComments = commentsByPost[post.id] ?? [];
            const isLoadingComments = Boolean(loadingComments[post.id]);
            const isReported = Boolean(reportedPostIds[post.id]);

            return (
              <article
                key={post.id}
                className="rounded-2xl bg-white border border-hairline p-6 space-y-4"
              >
                {/* Clean Unboxed Metadata Line */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-ink-subtle">
                    <span className="font-semibold text-ink">
                      {post.authorName}
                      {post.authorRole === 'tutor' ? ' (Tutor)' : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{getCategoryLabel(post.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{post.createdAtLabel}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {canDeletePost(post) &&
                      (confirmDeletePostId === post.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            disabled={deletingPostId === post.id}
                            className="px-2.5 py-1 rounded-md bg-[#b5372a] text-white text-[11px] font-semibold hover:bg-[#932b20] cursor-pointer disabled:opacity-60"
                          >
                            {deletingPostId === post.id ? 'Deleting…' : 'Confirm delete'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(null)}
                            className="px-2 py-1 rounded-md border border-hairline text-[11px] font-semibold text-ink-muted hover:text-ink cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeletePostId(post.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-ink-subtle hover:text-[#b5372a] hover:bg-[#fdf2f1] transition-colors cursor-pointer"
                          title="Delete post"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      ))}
                  </div>
                </div>

                {/* Post Content */}
                <div className="space-y-2">
                  <h2 className="font-serif text-xl leading-snug text-ink">{post.title}</h2>
                  <p className="text-sm leading-relaxed text-ink-muted whitespace-pre-wrap">
                    {post.body}
                  </p>
                </div>

                {/* Shared Study Material Link */}
                {post.resourceUrl && (
                  <a
                    href={post.resourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl bg-mist/60 border border-mist-line px-4 py-3 hover:bg-mist transition-colors group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BookOpen className="w-4 h-4 text-[#2d587a] shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink truncate group-hover:text-[#2d587a]">
                          {post.resourceLabel || 'Shared study material'}
                        </p>
                        <p className="text-[11px] text-ink-subtle truncate">
                          {getSafeHostname(post.resourceUrl)}
                        </p>
                      </div>
                    </div>
                    <ExternalLink
                      className="w-3.5 h-3.5 text-[#2d587a] shrink-0"
                      aria-hidden="true"
                    />
                  </a>
                )}

                {/* Post Actions Row */}
                <div className="pt-2 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleComments(post.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span className="tabular-nums">
                      {postComments.length > 0 ? postComments.length : post.commentCount}{' '}
                      {(postComments.length > 0 ? postComments.length : post.commentCount) === 1
                        ? 'comment'
                        : 'comments'}
                    </span>
                    <span className="text-ink-subtle font-normal">
                      {isExpanded ? '· Hide' : '· View & reply'}
                    </span>
                  </button>

                  {!isTutor && post.authorRole !== 'tutor' && (
                    <div>
                      {isReported ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#23633c]">
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reported to Brenda</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReportingPostId((prev) => (prev === post.id ? null : post.id));
                            setReportReason(QUICK_REPORT_REASONS[0]);
                            setReportCustomNote('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-ink-subtle hover:text-[#b5372a] cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Report</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Report Form */}
                {reportingPostId === post.id && (
                  <div className="rounded-xl bg-[#fdf2f1] border border-[#efc9c5] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#8f2d24]">
                        Report this post privately to Brenda
                      </p>
                      <button
                        type="button"
                        onClick={() => setReportingPostId(null)}
                        className="text-xs text-[#8f2d24] hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REPORT_REASONS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setReportReason(r)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer border ${
                            reportReason === r
                              ? 'bg-[#b5372a] text-white border-[#b5372a]'
                              : 'bg-white text-ink border-[#efc9c5]'
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={reportCustomNote}
                      onChange={(e) => setReportCustomNote(e.target.value)}
                      maxLength={300}
                      placeholder="Optional note for Brenda…"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-[#efc9c5] bg-white focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleSubmitReport(post)}
                        disabled={submittingReport}
                        className="px-3.5 py-1.5 rounded-lg bg-[#b5372a] text-white text-xs font-semibold hover:bg-[#932b20] disabled:opacity-60 cursor-pointer"
                      >
                        {submittingReport ? 'Sending…' : 'Send report'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Comments Drawer */}
                {isExpanded && (
                  <div className="pt-3 border-t border-hairline space-y-3">
                    {isLoadingComments ? (
                      <p className="text-xs text-ink-subtle">Loading comments…</p>
                    ) : postComments.length === 0 ? (
                      <p className="text-xs text-ink-subtle">
                        No comments yet — be the first to reply!
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {postComments.map((comment) => (
                          <li
                            key={comment.id}
                            className="rounded-xl bg-desk/50 px-4 py-3 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs text-ink-subtle">
                                <span className="font-semibold text-ink">
                                  {comment.authorName}
                                  {comment.authorRole === 'tutor' ? ' (Tutor)' : ''}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">{comment.createdAtLabel}</span>
                              </div>
                              {canDeleteComment(comment) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(post.id, comment.id)}
                                  className="text-[11px] text-ink-subtle hover:text-[#b5372a] cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                            <p className="text-xs leading-relaxed text-ink whitespace-pre-wrap">
                              {comment.body}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={commentDrafts[post.id] ?? ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleAddComment(post);
                          }
                        }}
                        maxLength={1200}
                        placeholder="Write a supportive reply or comment…"
                        className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-hairline bg-white focus:outline-none focus:ring-2 focus:ring-mist-line"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(post)}
                        disabled={
                          Boolean(submittingComment[post.id]) ||
                          !(commentDrafts[post.id] ?? '').trim()
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Send className="w-3 h-3" aria-hidden="true" />
                        <span>{submittingComment[post.id] ? 'Sending…' : 'Reply'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
