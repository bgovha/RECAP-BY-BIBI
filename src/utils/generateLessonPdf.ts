import { jsPDF } from 'jspdf';
import type { LessonNoteRecord, StudentRecord } from '../types';

const COLORS = {
  ink: [43, 35, 29] as const,
  inkMuted: [93, 83, 74] as const,
  inkSubtle: [120, 110, 101] as const,
  mist: [233, 241, 247] as const,
  mistLine: [198, 216, 229] as const,
  cream: [254, 246, 220] as const,
  hairline: [228, 224, 216] as const,
  yellow: [246, 201, 78] as const,
  linkBlue: [45, 88, 122] as const,
  white: [255, 255, 255] as const,
};

const PAGE_W = 612; // 8.5 in in pt
const PAGE_H = 792; // 11 in in pt
const MARGIN_X = 48;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

function drawRecapLogo(doc: jsPDF, x: number, y: number) {
  // Back soft-blue rounded note card
  doc.setFillColor(...COLORS.mist);
  doc.setDrawColor(...COLORS.ink);
  doc.setLineWidth(1.3);
  doc.roundedRect(x + 2, y + 2, 26, 26, 6, 6, 'FD');

  // Front warm-gold recap bubble
  doc.setFillColor(...COLORS.yellow);
  doc.setDrawColor(...COLORS.ink);
  doc.setLineWidth(1.3);
  doc.roundedRect(x + 9, y + 7, 25, 20, 5, 5, 'FD');
  // Small bubble tail triangle
  doc.setFillColor(...COLORS.yellow);
  doc.triangle(x + 15, y + 26.2, x + 22, y + 26.2, x + 15, y + 32.5, 'F');
  doc.line(x + 15, y + 26.8, x + 15, y + 32.5);
  doc.line(x + 15, y + 32.5, x + 21.8, y + 26.8);

  // Recap lines inside bubble
  doc.setLineWidth(1.4);
  doc.line(x + 14.5, y + 13.5, x + 28.5, y + 13.5);
  doc.line(x + 14.5, y + 18, x + 25.5, y + 18);
  doc.line(x + 14.5, y + 22.5, x + 21.5, y + 22.5);

  // Wordmark
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.ink);
  doc.text('RECAP BY BIBI', x + 18, y + 43, { align: 'center', charSpace: 1.0 });
}

function drawFooter(
  doc: jsPDF,
  tutorName: string,
  pageNumber: number,
  totalPages: number,
) {
  const footerY = PAGE_H - 36;
  doc.setDrawColor(...COLORS.hairline);
  doc.setLineWidth(0.75);
  doc.line(MARGIN_X, footerY - 14, PAGE_W - MARGIN_X, footerY - 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text(`Prepared by ${tutorName} with Recap by Bibi`, MARGIN_X, footerY);
  doc.text(`Page ${pageNumber} of ${totalPages}`, PAGE_W - MARGIN_X, footerY, {
    align: 'right',
  });
}

function measureBulletListHeight(
  doc: jsPDF,
  items: string[],
  textWidth: number,
  lineHeight: number,
  itemGap: number,
): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  let total = 0;
  items.forEach((item, idx) => {
    const lines = doc.splitTextToSize(item, textWidth);
    total += lines.length * lineHeight;
    if (idx < items.length - 1) total += itemGap;
  });
  return total;
}

