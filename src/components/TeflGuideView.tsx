import { useMemo, useState } from 'react';
import { BookOpenCheck, Check, Layers, MessageCircleQuestion, ShieldCheck, Sparkles } from 'lucide-react';
import { CALIBRATION_RULES, GOLDEN_EXEMPLARS } from '../data/trainingExamples';

type TeflSection = 'cefr' | 'staging' | 'ccq' | 'strategies' | 'examples';
type CefrFilter = 'ALL' | 'A1' | 'A2' | 'B1' | 'B2';

const CEFR_LEVELS = [
  {
    level: 'A1 · Basic',
    summary:
      'Familiar everyday expressions; introduces self; simple interaction if the partner speaks slowly.',
    watchFor: 'Articles (a/an), basic SVO word order, singular/plural nouns, simple present.',
  },
  {
    level: 'A2 · Basic',
    summary:
      'Sentences on immediate needs (shopping, family, local geography, work routines); simple routine exchanges.',
    watchFor: '3rd-person singular -s, past tense consistency, prepositions of time/place, countability.',
  },
  {
    level: 'B1 · Independent',
    summary:
      'Main points on familiar matters; handles most travel situations; describes experiences, feelings, and ambitions.',
    watchFor: 'Continuous vs simple aspect, phrasal verbs, reported speech, avoiding L1 literal translations.',
  },
  {
    level: 'B2 · Independent',
    summary:
      'Main ideas of complex/technical text; interacts with fluency and spontaneity; explains viewpoints with pros and cons.',
    watchFor: 'Collocations, subtle prepositions ("related to", "work on"), natural hedging & register.',
  },
  {
    level: 'C1 · Proficient',
    summary:
      'Wide range of demanding texts; fluent, flexible use for social, academic, and professional purposes.',
    watchFor: 'Nuanced idioms, cohesive discourse markers, rare article or preposition slips under pressure.',
  },
  {
    level: 'C2 · Proficient',
    summary:
      'Understands virtually everything; summarises information coherently; expresses self precisely even in complex situations.',
    watchFor: 'Subtle tone, cultural idioms, concise paraphrasing of dense material.',
  },
];

const L1_INTERFERENCE_CHECKS = [
  'Articles (a / an / the) — omitted by learners whose L1 has no article system.',
  'Continuous vs simple aspect — e.g. "I had a bath when the phone rang" vs "I was having..." or "usually working" vs "usually work".',
  'Omitted subjects or helping verbs — e.g. "in Turkey is popular" or "you rarely be affected".',
  '3rd-person singular -s & subject-verb agreement — e.g. "a model that calculate", "everyone want".',
  'Fixed SVO word order in questions & clauses — e.g. "Why you will buy?" vs "Why will you buy?".',
  'Phrasal verbs & prepositions — opaque particles ("put down to", "related to", "listen to", "visit [no to]").',
];

const LEARNER_STRATEGIES = [
  {
    name: 'Circumlocution',
    desc: 'Describing the meaning when the exact word is unknown ("my brother’s son" for nephew). Celebrate this when students do it!',
  },
  {
    name: 'Clarification & comprehension checks',
    desc: '"Do you mean…?", "Could you give an example?", "Sorry, I don’t follow." Model these explicitly so learners take control.',
  },
  {
    name: 'Fillers & hesitation devices',
    desc: '"Well…", "Let me think…", "How shall I put it?" — buys thinking time without losing the floor.',
  },
  {
    name: 'Self-monitoring & SMART goals',
    desc: 'Regular self-assessment of weak areas using Specific, Measurable, Achievable, Realistic, Time-based steps.',
  },
];

