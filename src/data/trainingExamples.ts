import type { EnglishVariant } from '../types.ts';

export interface TrainingExemplar {
  id: string;
  title: string;
  cefr: 'A1' | 'A2' | 'B1' | 'B2';
  domain: 'everyday' | 'business' | 'technical' | 'grammar-focus';
  englishVariant: EnglishVariant;
  context: string;
  sttRatio: string;
  vocabSample: { term: string; definition: string; example: string }[];
  grammarSample: { said: string; correct: string; explanation: string }[];
  pronunciationSample: { word: string; heard?: string; ipa: string; guide: string }[];
  tutorNotesSample: string;
  calibrationTakeaway: string;
}

export const CALIBRATION_RULES: { title: string; rule: string }[] = [
  {
    title: 'ASR & Noisy Audio Safeguard',
    rule: 'Never invent grammar errors from obvious speech-to-text homophones, crosstalk, or connection dropouts. Only flag syntactic, tense, article, or preposition patterns clearly produced by the student.',
  },
  {
    title: 'Errors-Only Grammar + Self-Check Rule',
    rule: 'Include only genuine mistakes spoken verbatim by the student. Never place praise inside grammar. Pair every minimal correction with a short, memorable self-check rule.',
  },
  {
    title: 'Heard vs. Target Pronunciation',
    rule: 'Pair IPA matched to British or American English with what the student actually said ("heard", e.g., TEN-der -> tenant) and a jargon-free syllable/stress cue.',
  },
  {
    title: 'CEFR Level Calibration & 3-Lesson Drift',
    rule: 'Compare spoken output against the CEFR Global Scale independently of the student’s profile level so recurring drift (e.g., A2 holding B1 or A2 performing at B1) surfaces accurately.',
  },
  {
    title: 'Longitudinal Thread Continuity',
    rule: 'Cross-check open and resolved focus threads every lesson: celebrate genuine improvements by name, and flag if a previously resolved habit (such as articles or prepositions) resurfaced under pressure.',
  },
];