export function generateLessonPdf(
  lesson: LessonNoteRecord,
  studentName: string,
  tutorName: string,
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  // PAGE 1: Header, Summary Cards, New Vocabulary
  drawRecapLogo(doc, MARGIN_X, 34);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text('LESSON NOTES', PAGE_W - MARGIN_X, 50, { align: 'right', charSpace: 1.1 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.ink);
  doc.text(lesson.date, PAGE_W - MARGIN_X, 64, { align: 'right' });

  doc.setFont('times', 'normal');
  doc.setFontSize(26);
  doc.setTextColor(...COLORS.ink);
  const titleLines = doc.splitTextToSize(lesson.title, CONTENT_W);
  doc.text(titleLines, MARGIN_X, 118);

  const subY = 118 + (titleLines.length - 1) * 28 + 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text(`${studentName}  \u00B7  with ${tutorName}`, MARGIN_X, subY);

  let canDoOffset = 0;
  if (lesson.ceflCanDo) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.inkSubtle);
    const canDoText = doc.splitTextToSize(`Can-Do aim: ${lesson.ceflCanDo}`, CONTENT_W)[0] || '';
    if (canDoText) {
      doc.text(canDoText, MARGIN_X, subY + 15);
      canDoOffset = 15;
    }
  }

  const ruleY = subY + 18 + canDoOffset;
  doc.setFillColor(...COLORS.mistLine);
  doc.roundedRect(MARGIN_X, ruleY, CONTENT_W, 3, 1.5, 1.5, 'F');

  const cardGap = 12;
  const statCardW = (CONTENT_W - cardGap * 2) / 3;
  const statCardH = 68;
  const statY = ruleY + 20;

  doc.setFillColor(...COLORS.mist);
  doc.roundedRect(MARGIN_X, statY, statCardW, statCardH, 8, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text('YOUR SPEAKING TIME', MARGIN_X + 14, statY + 18, { charSpace: 0.7 });
  doc.setFont('times', 'normal');
  doc.setFontSize(21);
  doc.setTextColor(...COLORS.ink);
  doc.text(`${lesson.speakingTimePercent}%`, MARGIN_X + 14, statY + 41);
  const barW = statCardW - 28;
  doc.setFillColor(...COLORS.white);
  doc.roundedRect(MARGIN_X + 14, statY + 51, barW, 4, 2, 2, 'F');
  doc.setFillColor(...COLORS.ink);
  doc.roundedRect(
    MARGIN_X + 14,
    statY + 51,
    Math.max(4, barW * (Math.min(100, Math.max(0, lesson.speakingTimePercent)) / 100)),
    4,
    2,
    2,
    'F',
  );

  const card2X = MARGIN_X + statCardW + cardGap;
  doc.setFillColor(...COLORS.mist);
  doc.roundedRect(card2X, statY, statCardW, statCardH, 8, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text('NEW WORDS', card2X + 14, statY + 18, { charSpace: 0.7 });
  doc.setFont('times', 'normal');
  doc.setFontSize(21);
  doc.setTextColor(...COLORS.ink);
  doc.text(String(lesson.newWordsCount), card2X + 14, statY + 41);

  const card3X = card2X + statCardW + cardGap;
  doc.setFillColor(...COLORS.mist);
  doc.roundedRect(card3X, statY, statCardW, statCardH, 8, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text('LESSON LENGTH', card3X + 14, statY + 18, { charSpace: 0.7 });
  doc.setFont('times', 'normal');
  doc.setFontSize(21);
  doc.setTextColor(...COLORS.ink);
  doc.text(lesson.lessonLength, card3X + 14, statY + 41);

  const vocabTitleY = statY + statCardH + 34;
  doc.setFont('times', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  doc.text('New vocabulary', MARGIN_X, vocabTitleY);

  const vocabGapX = 12;
  const vocabGapY = 10;
  const vocabCardW = (CONTENT_W - vocabGapX) / 2;
  const vocabCardH = 92;
  const vocabStartY = vocabTitleY + 16;

  lesson.vocabulary.slice(0, 8).forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = MARGIN_X + col * (vocabCardW + vocabGapX);
    const y = vocabStartY + row * (vocabCardH + vocabGapY);
    if (y + vocabCardH > PAGE_H - 56) return;

    doc.setDrawColor(...COLORS.hairline);
    doc.setLineWidth(0.9);
    doc.roundedRect(x, y, vocabCardW, vocabCardH, 8, 8, 'S');

    const innerW = vocabCardW - 28;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.4);
    doc.setTextColor(...COLORS.ink);
    doc.text(item.term, x + 14, y + 19);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.9);
    doc.setTextColor(...COLORS.inkMuted);
    const defLines = doc.splitTextToSize(item.definition, innerW).slice(0, 2);
    doc.text(defLines, x + 14, y + 34, { lineHeightFactor: 1.3 });

    const exY = y + 34 + defLines.length * 11.6 + 4;
    doc.setFont('times', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.inkSubtle);
    const exLines = doc.splitTextToSize(item.example, innerW).slice(0, 2);
    doc.text(exLines, x + 14, exY, { lineHeightFactor: 1.25 });
  });

  drawFooter(doc, tutorName, 1, 3);

  // PAGE 2: Grammar & Pronunciation
  doc.addPage();
  doc.setFont('times', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  doc.text('Grammar', MARGIN_X, 62);

  const gPadX = 20;
  const gPadY = 16;
  const gInnerW = CONTENT_W - gPadX * 2;
  const gItems = lesson.grammar.slice(0, 8);
  let gTotalH = gPadY * 2;
  const gBlocks = gItems.map((item) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.1);
    const saidLines = doc.splitTextToSize(`You said: ${item.said}`, gInnerW);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const corrLines = doc.splitTextToSize(`Correct: ${item.correct}`, gInnerW);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const expLines = doc.splitTextToSize(item.explanation, gInnerW);
    const blockH = saidLines.length * 12 + corrLines.length * 12.5 + expLines.length * 12 + 3;
    gTotalH += blockH + 10;
    return { saidLines, corrLines, expLines };
  });
  if (gItems.length > 0) gTotalH -= 10;

  doc.setFillColor(...COLORS.cream);
  doc.roundedRect(MARGIN_X, 76, CONTENT_W, Math.max(60, gTotalH), 10, 10, 'F');

  if (gBlocks.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text('No grammar errors recorded in this lesson — great accuracy!', MARGIN_X + gPadX, 110);
  }

  let gy = 76 + gPadY + 8;
  gBlocks.forEach((b) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.1);
    doc.setTextColor(...COLORS.inkSubtle);
    doc.text(b.saidLines, MARGIN_X + gPadX, gy, { lineHeightFactor: 1.28 });
    gy += b.saidLines.length * 12;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    doc.text(b.corrLines, MARGIN_X + gPadX, gy + 1, { lineHeightFactor: 1.28 });
    gy += b.corrLines.length * 12.5 + 1;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...COLORS.inkMuted);
    doc.text(b.expLines, MARGIN_X + gPadX, gy + 1, { lineHeightFactor: 1.28 });
    gy += b.expLines.length * 12 + 11;
  });

  let pY = Math.min(PAGE_H - 280, 76 + Math.max(60, gTotalH) + 30);
  doc.setFont('times', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  doc.text('Pronunciation', MARGIN_X, pY);
  pY += 14;

  lesson.pronunciation.slice(0, 3).forEach((item) => {
    const pCardH = 70;
    if (pY + pCardH > PAGE_H - 54) return;
    doc.setFillColor(...COLORS.mist);
    doc.roundedRect(MARGIN_X, pY, CONTENT_W, pCardH, 10, 10, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.6);
    doc.setTextColor(...COLORS.ink);
    doc.text(item.word, MARGIN_X + 18, pY + 20);

    const wordW = doc.getTextWidth(item.word);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.4);
    doc.setTextColor(...COLORS.inkSubtle);
    const ipaAndHeard = item.heard
      ? `${item.ipa}  ·  Heard: "${item.heard}"`
      : item.ipa;
    doc.text(ipaAndHeard, MARGIN_X + 26 + wordW, pY + 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.1);
    doc.setTextColor(...COLORS.inkMuted);
    const guideLines = doc.splitTextToSize(item.guide, CONTENT_W - 36).slice(0, 2);
    doc.text(guideLines, MARGIN_X + 18, pY + 35, { lineHeightFactor: 1.3 });

    const linkY = pY + 56;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...COLORS.linkBlue);
    const linkLabel = 'Hear it on Google';
    const url = `https://www.google.com/search?q=${encodeURIComponent(item.googleQuery || `how to pronounce ${item.word}`)}`;
    doc.textWithLink(linkLabel, MARGIN_X + 18, linkY, { url });
    const linkW = doc.getTextWidth(linkLabel);
    doc.setDrawColor(...COLORS.linkBlue);
    doc.setLineWidth(0.6);
    doc.line(MARGIN_X + 18, linkY + 1.5, MARGIN_X + 18 + linkW, linkY + 1.5);

    pY += pCardH + 10;
  });

  drawFooter(doc, tutorName, 2, 3);

  // PAGE 3: Feedback, Homework, Note from Tutor (NO private tutor coaching!)
  doc.addPage();
  const colGap = 18;
  const colW = (CONTENT_W - colGap) / 2;
  const rightColX = MARGIN_X + colW + colGap;

  doc.setFont('times', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  doc.text('What went well', MARGIN_X, 62);
  doc.text('Areas to improve', rightColX, 62);

  const bulletTextW = colW - 44;
  const wellItems = lesson.whatWentWell.slice(0, 4);
  const improveItems = lesson.areasToImprove.slice(0, 4);
  const leftH = measureBulletListHeight(doc, wellItems, bulletTextW, 13.8, 12);
  const rightH = measureBulletListHeight(doc, improveItems, bulletTextW, 13.8, 12);
  const feedbackBoxH = Math.max(120, Math.max(leftH, rightH) + 38);

  doc.setFillColor(...COLORS.mist);
  doc.roundedRect(MARGIN_X, 76, colW, feedbackBoxH, 10, 10, 'F');
  doc.setFillColor(...COLORS.cream);
  doc.roundedRect(rightColX, 76, colW, feedbackBoxH, 10, 10, 'F');

  const drawBullets = (items: string[], startX: number, startY: number) => {
    let y = startY;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    items.forEach((item) => {
      doc.setFillColor(...COLORS.ink);
      doc.circle(startX + 18, y - 3, 2, 'F');
      const lines = doc.splitTextToSize(item, bulletTextW);
      doc.text(lines, startX + 27, y, { lineHeightFactor: 1.45 });
      y += lines.length * 13.8 + 12;
    });
  };

  drawBullets(wellItems, MARGIN_X, 101);
  drawBullets(improveItems, rightColX, 101);

  const hwTitleY = 76 + feedbackBoxH + 38;
  doc.setFont('times', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  doc.text('Homework', MARGIN_X, hwTitleY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  const hwLines = doc.splitTextToSize(lesson.homework, CONTENT_W - 40);
  const hwBoxH = Math.max(66, hwLines.length * 14.5 + 34);

  doc.setFillColor(...COLORS.cream);
  doc.roundedRect(MARGIN_X, hwTitleY + 14, CONTENT_W, hwBoxH, 10, 10, 'F');
  doc.setTextColor(...COLORS.ink);
  doc.text(hwLines, MARGIN_X + 20, hwTitleY + 37, { lineHeightFactor: 1.48 });

  const noteTitleY = hwTitleY + 14 + hwBoxH + 40;
  doc.setFont('times', 'normal');
  doc.setFontSize(19);
  doc.setTextColor(...COLORS.ink);
  doc.text(`A note from ${tutorName}`, MARGIN_X, noteTitleY);

  doc.setDrawColor(...COLORS.hairline);
  doc.setLineWidth(0.9);
  doc.line(MARGIN_X, noteTitleY + 15, PAGE_W - MARGIN_X, noteTitleY + 15);

  doc.setFont('times', 'italic');
  doc.setFontSize(13);
  doc.setTextColor(...COLORS.ink);
  const noteLines = doc.splitTextToSize(lesson.tutorNote, CONTENT_W - 10);
  doc.text(noteLines, MARGIN_X, noteTitleY + 39, { lineHeightFactor: 1.5 });

  const sigY = noteTitleY + 39 + noteLines.length * 19.5 + 8;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text(`\u2014 ${tutorName}`, MARGIN_X, sigY);

  drawFooter(doc, tutorName, 3, 3);

  const safeStudent = studentName.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeTitle = lesson.title.slice(0, 32).replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`RecapByBibi_${safeStudent}_${safeTitle}.pdf`);
}

export function generateMonthlyReportPdf(
  student: StudentRecord,
  lessons: LessonNoteRecord[],
  monthLabel: string,
  tutorName: string,
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  drawRecapLogo(doc, MARGIN_X, 34);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.inkSubtle);
  doc.text('MONTHLY REPORT', PAGE_W - MARGIN_X, 50, { align: 'right', charSpace: 1.1 });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...COLORS.ink);
  doc.text(monthLabel, PAGE_W - MARGIN_X, 64, { align: 'right' });

  doc.setFont('times', 'normal');
  doc.setFontSize(26);
  doc.setTextColor(...COLORS.ink);
  doc.text(`${student.name} — Progress Summary`, MARGIN_X, 118);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(...COLORS.inkMuted);
  doc.text(
    `${student.level ? `Level ${student.level}  \u00B7  ` : ''}with ${tutorName}`,
    MARGIN_X,
    138,
  );

  doc.setFillColor(...COLORS.mistLine);
  doc.roundedRect(MARGIN_X, 156, CONTENT_W, 3, 1.5, 1.5, 'F');

  const cardGap = 12;
  const statCardW = (CONTENT_W - cardGap * 2) / 3;
  const statY = 176;
  const avgSpeaking =
    lessons.length > 0
      ? Math.round(lessons.reduce((sum, l) => sum + l.speakingTimePercent, 0) / lessons.length)
      : 0;
  const totalWords = lessons.reduce((sum, l) => sum + l.newWordsCount, 0);

  const stats = [
    { label: 'LESSONS', value: String(lessons.length) },
    { label: 'AVG SPEAKING TIME', value: `${avgSpeaking}%` },
    { label: 'WORDS TAUGHT', value: String(totalWords) },
  ];

  stats.forEach((s, i) => {
    const x = MARGIN_X + i * (statCardW + cardGap);
    doc.setFillColor(...COLORS.mist);
    doc.roundedRect(x, statY, statCardW, 64, 8, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.inkSubtle);
    doc.text(s.label, x + 14, statY + 18, { charSpace: 0.7 });
    doc.setFont('times', 'normal');
    doc.setFontSize(22);
    doc.setTextColor(...COLORS.ink);
    doc.text(s.value, x + 14, statY + 45);
  });

  let y = statY + 94;
  doc.setFont('times', 'normal');
  doc.setFontSize(18);
  doc.setTextColor(...COLORS.ink);
  doc.text('Lessons covered', MARGIN_X, y);
  y += 14;

  lessons.slice(0, 12).forEach((l) => {
    if (y > PAGE_H - 120) return;
    doc.setDrawColor(...COLORS.hairline);
    doc.setLineWidth(0.75);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 38, 6, 6, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...COLORS.ink);
    doc.text(l.title.slice(0, 62), MARGIN_X + 12, y + 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLORS.inkSubtle);
    doc.text(
      `Lesson ${l.lessonNumber}  \u00B7  ${l.date}  \u00B7  ${l.lessonLength}  \u00B7  ${l.newWordsCount} words  \u00B7  ${l.speakingTimePercent}% speaking`,
      MARGIN_X + 12,
      y + 30,
    );
    y += 46;
  });

  const openFocus = student.focusItems.filter((f) => f.status === 'open').slice(0, 5);
  if (openFocus.length > 0 && y < PAGE_H - 140) {
    y += 16;
    doc.setFont('times', 'normal');
    doc.setFontSize(18);
    doc.setTextColor(...COLORS.ink);
    doc.text('Key focus areas going forward', MARGIN_X, y);
    y += 16;

    doc.setFillColor(...COLORS.cream);
    const boxH = Math.max(48, openFocus.length * 18 + 24);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 8, 8, 'F');

    let fy = y + 20;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLORS.ink);
    openFocus.forEach((item) => {
      doc.text(`\u2022  ${item.text} (${item.lessonsCount} lesson${item.lessonsCount === 1 ? '' : 's'})`, MARGIN_X + 16, fy);
      fy += 18;
    });
  }

  drawFooter(doc, tutorName, 1, 1);
  const safeStudent = student.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const safeMonth = monthLabel.replace(/[^a-zA-Z0-9_-]+/g, '_');
  doc.save(`RecapByBibi_${safeStudent}_Monthly_${safeMonth}.pdf`);
}