export function TeflGuideView() {
  const [tab, setTab] = useState<TeflSection>('cefr');
  const [cefrFilter, setCefrFilter] = useState<CefrFilter>('ALL');

  const filteredExemplars = useMemo(
    () =>
      cefrFilter === 'ALL'
        ? GOLDEN_EXEMPLARS
        : GOLDEN_EXEMPLARS.filter((ex) => ex.cefr === cefrFilter),
    [cefrFilter],
  );

  return (
    <div className="max-w-[980px] mx-auto space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-subtle">
          Tutor Reference · Accredited 150-Hour TEFL
        </p>
        <h1 className="font-serif text-[32px] leading-tight text-ink mt-1">
          TEFL Coaching Playbook
        </h1>
        <p className="text-sm text-ink-subtle mt-1">
          Your classroom-ready reference for CEFR grading, CLT lesson staging, CCQs, and error correction — matching the exact rules powering Recap by Bibi’s AI.
        </p>
      </div>

      {/* Section tabs */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-white border border-hairline rounded-xl"
        role="tablist"
        aria-label="TEFL Playbook sections"
      >
        {(
          [
            { id: 'cefr', label: 'CEFR & L1 Diagnostics', icon: BookOpenCheck },
            { id: 'staging', label: 'CLT & Lesson Staging', icon: Layers },
            { id: 'ccq', label: 'CCQs & Correction', icon: MessageCircleQuestion },
            { id: 'strategies', label: 'KASH & Strategies', icon: ShieldCheck },
            { id: 'examples', label: 'AI Calibration & Examples', icon: Sparkles },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {tab === 'cefr' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <div>
              <h2 className="font-serif text-[22px] text-ink">CEFR Global Scale (Ch. 12)</h2>
              <p className="text-xs text-ink-subtle mt-0.5">
                Recap by Bibi evaluates observed level every lesson and updates the student’s profile level every 3 lessons using these descriptors and Can-Do aims.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {CEFR_LEVELS.map((row) => (
                <div
                  key={row.level}
                  className="rounded-xl border border-hairline bg-desk/35 p-4 space-y-1.5"
                >
                  <p className="font-serif text-lg text-ink">{row.level}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">{row.summary}</p>
                  <p className="text-[11.5px] text-[#2d587a] pt-1">
                    <span className="font-semibold">Check:</span> {row.watchFor}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-cream/65 border border-[#ecd99b] p-6 space-y-3">
            <h2 className="font-serif text-[20px] text-ink">
              Common L1 Interference Watch-List (Ch. 2 &amp; 7)
            </h2>
            <p className="text-xs text-ink-muted">
              When a learner struggles with a feature absent from their first language, contrast the two systems clearly in context rather than teaching isolated rules.
            </p>
            <ul className="space-y-2 text-xs text-ink pt-1">
              {L1_INTERFERENCE_CHECKS.map((item) => (
                <li key={item} className="flex gap-2.5 leading-relaxed">
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-ink shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {tab === 'staging' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <h2 className="font-serif text-[22px] text-ink">
              Online Lesson Staging (Ch. 13)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {[
                {
                  stage: '1. Preparation',
                  tip: 'Arrive early, verify audio/screen share, check prior notes & requested topic.',
                },
                {
                  stage: '2. Engage',
                  tip: 'Build rapport from minute one with a 3-minute warmer recycling last lesson’s words.',
                },
                {
                  stage: '3. Present',
                  tip: 'Introduce high-frequency lexis/chunks in context and verify with CCQs.',
                },
                {
                  stage: '4. Practise',
                  tip: 'Controlled practice with quick self-correction prompts; keep TTT minimal.',
                },
                {
                  stage: '5. Produce',
                  tip: 'Real-world roleplay or discussion; give delayed feedback once they finish speaking.',
                },
              ].map((s) => (
                <div
                  key={s.stage}
                  className="rounded-xl bg-mist/60 border border-mist-line p-4 space-y-1.5"
                >
                  <p className="text-xs font-bold text-ink">{s.stage}</p>
                  <p className="text-[11.5px] text-ink-muted leading-relaxed">{s.tip}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-3">
            <h2 className="font-serif text-[20px] text-ink">
              Communicative Language Teaching (CLT) Litmus Test (Ch. 6)
            </h2>
            <div className="rounded-xl bg-cream/70 border border-[#ecd99b] px-4 py-3 text-xs text-ink">
              <span className="font-semibold">Practical rule:</span> Always ask yourself:{' '}
              <em>“Will my learners be able to use this language outside the classroom?”</em> If not, redesign the activity into a real-life scenario, roleplay, or problem-solving task.
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs text-ink-muted">
              <li className="rounded-xl border border-hairline p-3.5">
                <span className="font-semibold text-ink block mb-1">Maximise STT / Minimise TTT</span>
                Aim for ≥ 60% Student Talking Time. Wait 5–8 seconds when a learner searches for a word before stepping in.
              </li>
              <li className="rounded-xl border border-hairline p-3.5">
                <span className="font-semibold text-ink block mb-1">Lexical Approach (Ch. 5)</span>
                Teach natural collocations and chunks (“related to”, “trade-offs”, “make up with”) anchored to the student’s own sentences.
              </li>
            </ul>
          </section>
        </div>
      )}

      {tab === 'ccq' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <h2 className="font-serif text-[22px] text-ink">
              Concept Checking Questions (CCQs) (Ch. 13)
            </h2>
            <p className="text-xs text-ink-muted leading-relaxed">
              Never rely on <em>“Do you understand?”</em> — learners often say yes out of politeness. Instead, ask brief yes/no or forced-choice questions that test the core meaning in context.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl bg-mist/55 border border-mist-line p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-ink">Target: “used to live in Madrid”</p>
                <p className="text-ink-muted">• Do I live in Madrid now? (No)</p>
                <p className="text-ink-muted">• Did I live there for a period in the past? (Yes)</p>
                <p className="text-ink-muted">• Was it just once or regularly? (Regularly)</p>
              </div>
              <div className="rounded-xl bg-mist/55 border border-mist-line p-4 space-y-1.5 text-xs">
                <p className="font-semibold text-ink">Target: “tenant” vs “landlord”</p>
                <p className="text-ink-muted">• Does the tenant own the flat? (No)</p>
                <p className="text-ink-muted">• Who pays rent each month? (The tenant)</p>
                <p className="text-ink-muted">• Who gets the deposit back if nothing is damaged? (The tenant)</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-3">
            <h2 className="font-serif text-[20px] text-ink">
              Selective &amp; Delayed Correction (Ch. 9 &amp; 14)
            </h2>
            <ul className="space-y-2.5 text-xs text-ink-muted leading-relaxed">
              <li className="flex gap-2.5">
                <Check className="w-4 h-4 text-[#23633c] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-ink">Protect fluency first:</strong> During storytelling or roleplay, note errors silently and review them once the student finishes their turn.
                </span>
              </li>
              <li className="flex gap-2.5">
                <Check className="w-4 h-4 text-[#23633c] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-ink">Prompt self-correction:</strong> Echo the phrase with a questioning tone or ask <em>“Check the verb after ‘everyone’”</em> before giving the answer.
                </span>
              </li>
              <li className="flex gap-2.5">
                <Check className="w-4 h-4 text-[#23633c] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-ink">Grade your own language:</strong> Prioritise clear, plain English — fancy vocabulary does not equal better teaching.
                </span>
              </li>
            </ul>
          </section>
        </div>
      )}

      {tab === 'strategies' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <h2 className="font-serif text-[22px] text-ink">
              Competence = KASH (Ch. 9)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                {
                  letter: 'K · Knowledge',
                  text: 'Grammar in context, English L1 patterns, CEFR level awareness.',
                },
                {
                  letter: 'A · Ability',
                  text: 'Adjusting your own language level, giving clear instructions, multi-role agility.',
                },
                {
                  letter: 'S · Skills',
                  text: 'Designing authentic tasks, using CCQs, reducing TTT, timing delayed feedback.',
                },
                {
                  letter: 'H · Habits',
                  text: 'Warm rapport, starting with a linked warmer, reflecting after every lesson.',
                },
              ].map((k) => (
                <div key={k.letter} className="rounded-xl bg-desk/60 border border-hairline p-4">
                  <p className="font-semibold text-ink">{k.letter}</p>
                  <p className="text-ink-muted mt-1 leading-relaxed">{k.text}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-3">
            <h2 className="font-serif text-[20px] text-ink">
              High-Impact Learner Strategies to Teach &amp; Praise (Ch. 8)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
              {LEARNER_STRATEGIES.map((s) => (
                <div key={s.name} className="rounded-xl border border-hairline p-4 space-y-1">
                  <p className="text-xs font-semibold text-ink">{s.name}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'examples' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-4">
            <div>
              <h2 className="font-serif text-[22px] text-ink">
                AI Calibration Rules (BumbleNote Corpus &amp; 150-Hour TEFL)
              </h2>
              <p className="text-xs text-ink-subtle mt-0.5">
                These five calibration safeguards are automatically injected into every audio and transcript analysis alongside matched CEFR exemplars.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {CALIBRATION_RULES.map((item) => (
                <div
                  key={item.title}
                  className="rounded-xl border border-hairline bg-desk/35 p-4 space-y-1.5"
                >
                  <p className="text-xs font-semibold text-ink">{item.title}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">{item.rule}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-hairline p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-[22px] text-ink">
                  Golden Calibration Exemplars
                </h2>
                <p className="text-xs text-ink-subtle mt-0.5">
                  Real lesson benchmarks across A1–B2 that anchor Recap by Bibi’s level grading, error-only grammar, and heard-vs-target pronunciation cues.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-desk/60 border border-hairline rounded-lg">
                {(['ALL', 'A1', 'A2', 'B1', 'B2'] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setCefrFilter(tier)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                      cefrFilter === tier
                        ? 'bg-ink text-white'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    {tier === 'ALL' ? 'All' : tier}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {filteredExemplars.map((ex) => (
                <article
                  key={ex.id}
                  className="rounded-xl border border-hairline bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-hairline pb-3">
                    <div>
                      <h3 className="font-serif text-lg text-ink">{ex.title}</h3>
                      <p className="text-xs text-ink-muted mt-0.5">{ex.context}</p>
                    </div>
                    <div className="text-right text-[11px] text-ink-subtle tabular-nums shrink-0">
                      <p className="font-semibold text-ink">
                        {ex.cefr} · {ex.englishVariant}
                      </p>
                      <p>{ex.sttRatio}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-xl bg-cream/65 border border-[#ecd99b]/80 p-4 space-y-2.5">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#7a5a10]">
                        Error-only grammar benchmark
                      </p>
                      {ex.grammarSample.map((g, idx) => (
                        <div key={`${ex.id}-g-${idx}`} className="text-xs space-y-0.5">
                          <p className="text-ink-subtle">Said: {g.said}</p>
                          <p className="font-semibold text-ink">Correct: {g.correct}</p>
                          <p className="text-ink-muted">{g.explanation}</p>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl bg-mist/60 border border-mist-line p-4 space-y-2.5">
                      <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#2d587a]">
                        Pronunciation &amp; lexis benchmark
                      </p>
                      {ex.pronunciationSample.length > 0 ? (
                        ex.pronunciationSample.map((p) => (
                          <div key={`${ex.id}-p-${p.word}`} className="text-xs space-y-0.5">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="font-semibold text-ink">{p.word}</span>
                              <span className="text-ink-subtle">{p.ipa}</span>
                              {p.heard && (
                                <span className="text-[11px] font-medium text-[#7a5a10] bg-white/80 px-1.5 py-0.5 rounded">
                                  Heard: “{p.heard}”
                                </span>
                              )}
                            </div>
                            <p className="text-ink-muted">{p.guide}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-ink-muted">
                          Clear spoken articulation throughout — prompt omits fake pronunciation errors.
                        </p>
                      )}
                      {ex.vocabSample[0] && (
                        <div className="pt-2 border-t border-mist-line/70 text-xs">
                          <span className="font-semibold text-ink">{ex.vocabSample[0].term}:</span>{' '}
                          <span className="text-ink-muted">{ex.vocabSample[0].definition}</span>{' '}
                          <span className="font-serif italic text-ink-subtle">
                            ({ex.vocabSample[0].example})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg bg-desk/50 px-4 py-3 text-xs space-y-1">
                    <p className="text-ink">
                      <span className="font-semibold">Coaching standard:</span> {ex.tutorNotesSample}
                    </p>
                    <p className="text-[#2d587a]">
                      <span className="font-semibold">Calibration takeaway:</span> {ex.calibrationTakeaway}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