export const GOLDEN_EXEMPLARS: TrainingExemplar[] = [
  {
    id: 'sunny-a1-a2-everyday',
    title: 'A1/A2 · Reported speech & everyday storytelling',
    cefr: 'A1',
    domain: 'everyday',
    englishVariant: 'British English',
    context:
      'Profile A1 student producing connected A2-level turns about work experience, local travel, and holiday plans.',
    sttRatio: '47% student · 53% tutor',
    vocabSample: [
      {
        term: 'get in touch',
        definition: 'contact someone, especially after a long time',
        example: '“Contact someone, get in touch.”',
      },
      {
        term: 'overcome my fear',
        definition: 'deal with a worry or nervous feeling so it no longer stops you',
        example: '“I can overcome my fear.”',
      },
    ],
    grammarSample: [
      {
        said: 'takes us three days',
        correct: 'it takes us three days',
        explanation: 'Add a subject such as “it” before the verb “takes”.',
      },
      {
        said: 'usually they go to amusement park.',
        correct: 'usually they go to an amusement park.',
        explanation: 'Put “a” or “an” before a singular countable noun like “amusement park”.',
      },
      {
        said: 'I work almost three years.',
        correct: 'I’ve worked for almost three years.',
        explanation:
          'For something that started in the past and is still true, use the present perfect with “for”.',
      },
    ],
    pronunciationSample: [
      {
        word: 'developed',
        heard: 'de-VEL-op-ed',
        ipa: '/dɪˈvel.əpt/',
        guide: 'Keep the ending tight in three syllables, “di-VEL-upt” — do not pronounce an extra “-ed” syllable.',
      },
    ],
    tutorNotesSample:
      'Student profile sits at A1, yet spoken turns about Cape Town and three years of work sustain A2 accuracy when unhurried. Keep prioritising missing subjects (“it takes”) and “a/an” before singular nouns before introducing complex clauses.',
    calibrationTakeaway:
      'For A1–A2 learners, prioritise high-leverage missing subjects, basic articles, and past/duration tenses instead of nitpicking advanced style.',
  },
  {
    id: 'ahlam-a2-articles',
    title: 'A2 · Articles (a/an/the/no article) & countability',
    cefr: 'A2',
    domain: 'grammar-focus',
    englishVariant: 'British English',
    context:
      'Dedicated A2 accuracy lesson contrasting countable vs. uncountable nouns and celebrating resolved “a/an” slips.',
    sttRatio: '35% student · 65% tutor (focused drill lesson)',
    vocabSample: [
      {
        term: 'advice',
        definition: 'an opinion or suggestion about what someone should do',
        example: '“I need advice about the university course.”',
      },
      {
        term: 'sunscreen',
        definition: 'a cream that protects the skin from the sun',
        example: '“The sunscreen gives a white look.”',
      },
    ],
    grammarSample: [
      {
        said: 'I need an advice about the university course',
        correct: 'I need advice about the university course',
        explanation: '“Advice” is an uncountable noun, so it never takes “a” or “an”.',
      },
      {
        said: 'she is at the school',
        correct: 'she is at school',
        explanation: 'Institutions like “school” do not take “the” when you mean their normal purpose.',
      },
      {
        said: 'She is the only one student in her class who speak French',
        correct: 'She is the only student in her class who speaks French',
        explanation: 'With a singular subject like “she”, the verb needs third-person -s: “speaks”.',
      },
    ],
    pronunciationSample: [],
    tutorNotesSample:
      'Clear win on “a” vs. “an” (“an hour”, “an error”, “a university”) which was open previously — celebrate explicitly in What Went Well. Keep tracking uncountable nouns (“advice”, “AI”) and institution articles.',
    calibrationTakeaway:
      'Leave pronunciation empty if nothing stood out; celebrate solved open threads in What Went Well rather than inventing grammar praise.',
  },
  {
    id: 'kate-a2-everyday-en-gb',
    title: 'A2 · Everyday tenancy, neighbours & third-person -s (en-GB)',
    cefr: 'A2',
    domain: 'everyday',
    englishVariant: 'British English',
    context:
      'A2 learner telling stories about neighbours, food, and household problems using British English norms.',
    sttRatio: '60% student · 40% tutor',
    vocabSample: [
      {
        term: 'tenant',
        definition: 'a person who pays rent to live in a flat or house',
        example: '“He will be my tenant next month.”',
      },
    ],
    grammarSample: [
      {
        said: 'that old man know English',
        correct: 'that old man knows English',
        explanation: 'A singular third-person subject like “that old man” takes the -s ending on the verb.',
      },
      {
        said: 'I don’t listen him',
        correct: 'I don’t listen to him',
        explanation: '“Listen” needs “to” before a person or sound.',
      },
      {
        said: 'Everyone want to go to different restaurants',
        correct: 'Everyone wants to go to different restaurants',
        explanation: '“Everyone” is singular, so the verb takes an -s ending.',
      },
    ],
    pronunciationSample: [
      {
        word: 'tenant',
        heard: 'TEN-der',
        ipa: '/ˈten.ənt/',
        guide: 'Say it as two syllables, “TEN-unt”, with stress on the first syllable and a short, quiet second syllable.',
      },
      {
        word: 'pepper',
        heard: 'PAY-per',
        ipa: '/ˈpep.ə/',
        guide: 'Use a crisp short “e” sound like “pet” on the first syllable: “PEP-uh”, not “PAY-per”.',
      },
    ],
    tutorNotesSample:
      'Third-person singular -s (“knows”, “wants”) and “listen to” appeared multiple times during spontaneous storytelling. Next warmer should prompt Kate to retell a short story about two family members in the present simple.',
    calibrationTakeaway:
      'Record concrete "heard" phonetic approximations ("TEN-der", "PAY-per") and use British IPA (/ˈpep.ə/) when English variant is British English.',
  },
  {
    id: 'gilcemara-b1-business-en-gb',
    title: 'B1 · Business meetings, agreeing & disagreeing',
    cefr: 'B1',
    domain: 'business',
    englishVariant: 'British English',
    context:
      'Student listed at A2 demonstrating strong B1 workplace fluency during a high-pressure meeting role-play.',
    sttRatio: '65% student · 35% tutor',
    vocabSample: [
      {
        term: 'push back (on something)',
        definition: 'to politely disagree with or resist an idea',
        example: '“I have to push back slightly on that assumption.”',
      },
      {
        term: 'contribution margin',
        definition: 'the profit left after variable costs are subtracted from sales',
        example: '“We consider the impact on the contribution margin.”',
      },
    ],
    grammarSample: [
      {
        said: 'we need to think in the situation',
        correct: 'we need to think about the situation',
        explanation: 'After “think”, use the preposition “about”, not “in”.',
      },
      {
        said: 'our colleagues in Europe that is responsible for the system',
        correct: 'our colleagues in Europe who are responsible for the system',
        explanation: 'With a plural subject like “colleagues”, use “who” for people and “are”, not “is”.',
      },
    ],
    pronunciationSample: [
      {
        word: 'prejudice',
        heard: 'preh-ju-DIST',
        ipa: '/ˈpredʒ.ʊ.dɪs/',
        guide: 'Say it in three syllables, “PREJ-uh-diss” — there is no “d” sound at the end.',
      },
      {
        word: 'tangible',
        heard: 'a-TEN-ta-bul',
        ipa: '/ˈtæn.dʒɪ.bəl/',
        guide: 'Say “TAN-ji-bul”, stressing the first syllable — use a soft “j” sound in the middle, not a “t”.',
      },
    ],
    tutorNotesSample:
      'Profile is A2, but observed performance in workplace role-play clearly reaches B1: handled hedging (“push back slightly”), finance lexis, and avoided the earlier “avoid to go” slip (“I avoid going outside”). Keep drilling verb+preposition pairs.',
    calibrationTakeaway:
      'Capture authentic domain vocabulary verbatim from role-plays and note upward observedLevel drift cleanly in coaching.',
  },
  {
    id: 'oleksandr-b1-technical-en-gb',
    title: 'B1 · Technical micro-apartment design & noisy connection',
    cefr: 'B1',
    domain: 'technical',
    englishVariant: 'British English',
    context:
      'B1 technical learner explaining solar grids, insulation, and modular housing across heavy audio interruptions.',
    sttRatio: '60% student · 40% tutor',
    vocabSample: [
      {
        term: 'landfill',
        definition: 'a site where waste material is buried',
        example: '“So landfills is a place where all our rubbish goes.”',
      },
      {
        term: 'buffer',
        definition: 'to absorb or soften the impact of sudden peaks or changes',
        example: '“It’s difficult for central grid systems to buffer these peaks.”',
      },
    ],
    grammarSample: [
      {
        said: 'it exists a special recycling factories',
        correct: 'there are special recycling factories',
        explanation: 'Use “there is/are” to state that something exists, not “it exists”.',
      },
      {
        said: 'I can separate to the timbers',
        correct: 'I can separate it into timber',
        explanation: '“Timber” is uncountable here (no plural -s), and “separate” takes “into”.',
      },
    ],
    pronunciationSample: [
      {
        word: 'recycled',
        heard: 'RE-sy-klo',
        ipa: '/ˌriːˈsaɪ.kəld/',
        guide: 'Say it in three syllables ending in a clear “d” sound: “ri-SY-kuld”, not “recyclo”.',
      },
    ],
    tutorNotesSample:
      'Despite heavy connection dropouts, student sustained long technical turns and resolved the previous lesson’s verb confusion (“repurpose / reuse / reclaimed / modular”). Newly emerged pattern: “it is / it exists” instead of existential “there is / there are”.',
    calibrationTakeaway:
      'Ignore connection glitches and ASR fragments; isolate the single highest-value recurring syntactic pattern instead.',
  },
  {
    id: 'francesco-b1-tech-en-us',
    title: 'B1 · Explaining a CNN model & technical trade-offs (en-US)',
    cefr: 'B1',
    domain: 'technical',
    englishVariant: 'American English',
    context:
      'B1 computer vision engineer practising project demos in American English.',
    sttRatio: '64% student · 36% tutor',
    vocabSample: [
      {
        term: 'trade-offs',
        definition: 'a balance achieved between two desirable but opposing features',
        example: '“I think one of the main trade-offs was the ease of use.”',
      },
    ],
    grammarSample: [
      {
        said: 'a model that calculate',
        correct: 'a model that calculates',
        explanation: 'After “that” with a singular subject (“a model”), add -s to the verb: “calculates”.',
      },
      {
        said: 'a list of operations related with that image',
        correct: 'a list of operations related to that image',
        explanation: 'After “related”, always use “to”, not “with”: “related to”.',
      },
    ],
    pronunciationSample: [
      {
        word: 'architecture',
        heard: 'ar-ki-TEK-choor',
        ipa: '/ˈɑːr.kɪ.tek.tʃər/',
        guide: 'Stress the first syllable “AR-ki-tek-cher” and soften the final syllable.',
      },
    ],
    tutorNotesSample:
      'Strong technical storytelling; keep coachable focus on singular relative-clause agreement (“model that calculates”) and fixed prepositions (“related to”, “focus on”).',
    calibrationTakeaway:
      'Use American English IPA (/ˈɑːr.../, rhotic endings) and American spelling when the student’s preference is American English.',
  },
  {
    id: 'ola-b2-moving-house',
    title: 'B2 · Moving house, idioms & article relapses',
    cefr: 'B2',
    domain: 'everyday',
    englishVariant: 'British English',
    context:
      'Fluent B2 learner (74% STT) narrating nuanced personal stories with idioms, where previously resolved articles resurfaced.',
    sttRatio: '74% student · 26% tutor',
    vocabSample: [
      {
        term: 'every cloud has its silver lining',
        definition: 'there is always something positive even inside a difficult situation',
        example: '“But you know, every cloud has its silver lining.”',
      },
      {
        term: 'a bit under the weather',
        definition: 'feeling slightly unwell or low in energy',
        example: '“But today I am feeling weak and a bit under the weather.”',
      },
    ],
    grammarSample: [
      {
        said: 'we’d like to have only one room where it’s totally mess',
        correct: 'we’d like to have only one room where it’s totally messy',
        explanation: 'After “totally”, you need an adjective (“messy”), not the noun “mess”.',
      },
      {
        said: 'in order to goes perfectly',
        correct: 'in order to go perfectly',
        explanation: 'After “to” in an infinitive, use the plain base verb with no -s or -es.',
      },
      {
        said: 'a problem with exact term',
        correct: 'a problem with the exact term',
        explanation: 'Before a specific singular noun phrase (“exact term”), include “the”.',
      },
    ],
    pronunciationSample: [],
    tutorNotesSample:
      'Holding firmly at B2 with natural idioms and 74% STT. However, the articles thread (listed as Stopped Coming Up earlier) resurfaced (“with exact term”, “very comfortable tool”) — flag for re-opening alongside the new to-infinitive slip (“to goes”, “assemble to”).',
    calibrationTakeaway:
      'For B2 learners, still catch subtle recurring article drops and infinitive slips without dampening conversational flow.',
  },
];

