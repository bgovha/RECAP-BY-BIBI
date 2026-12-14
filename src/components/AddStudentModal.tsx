import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { EnglishVariant } from '../types';

interface AddStudentModalProps {
  onClose: () => void;
  onCreate: (input: {
    name: string;
    level: string;
    goals: string;
    learningLanguage: string;
    nativeLanguage: string;
    englishVariant: EnglishVariant;
    hourlyRate: string;
    email: string;
    notes: string;
  }) => Promise<void>;
}

export function AddStudentModal({ onClose, onCreate }: AddStudentModalProps) {
  const [name, setName] = useState('');
  const [level, setLevel] = useState('B1');
  const [learningLanguage, setLearningLanguage] = useState('English');
  const [nativeLanguage, setNativeLanguage] = useState('');
  const [englishVariant, setEnglishVariant] = useState<EnglishVariant>('British English');
  const [hourlyRate, setHourlyRate] = useState('');
  const [email, setEmail] = useState('');
  const [goals, setGoals] = useState('');
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Please enter a student name.');
      return;
    }
    setIsSaving(true);
    try {
      await onCreate({
        name,
        level,
        goals,
        learningLanguage,
        nativeLanguage,
        englishVariant,
        hourlyRate,
        email,
        notes,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add student.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-hairline shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-student-heading"
      >
        <div className="px-6 py-4 border-b border-hairline flex items-center justify-between">
          <h2 id="add-student-heading" className="font-serif text-xl text-ink">
            Add a student
          </h2>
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="student-name" className="block text-xs font-semibold text-ink mb-1.5">
                Student name
              </label>
              <input
                id="student-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={80}
                placeholder="e.g. Fernando"
                required
                autoFocus
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>

            <div>
              <label htmlFor="student-level" className="block text-xs font-semibold text-ink mb-1.5">
                Level
              </label>
              <input
                id="student-level"
                type="text"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                maxLength={40}
                placeholder="B1"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="student-learning" className="block text-xs font-semibold text-ink mb-1.5">
                Learning
              </label>
              <input
                id="student-learning"
                type="text"
                value={learningLanguage}
                onChange={(e) => setLearningLanguage(e.target.value)}
                maxLength={40}
                placeholder="English"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>

            <div>
              <label htmlFor="student-native" className="block text-xs font-semibold text-ink mb-1.5">
                Native language
              </label>
              <input
                id="student-native"
                type="text"
                value={nativeLanguage}
                onChange={(e) => setNativeLanguage(e.target.value)}
                maxLength={60}
                placeholder="e.g. Spanish, Arabic"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="student-variant" className="block text-xs font-semibold text-ink mb-1.5">
                English variant
              </label>
              <select
                id="student-variant"
                value={englishVariant}
                onChange={(e) => setEnglishVariant(e.target.value as EnglishVariant)}
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline bg-white focus:outline-none focus:ring-2 focus:ring-mist-line"
              >
                <option value="British English">British English</option>
                <option value="American English">American English</option>
              </select>
            </div>

            <div>
              <label htmlFor="student-rate" className="block text-xs font-semibold text-ink mb-1.5">
                Hourly rate (optional)
              </label>
              <input
                id="student-rate"
                type="text"
                value={hourlyRate}
                onChange={(e) => setHourlyRate(e.target.value)}
                maxLength={30}
                placeholder="e.g. $20/hr"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
              />
            </div>
          </div>

          <div>
            <label htmlFor="student-email" className="block text-xs font-semibold text-ink mb-1.5">
              Student email (optional)
            </label>
            <input
              id="student-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={120}
              placeholder="name@example.com"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line"
            />
          </div>

          <div>
            <label htmlFor="student-goals" className="block text-xs font-semibold text-ink mb-1.5">
              Learning goals (optional)
            </label>
            <textarea
              id="student-goals"
              rows={2}
              value={goals}
              onChange={(e) => setGoals(e.target.value)}
              maxLength={500}
              placeholder="e.g. Conversational fluency, travel, work presentations…"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line resize-none"
            />
          </div>

          <div>
            <label htmlFor="student-notes" className="block text-xs font-semibold text-ink mb-1.5">
              Private tutor notes (optional)
            </label>
            <textarea
              id="student-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={2000}
              placeholder="Schedule preferences, interests, or reminders for yourself…"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-hairline focus:outline-none focus:ring-2 focus:ring-mist-line resize-none"
            />
          </div>

          {error && (
            <div className="rounded-lg bg-[#fdf2f1] border border-[#efc9c5] px-3.5 py-2.5 text-xs text-[#8f2d24]">
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 rounded-lg border border-hairline text-xs font-semibold text-ink-muted hover:text-ink hover:bg-desk transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-ink text-white text-xs font-semibold hover:bg-[#3f342c] disabled:opacity-70 transition-colors cursor-pointer"
            >
              {isSaving ? 'Adding…' : 'Add student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