export function selectTrainingExemplars(params: {
  studentLevel?: string;
  englishVariant?: string;
  studentGoals?: string;
}): TrainingExemplar[] {
  const levelUpper = (params.studentLevel || '').toUpperCase();
  const variant = params.englishVariant === 'American English' ? 'American English' : 'British English';
  const goalsLower = (params.studentGoals || '').toLowerCase();

  const wantsTech = /\b(tech|software|ai|ml|data|engineer|code|developer|cnn|demo|it)\b/.test(goalsLower);
  const wantsBusiness = /\b(work|job|business|meeting|interview|finance|manager|sales|career|office)\b/.test(goalsLower);

  const scored = GOLDEN_EXEMPLARS.map((ex) => {
    let score = 0;
    if (levelUpper.includes(ex.cefr)) score += 6;
    else if (
      (levelUpper.includes('A1') && ex.cefr === 'A2') ||
      (levelUpper.includes('A2') && (ex.cefr === 'A1' || ex.cefr === 'B1')) ||
      (levelUpper.includes('B1') && (ex.cefr === 'A2' || ex.cefr === 'B2')) ||
      (levelUpper.includes('B2') && ex.cefr === 'B1') ||
      (levelUpper.includes('C') && ex.cefr === 'B2')
    ) {
      score += 3;
    }

    if (ex.englishVariant === variant) score += 2;
    if (wantsTech && ex.domain === 'technical') score += 4;
    if (wantsBusiness && ex.domain === 'business') score += 4;
    if (!wantsTech && !wantsBusiness && ex.domain === 'everyday') score += 2;

    return { ex, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((s) => s.ex);
}

export function formatExemplarsForPrompt(exemplars: TrainingExemplar[]): string {
  return exemplars
    .map((ex, i) => {
      const vocabText = ex.vocabSample
        .map((v) => `  * term: "${v.term}" | def: "${v.definition}" | real quote: ${v.example}`)
        .join('\n');
      const gramText = ex.grammarSample
        .map((g) => `  * said: "${g.said}" -> correct: "${g.correct}" | why: "${g.explanation}"`)
        .join('\n');
      const pronText =
        ex.pronunciationSample.length > 0
          ? ex.pronunciationSample
              .map(
                (p) =>
                  `  * word: "${p.word}"${p.heard ? ` | heard: "${p.heard}"` : ''} | ipa: ${p.ipa} | guide: "${p.guide}"`,
              )
              .join('\n')
          : '  * (empty when no clear pronunciation difficulties occurred)';
      return [
        `GOLDEN EXEMPLAR ${i + 1} [${ex.title} · ${ex.englishVariant} · ${ex.sttRatio}]:`,
        `Context: ${ex.context}`,
        `Vocabulary style:\n${vocabText}`,
        `Grammar mistakes-only style:\n${gramText}`,
        `Pronunciation style:\n${pronText}`,
        `Tutor coaching style: ${ex.tutorNotesSample}`,
      ].join('\n');
    })
    .join('\n\n');
}
