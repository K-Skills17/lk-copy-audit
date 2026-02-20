import { useState, useMemo } from "react";
import { jsPDF } from "jspdf";

// ══════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ══════════════════════════════════════════════════════════════════════════

const BANNED_WORDS = [
  { word: "very", reason: "Empty intensifier" },
  { word: "really", reason: "Empty intensifier" },
  { word: "truly", reason: "Empty intensifier" },
  { word: "revolutionary", reason: "Overused, triggers skepticism" },
  { word: "game-changing", reason: "Overused, triggers skepticism" },
  { word: "game changing", reason: "Overused, triggers skepticism" },
  { word: "world-class", reason: "Unprovable, generic" },
  { word: "world class", reason: "Unprovable, generic" },
  { word: "best-in-class", reason: "Unprovable, generic" },
  { word: "best in class", reason: "Unprovable, generic" },
  { word: "solutions", reason: "Corporate jargon" },
  { word: "leverage", reason: "Corporate jargon — use 'use'" },
  { word: "synergy", reason: "Corporate jargon" },
  { word: "synergies", reason: "Corporate jargon" },
  { word: "utilize", reason: "Pretentious — use 'use'" },
  { word: "utilise", reason: "Pretentious — use 'use'" },
  { word: "in order to", reason: "Wordy — just use 'to'" },
  { word: "click here", reason: "Vague CTA, accessibility concern" },
  { word: "at the end of the day", reason: "Cliché" },
  { word: "we are passionate about", reason: "Self-serving" },
  { word: "we're passionate about", reason: "Self-serving" },
  { word: "in today's fast-paced world", reason: "AI-voice cliché" },
  { word: "in today's digital age", reason: "AI-voice cliché" },
  { word: "in today's rapidly evolving", reason: "AI-voice cliché" },
  { word: "it's important to note", reason: "AI-voice filler" },
  { word: "it is important to note", reason: "AI-voice filler" },
  { word: "needless to say", reason: "If needless, don't say it" },
  { word: "think outside the box", reason: "Cliché" },
  { word: "cutting-edge", reason: "Overused, unspecific" },
  { word: "cutting edge", reason: "Overused, unspecific" },
  { word: "state-of-the-art", reason: "Overused, unspecific" },
  { word: "state of the art", reason: "Overused, unspecific" },
  { word: "innovative", reason: "Show innovation, don't claim it" },
  { word: "robust", reason: "Corporate jargon" },
  { word: "seamless", reason: "Overused — be specific" },
  { word: "holistic", reason: "Corporate jargon" },
  { word: "paradigm", reason: "Corporate jargon" },
  { word: "disruptive", reason: "Overused" },
  { word: "amazing", reason: "Vague — replace with proof" },
  { word: "incredible", reason: "Literally means 'not credible'" },
];

const WEAK_CTAS = ["submit", "click here", "learn more", "read more", "sign up", "buy now", "order now", "subscribe", "register", "enter"];
const STRONG_CTA_VERBS = ["get", "claim", "unlock", "start", "discover", "grab", "reserve", "download", "access", "join", "secure", "activate", "try"];
const PASSIVE_INDICATORS = ["was ", "were ", "been ", "being ", "is being ", "was being ", "are being ", "has been ", "have been ", "had been ", "will be ", "will have been ", "is made ", "was made ", "is done ", "was done ", "is given ", "was given "];
const POWER_WORDS = ["free", "new", "you", "your", "because", "instantly", "proven", "secret", "now", "guaranteed", "discover", "save", "results", "exclusive", "limited", "bonus", "insider", "unlock", "transform", "breakthrough", "imagine", "finally"];

const COPY_TYPES = ["Landing Page", "Homepage", "Product Page", "About Page", "Blog Post", "Sales Page", "Facebook/Instagram Ad", "Google Search Ad", "LinkedIn Ad", "Email", "Social Post", "Video Script", "Other"];
const AWARENESS_LEVELS = ["Unaware", "Problem-Aware", "Solution-Aware", "Product-Aware", "Most Aware"];
const FUNNEL_STAGES = ["TOFU (Awareness)", "MOFU (Consideration)", "BOFU (Decision)", "Post-Purchase"];

// ══════════════════════════════════════════════════════════════════════════
// LOCAL ANALYSIS ENGINE
// ══════════════════════════════════════════════════════════════════════════

function countSyllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const m = w.match(/[aeiouy]{1,2}/g);
  return m ? m.length : 1;
}

function fleschKincaid(text) {
  const sents = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const words = text.split(/\s+/).filter(w => w.replace(/[^a-zA-Z]/g, "").length > 0);
  if (!sents.length || !words.length) return { grade: 0, score: 0 };
  const syllables = words.reduce((s, w) => s + countSyllables(w), 0);
  const asl = words.length / sents.length;
  const asw = syllables / words.length;
  return { grade: Math.max(0, Math.round((0.39 * asl + 11.8 * asw - 15.59) * 10) / 10), score: Math.round((206.835 - 1.015 * asl - 84.6 * asw) * 10) / 10 };
}

function findBannedWords(text) {
  const found = [];
  BANNED_WORDS.forEach(({ word, reason }) => {
    const rx = new RegExp(`\\b${word.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}\\b`, "gi");
    let m; while ((m = rx.exec(text)) !== null) found.push({ word: m[0], reason, index: m.index });
  });
  return found;
}

function analyzeCTA(text) {
  const lower = text.toLowerCase();
  const issues = [], strengths = [];
  WEAK_CTAS.forEach(c => { if (lower.includes(c)) issues.push(`Weak CTA: "${c}" — replace with benefit-oriented language`); });
  STRONG_CTA_VERBS.forEach(v => { if (new RegExp(`\\b${v}\\b`, "i").test(lower)) strengths.push(`Strong CTA verb: "${v}"`); });
  return { issues, strengths };
}

function analyzeStructure(text) {
  const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
  const words = text.split(/\s+/).filter(w => w.length > 0);
  return {
    paragraphs: paragraphs.length, sentences: sentences.length, words: words.length,
    avgSentenceLength: sentences.length > 0 ? Math.round(words.length / sentences.length * 10) / 10 : 0,
    longParagraphs: paragraphs.filter(p => p.split(/[.!?]+/).filter(s => s.trim().length > 0).length > 4).length,
    longSentences: sentences.filter(s => s.split(/\s+/).length > 25).length,
    shortSentenceRatio: sentences.length > 0 ? Math.round(sentences.filter(s => s.split(/\s+/).length <= 8).length / sentences.length * 100) : 0,
    exclamations: (text.match(/!/g) || []).length,
    questions: (text.match(/\?/g) || []).length,
    passiveCount: PASSIVE_INDICATORS.reduce((c, ind) => c + (text.match(new RegExp(ind.trimEnd() + "\\s", "gi")) || []).length, 0),
    get passiveRatio() { return this.sentences > 0 ? Math.round(this.passiveCount / this.sentences * 100) : 0; },
    powerWordCount: POWER_WORDS.reduce((c, pw) => c + (text.match(new RegExp(`\\b${pw}\\b`, "gi")) || []).length, 0),
    get powerWordDensity() { return this.words > 0 ? Math.round(this.powerWordCount / this.words * 1000) / 10 : 0; },
  };
}

function scorePrinciples(text, struct, read, banned, cta, copyType, awareness) {
  const scores = [];
  let p;
  p = 70; if (cta.strengths.length >= 1) p += 15; if (cta.issues.length > 1) p -= 20; if (struct.words < 20) p = 50;
  scores.push({ id: 1, name: "One Reader, One Message, One CTA", score: Math.min(100, Math.max(0, p)), tip: cta.issues.length > 0 ? "Multiple weak CTAs — focus on a single, strong call-to-action." : "Ensure a single, clear CTA." });

  const fl = text.split(/[\n.!?]/)[0] || "";
  p = 60; if (fl.length > 10 && fl.length < 120) p += 15;
  const hasNum = /\d/.test(fl), hasPW = POWER_WORDS.some(w => new RegExp(`\\b${w}\\b`, "i").test(fl));
  if (hasNum) p += 8; if (/\?/.test(fl)) p += 5; if (hasPW) p += 12;
  scores.push({ id: 2, name: "Headline / Hook Strength", score: Math.min(100, Math.max(0, p)), tip: `${fl.length} chars. ${hasNum ? "✓ Number. " : "Add a number. "}${hasPW ? "✓ Power word." : "Add a power word."}` });

  const youC = (text.match(/\byou\b|\byour\b|\byou're\b|\byou'll\b/gi) || []).length;
  const weC = (text.match(/\bwe\b|\bour\b|\bwe're\b|\bwe'll\b/gi) || []).length;
  p = 60; if (struct.words > 0) { if (youC / struct.words > weC / struct.words * 1.5) p += 25; else if (weC > youC) p -= 15; if (youC / struct.words > 0.03) p += 10; }
  scores.push({ id: 3, name: "Reader-Centric (You vs We)", score: Math.min(100, Math.max(0, p)), tip: `You/Your: ${youC}x. We/Our: ${weC}x. ${youC > weC ? "✓ Reader-focused." : "Shift to 'you' and 'your.'"}` });

  const nums = (text.match(/\b\d[\d,.]*%?\b/g) || []).length;
  const hasTF = /\b(days?|weeks?|months?|hours?|years?|quarter)\b/i.test(text);
  p = 50; if (nums >= 3) p += 25; else if (nums >= 1) p += 15; if (hasTF) p += 15; if (banned.length === 0) p += 10;
  scores.push({ id: 4, name: "Specificity & Credibility", score: Math.min(100, Math.max(0, p)), tip: `${nums} numbers. ${hasTF ? "✓ Timeframe." : "Add timeframes."} ${banned.length} banned words.` });

  p = 50; if (read.grade <= 8) p += 30; else if (read.grade <= 10) p += 15; else p -= 10;
  if (/\b(don't|won't|can't|isn't|it's|you're|they're|we're|you'll|that's|here's)\b/i.test(text)) p += 15;
  scores.push({ id: 5, name: "Conversational Clarity", score: Math.min(100, Math.max(0, p)), tip: `Grade ${read.grade} (target 6–8). Flesch ${read.score}/100.` });

  scores.push({ id: 6, name: "Framework Application", score: null, tip: `Manual: Is structure PAS/AIDA/4Ps/BAB/QUEST? Match to ${awareness} + ${copyType}.` });

  const proof = /\b(testimonial|review|case study|percent|%|\d+\+?\s*(customers?|users?|clients?|companies|people)|rated|stars?|award|certified|featured in|as seen)\b/i.test(text);
  p = 40; if (proof) p += 35; if (nums >= 2) p += 15;
  scores.push({ id: 7, name: "Social Proof Presence", score: Math.min(100, Math.max(0, p)), tip: proof ? "✓ Proof indicators found." : "No proof. Add testimonials, stats, case studies." });

  const obj = /\b(guarantee|money.back|risk.free|no.obligation|free trial|cancel anytime|no credit card|no contract|even if|FAQ)\b/i.test(text);
  p = 40; if (obj) p += 35; if (/\b(but|however|even if|what if)\b/i.test(text)) p += 10;
  scores.push({ id: 8, name: "Objection Handling", score: Math.min(100, Math.max(0, p)), tip: obj ? "✓ Objection handling detected." : "Address: time, cost, trust, relevance, urgency." });

  const cur = /\b(here's why|the reason|secret|what if|imagine|but first|surprising|unexpected|little.known|turns out)\b/i.test(text);
  p = 50; if (cur) p += 30; if (struct.questions >= 1) p += 15;
  scores.push({ id: 9, name: "Curiosity & Open Loops", score: Math.min(100, Math.max(0, p)), tip: `${struct.questions} questions. ${cur ? "✓ Curiosity triggers." : "Add open loops or provocative questions."}` });

  p = 60; if (struct.longParagraphs > struct.paragraphs * 0.3) p -= 20; if (struct.avgSentenceLength > 20) p -= 15; if (struct.shortSentenceRatio > 20) p += 15; if (struct.paragraphs >= 3) p += 10;
  scores.push({ id: 10, name: "Formatting & Scannability", score: Math.min(100, Math.max(0, p)), tip: `${struct.longParagraphs} long paragraphs. Avg sentence: ${struct.avgSentenceLength}w.` });

  p = 50; if (cta.strengths.length > 0) p += 30; if (cta.issues.length > 0) p -= 20;
  scores.push({ id: 11, name: "CTA Strength", score: Math.min(100, Math.max(0, p)), tip: cta.strengths.length > 0 ? `✓ Strong: ${cta.strengths.map(s => s.split('"')[1]).join(", ")}` : "No strong CTA verbs. Use: get, claim, unlock, start, discover." });

  scores.push({ id: 12, name: "Test Readiness", score: null, tip: "Manual: 3+ headline variants? Success metric defined?" });
  return scores;
}

function runLocalAnalysis(text, copyType, awareness) {
  const read = fleschKincaid(text), banned = findBannedWords(text), cta = analyzeCTA(text), struct = analyzeStructure(text);
  const principles = scorePrinciples(text, struct, read, banned, cta, copyType, awareness);
  const scored = principles.filter(s => s.score !== null);
  return { readability: read, bannedWords: banned, ctaAnalysis: cta, structure: struct, principles, overall: scored.length ? Math.round(scored.reduce((s, p) => s + p.score, 0) / scored.length) : 0 };
}

// ══════════════════════════════════════════════════════════════════════════
// URL AUDIT — calls our /api/audit serverless function
// ══════════════════════════════════════════════════════════════════════════

async function auditURL(url, copyType, awareness, funnel, onProgress) {
  onProgress("Sending URL to AI for analysis...");
  try {
    const res = await fetch("/api/audit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, copyType, awareness, funnel }),
    });

    onProgress("AI is scanning the website...");
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || `Server error: ${res.status}`);
    }

    onProgress("Done!");
    return { success: true, data };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// ══════════════════════════════════════════════════════════════════════════
// PDF REPORT GENERATION
// ══════════════════════════════════════════════════════════════════════════

async function generateReport(localResult, aiResult, currentPage, url, copyType, awareness, funnel, mode, copy) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = 210, H = 297, M = 18;
  const CW = W - M * 2; // content width
  let y = 0;

  const BLUE = [79, 107, 246];
  const DARK = [6, 10, 19];
  const GREEN = [16, 185, 129];
  const YELLOW = [245, 158, 11];
  const RED = [239, 68, 68];
  const GRAY = [100, 116, 139];
  const WHITE = [248, 250, 252];
  const LTGRAY = [226, 232, 240];

  const scoreColor = (s) => s >= 80 ? GREEN : s >= 60 ? YELLOW : RED;

  function addPage() { doc.addPage(); y = M; }
  function checkSpace(needed) { if (y + needed > H - 20) addPage(); }

  function drawText(text, x, yPos, size, color, style = "normal") {
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.setFont("helvetica", style);
    doc.text(text, x, yPos);
  }

  function drawWrappedText(text, x, yPos, maxW, size, color, style = "normal", lineH = null) {
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.setFont("helvetica", style);
    const lh = lineH || size * 0.5;
    const lines = doc.splitTextToSize(text, maxW);
    lines.forEach((line, i) => {
      checkSpace(lh);
      doc.text(line, x, yPos + i * lh);
    });
    return yPos + lines.length * lh;
  }

  function drawBar(x, yPos, w, h, score, maxScore = 100) {
    doc.setFillColor(30, 35, 55);
    doc.roundedRect(x, yPos, w, h, 1, 1, "F");
    const fillW = Math.max(0, (score / maxScore) * w);
    const c = scoreColor(score);
    doc.setFillColor(...c);
    doc.roundedRect(x, yPos, fillW, h, 1, 1, "F");
  }

  // ─── COVER PAGE ───
  doc.setFillColor(...DARK);
  doc.rect(0, 0, W, H, "F");

  // Accent bar
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 4, "F");

  y = 60;
  drawText("LK DIGITAL", M, y, 14, BLUE, "bold");
  y += 12;
  drawText("COPY AUDIT REPORT", M, y, 28, WHITE, "bold");
  y += 14;

  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.8);
  doc.line(M, y, M + 60, y);
  y += 14;

  if (url && mode === "url") {
    drawText("URL Audited:", M, y, 10, GRAY);
    y += 6;
    drawText(url, M, y, 11, LTGRAY, "bold");
    y += 10;
  }

  drawText("Copy Type: " + copyType, M, y, 10, GRAY); y += 6;
  drawText("Awareness Level: " + awareness, M, y, 10, GRAY); y += 6;
  drawText("Funnel Stage: " + funnel, M, y, 10, GRAY); y += 14;

  const overallScore = currentPage?.overall_score ?? localResult?.overall ?? 0;
  const gradeInfo = overallScore >= 90 ? "A — Elite Copy" : overallScore >= 80 ? "B+ — Strong" : overallScore >= 70 ? "B — Needs Refinement" : overallScore >= 60 ? "C — Revise" : "D — Rewrite Required";

  // Score circle
  const cx = M + 25, cy = y + 25;
  doc.setFillColor(15, 20, 40);
  doc.circle(cx, cy, 22, "F");
  doc.setDrawColor(...scoreColor(overallScore));
  doc.setLineWidth(2.5);
  doc.circle(cx, cy, 20, "S");
  drawText(String(overallScore), cx - (overallScore >= 100 ? 10 : overallScore >= 10 ? 7 : 4), cy + 5, 22, scoreColor(overallScore), "bold");
  drawText("/100", cx - 6, cy + 12, 8, GRAY);

  drawText("Overall Score", cx + 32, cy - 8, 12, LTGRAY);
  drawText(gradeInfo, cx + 32, cy + 2, 16, scoreColor(overallScore), "bold");

  if (localResult) {
    drawText(localResult.structure.words + " words  |  Grade " + localResult.readability.grade + " reading level  |  " + localResult.bannedWords.length + " banned words", cx + 32, cy + 14, 9, GRAY);
  }

  y = cy + 40;

  drawText("Generated: " + new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }), M, H - 20, 9, GRAY);
  drawText("LK Digital Copy Audit Engine v2.0", M, H - 14, 9, GRAY);

  // ─── PAGE 2: 12 PRINCIPLES SCORECARD ───
  addPage();

  doc.setFillColor(...DARK);
  doc.rect(0, 0, W, H, "F");
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 2, "F");

  y = M;
  drawText("12 PRINCIPLES SCORECARD", M, y, 16, WHITE, "bold");
  y += 4;
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.5);
  doc.line(M, y, M + 50, y);
  y += 10;

  const principles = currentPage?.principle_scores || localResult?.principles || [];
  principles.forEach((p) => {
    checkSpace(18);
    const rowY = y;

    // Principle ID badge
    doc.setFillColor(25, 30, 50);
    doc.roundedRect(M, rowY - 4, 10, 7, 1, 1, "F");
    drawText("P" + String(p.id).padStart(2, "0"), M + 1.5, rowY + 1, 7, GRAY, "bold");

    // Name
    drawText(p.name, M + 14, rowY + 1, 9, LTGRAY, "bold");

    // Score
    if (p.score !== null) {
      const sc = scoreColor(p.score);
      drawText(String(p.score), W - M - 8, rowY + 1, 10, sc, "bold");
      drawBar(M + 14, rowY + 4, CW - 28, 2.5, p.score);
    } else {
      drawText("Manual", W - M - 14, rowY + 1, 8, GRAY);
    }

    y = rowY + 6;

    // Finding/tip
    const tipText = p.finding || p.tip || "";
    if (tipText) {
      y = drawWrappedText(tipText, M + 14, y + 2, CW - 18, 7.5, GRAY, "normal", 3.5);
      y += 1;
    }

    // Fix suggestion
    if (p.fix) {
      checkSpace(10);
      y = drawWrappedText("Fix: " + p.fix, M + 14, y + 1, CW - 18, 7.5, BLUE, "italic", 3.5);
      y += 1;
    }

    y += 4;
  });

  // ─── PAGE 3: WORD AUDIT & STATS ───
  addPage();
  doc.setFillColor(...DARK);
  doc.rect(0, 0, W, H, "F");
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, W, 2, "F");

  y = M;
  drawText("WORD AUDIT & STATISTICS", M, y, 16, WHITE, "bold");
  y += 4;
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.5);
  doc.line(M, y, M + 50, y);
  y += 12;

  if (localResult) {
    // Banned Words
    drawText("BANNED WORDS FOUND (" + localResult.bannedWords.length + ")", M, y, 10, localResult.bannedWords.length > 0 ? RED : GREEN, "bold");
    y += 7;

    if (localResult.bannedWords.length === 0) {
      drawText("No banned words detected — clean copy.", M + 4, y, 9, GREEN);
      y += 8;
    } else {
      localResult.bannedWords.forEach((bw) => {
        checkSpace(8);
        drawText('"' + bw.word + '"', M + 4, y, 9, [...RED], "bold");
        drawText("— " + bw.reason, M + 4 + doc.getTextWidth('"' + bw.word + '"  '), y, 8, GRAY);
        y += 5;
      });
      y += 4;
    }

    // CTA Analysis
    checkSpace(20);
    drawText("CTA ANALYSIS", M, y, 10, WHITE, "bold");
    y += 7;

    localResult.ctaAnalysis.strengths.forEach((s) => {
      checkSpace(6);
      drawText("✓ " + s, M + 4, y, 8, GREEN);
      y += 5;
    });
    localResult.ctaAnalysis.issues.forEach((s) => {
      checkSpace(6);
      drawText("✗ " + s, M + 4, y, 8, RED);
      y += 5;
    });
    if (localResult.ctaAnalysis.strengths.length === 0 && localResult.ctaAnalysis.issues.length === 0) {
      drawText("No clear CTA detected.", M + 4, y, 8, YELLOW);
      y += 5;
    }
    y += 8;

    // Statistics Grid
    checkSpace(30);
    drawText("COPY STATISTICS", M, y, 10, WHITE, "bold");
    y += 8;

    const stats = [
      ["Words", String(localResult.structure.words), ""],
      ["Sentences", String(localResult.structure.sentences), ""],
      ["Avg Sentence Length", localResult.structure.avgSentenceLength + " words", "Target: 12-18"],
      ["Reading Grade", String(localResult.readability.grade), "Target: 6-8"],
      ["Flesch Score", String(localResult.readability.score), "Higher = easier"],
      ["Passive Voice", localResult.structure.passiveRatio + "%", "Target: <10%"],
      ["Exclamation Marks", String(localResult.structure.exclamations), "Max 1 per piece"],
      ["Questions", String(localResult.structure.questions), "1-3 recommended"],
      ["Power Word Density", localResult.structure.powerWordDensity + "%", "Target: 1-3%"],
    ];

    stats.forEach((row) => {
      checkSpace(7);
      drawText(row[0], M + 4, y, 8, GRAY);
      drawText(row[1], M + 75, y, 9, LTGRAY, "bold");
      if (row[2]) drawText(row[2], M + 110, y, 7, GRAY);
      y += 6;
    });
  }

  // ─── PAGE 4: AI REWRITES (if available) ───
  const fixes = currentPage?.top_3_fixes;
  if (fixes && fixes.length > 0) {
    addPage();
    doc.setFillColor(...DARK);
    doc.rect(0, 0, W, H, "F");
    doc.setFillColor(...BLUE);
    doc.rect(0, 0, W, 2, "F");

    y = M;
    drawText("PRIORITY REWRITE SUGGESTIONS", M, y, 16, WHITE, "bold");
    y += 4;
    doc.setDrawColor(...BLUE);
    doc.setLineWidth(0.5);
    doc.line(M, y, M + 50, y);
    y += 12;

    fixes.forEach((fix, i) => {
      checkSpace(40);

      // Priority badge
      doc.setFillColor(25, 30, 50);
      doc.roundedRect(M, y - 4, 8, 7, 1, 1, "F");
      drawText(String(fix.priority || i + 1), M + 2.5, y + 1, 8, BLUE, "bold");

      if (fix.reason) {
        drawText(fix.reason, M + 12, y + 1, 9, LTGRAY, "bold");
      }
      y += 10;

      // Current
      drawText("CURRENT:", M + 4, y, 8, RED, "bold");
      y += 5;
      doc.setFillColor(239, 68, 68, 0.08);
      doc.roundedRect(M + 4, y - 3, CW - 8, 1, 0, 0, "F");
      y = drawWrappedText(fix.current || "", M + 6, y, CW - 14, 8, [...RED, 180], "normal", 4);
      y += 6;

      // Suggested
      checkSpace(20);
      drawText("SUGGESTED:", M + 4, y, 8, GREEN, "bold");
      y += 5;
      y = drawWrappedText(fix.suggested || "", M + 6, y, CW - 14, 8, GREEN, "normal", 4);
      y += 10;
    });
  }

  // ─── SITE SUMMARY (if available) ───
  if (aiResult?.site_summary) {
    checkSpace(60);
    if (y > M + 20) { y += 8; } else { /* already on fresh page */ }

    drawText("SITE SUMMARY", M, y, 12, WHITE, "bold");
    y += 4;
    doc.setDrawColor(...BLUE);
    doc.line(M, y, M + 30, y);
    y += 10;

    if (aiResult.site_summary.tone_assessment) {
      drawText("Tone Assessment:", M, y, 9, BLUE, "bold");
      y += 5;
      y = drawWrappedText(aiResult.site_summary.tone_assessment, M + 4, y, CW - 8, 8, GRAY, "normal", 4);
      y += 8;
    }

    if (aiResult.site_summary.biggest_wins?.length) {
      checkSpace(15);
      drawText("Biggest Wins:", M, y, 9, GREEN, "bold");
      y += 5;
      aiResult.site_summary.biggest_wins.forEach((w) => {
        checkSpace(6);
        y = drawWrappedText("• " + w, M + 4, y, CW - 8, 8, GREEN, "normal", 4);
        y += 2;
      });
      y += 4;
    }

    if (aiResult.site_summary.critical_fixes?.length) {
      checkSpace(15);
      drawText("Critical Fixes:", M, y, 9, RED, "bold");
      y += 5;
      aiResult.site_summary.critical_fixes.forEach((f) => {
        checkSpace(6);
        y = drawWrappedText("• " + f, M + 4, y, CW - 8, 8, RED, "normal", 4);
        y += 2;
      });
    }
  }

  // ─── SAVE ───
  let filename;
  try {
    filename = mode === "url" && url
      ? "LK-Audit-" + new URL(url).hostname.replace(/\./g, "-") + "-" + new Date().toISOString().slice(0, 10) + ".pdf"
      : "LK-Copy-Audit-" + new Date().toISOString().slice(0, 10) + ".pdf";
  } catch (e) {
    filename = "LK-Copy-Audit-" + new Date().toISOString().slice(0, 10) + ".pdf";
  }

  doc.save(filename);
}

const C = {
  bg: "#060A13", surface: "#0C1221", surface2: "#111A2E",
  border: "#1A2340", accent: "#4F6BF6", accent2: "#7C8FFF",
  green: "#10B981", yellow: "#F59E0B", red: "#EF4444",
  text: "#E2E8F0", textDim: "#64748B", textMuted: "#334155", white: "#F8FAFC",
};

// ══════════════════════════════════════════════════════════════════════════
// COMPONENT
// ══════════════════════════════════════════════════════════════════════════

export default function App() {
  const [mode, setMode] = useState("paste");
  const [copy, setCopy] = useState("");
  const [url, setUrl] = useState("");
  const [copyType, setCopyType] = useState(COPY_TYPES[0]);
  const [awareness, setAwareness] = useState(AWARENESS_LEVELS[1]);
  const [funnel, setFunnel] = useState(FUNNEL_STAGES[0]);
  const [activeTab, setActiveTab] = useState("overview");
  const [localResult, setLocalResult] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState("");
  const [aiError, setAiError] = useState("");
  const [selectedPage, setSelectedPage] = useState(0);

  const [reportLoading, setReportLoading] = useState(false);

  const handleDownloadReport = async () => {
    setReportLoading(true);
    try {
      await generateReport(localResult, aiResult, currentPage, url, copyType, awareness, funnel, mode, copy);
    } catch (e) {
      alert("Error generating report: " + e.message);
    }
    setReportLoading(false);
  };

  const wordCount = useMemo(() => copy.split(/\s+/).filter(w => w.length > 0).length, [copy]);

  const runPasteAudit = () => { setLocalResult(runLocalAnalysis(copy, copyType, awareness)); setAiResult(null); setActiveTab("overview"); };

  const runUrlAudit = async () => {
    setAiLoading(true); setAiError(""); setAiResult(null); setLocalResult(null); setSelectedPage(0);
    const result = await auditURL(url, copyType, awareness, funnel, setAiStatus);
    setAiLoading(false);
    if (result.success) {
      setAiResult(result.data);
      if (result.data.pages?.[0]?.extracted_copy) setLocalResult(runLocalAnalysis(result.data.pages[0].extracted_copy, copyType, awareness));
      setActiveTab("overview");
    } else { setAiError(result.error); }
  };

  const handlePageSelect = (idx) => {
    setSelectedPage(idx);
    if (aiResult?.pages?.[idx]?.extracted_copy) setLocalResult(runLocalAnalysis(aiResult.pages[idx].extracted_copy, copyType, awareness));
  };

  const getColor = (s) => s === null ? C.textDim : s >= 80 ? C.green : s >= 60 ? C.yellow : C.red;
  const getLabel = (s) => s === null ? "Manual" : s >= 90 ? "Elite" : s >= 80 ? "Strong" : s >= 60 ? "Needs Work" : "Weak";
  const getGrade = (s) => s >= 90 ? { g: "A", l: "Elite Copy", c: C.green } : s >= 80 ? { g: "B+", l: "Strong", c: C.green } : s >= 70 ? { g: "B", l: "Needs Refinement", c: C.yellow } : s >= 60 ? { g: "C", l: "Revise", c: C.yellow } : { g: "D", l: "Rewrite", c: C.red };

  const currentPage = aiResult?.pages?.[selectedPage];
  const displayScore = currentPage?.overall_score ?? localResult?.overall ?? null;
  const grade = displayScore !== null ? getGrade(displayScore) : null;

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'DM Sans', -apple-system, sans-serif" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');
        ::selection { background: ${C.accent}40; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: ${C.border}; border-radius: 3px; }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.5; } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      <div style={{ position: "fixed", top: -200, left: "30%", width: 600, height: 600, background: `radial-gradient(circle, ${C.accent}08 0%, transparent 70%)`, pointerEvents: "none" }} />

      <div style={{ position: "relative", maxWidth: 1320, margin: "0 auto", padding: "24px 28px" }}>

        {/* HEADER */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <div style={{ width: 32, height: 32, borderRadius: 7, background: `linear-gradient(135deg, ${C.accent}, #8B5CF6)`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, color: "#FFF" }}>LK</div>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2.5, color: C.accent, textTransform: "uppercase" }}>LK Digital</span>
              <span style={{ fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 100, background: `${C.accent}15`, color: C.accent2 }}>v2.0</span>
            </div>
            <h1 style={{ fontSize: 26, fontWeight: 800, color: C.white, letterSpacing: "-0.5px", margin: 0 }}>Copy Audit Engine</h1>
          </div>
          <div style={{ display: "flex", background: C.surface2, borderRadius: 10, padding: 3, border: `1px solid ${C.border}` }}>
            {[{ id: "paste", label: "✏️ Paste Copy" }, { id: "url", label: "🌐 Scan URL" }].map(m => (
              <button key={m.id} onClick={() => { setMode(m.id); setLocalResult(null); setAiResult(null); setAiError(""); }}
                style={{ padding: "9px 20px", borderRadius: 8, border: "none", background: mode === m.id ? C.accent : "transparent", color: mode === m.id ? "#FFF" : C.textDim, fontSize: 13, fontWeight: 600, cursor: "pointer", transition: "all 0.15s" }}>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* CONFIG */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
          {[
            { label: "Copy Type", value: copyType, setter: setCopyType, options: COPY_TYPES },
            { label: "Awareness Level", value: awareness, setter: setAwareness, options: AWARENESS_LEVELS },
            { label: "Funnel Stage", value: funnel, setter: setFunnel, options: FUNNEL_STAGES },
          ].map(({ label, value, setter, options }) => (
            <div key={label}>
              <label style={{ display: "block", fontSize: 10, fontWeight: 700, color: C.textMuted, marginBottom: 5, textTransform: "uppercase", letterSpacing: 1.2 }}>{label}</label>
              <select value={value} onChange={e => setter(e.target.value)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 13, outline: "none", cursor: "pointer" }}>
                {options.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>

          {/* LEFT */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {mode === "paste" ? (
              <>
                <div style={{ position: "relative", flex: 1 }}>
                  <textarea value={copy} onChange={e => { setCopy(e.target.value); setLocalResult(null); }}
                    placeholder={"Paste your copy here...\n\nInclude headlines, body, CTAs — everything."}
                    style={{ width: "100%", minHeight: 480, padding: 18, borderRadius: 12, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 14, lineHeight: 1.75, resize: "vertical", outline: "none", fontFamily: "'JetBrains Mono', monospace", boxSizing: "border-box" }}
                    onFocus={e => e.target.style.borderColor = C.accent} onBlur={e => e.target.style.borderColor = C.border} />
                  <div style={{ position: "absolute", bottom: 14, right: 18, fontSize: 11, color: C.textMuted, fontFamily: "'JetBrains Mono'" }}>{wordCount}w</div>
                </div>
                <button onClick={runPasteAudit} disabled={wordCount < 5}
                  style={{ padding: "14px", borderRadius: 10, border: "none", background: wordCount >= 5 ? `linear-gradient(135deg, ${C.accent}, #7C5CFC)` : C.surface2, color: wordCount >= 5 ? "#FFF" : C.textMuted, fontSize: 14, fontWeight: 700, cursor: wordCount >= 5 ? "pointer" : "not-allowed" }}>
                  ⚡ Run Audit
                </button>
              </>
            ) : (
              <>
                <div style={{ background: C.surface, borderRadius: 12, border: `1px solid ${C.border}`, padding: 24, flex: 1, display: "flex", flexDirection: "column", gap: 20 }}>
                  <div>
                    <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.textDim, marginBottom: 8, textTransform: "uppercase", letterSpacing: 1 }}>Website URL</label>
                    <input value={url} onChange={e => { setUrl(e.target.value); setAiResult(null); setAiError(""); }}
                      placeholder="https://example.com"
                      style={{ width: "100%", padding: "14px 16px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 15, outline: "none", fontFamily: "'JetBrains Mono', monospace", boxSizing: "border-box" }}
                      onFocus={e => e.target.style.borderColor = C.accent} onBlur={e => e.target.style.borderColor = C.border} />
                  </div>
                  <div style={{ padding: 20, background: `${C.accent}08`, borderRadius: 10, border: `1px solid ${C.accent}15` }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: C.accent2, marginBottom: 8 }}>🤖 How URL Audit Works</div>
                    <div style={{ fontSize: 12, color: C.textDim, lineHeight: 1.7 }}>
                      Claude AI visits your URL, extracts all visible copy, then scores each section against all 12 SOP principles with specific rewrite suggestions.
                    </div>
                    <div style={{ fontSize: 11, color: C.textMuted, marginTop: 10 }}>✓ No API keys on your end · ✓ No site verification · ✓ Works on any public URL</div>
                  </div>
                  {aiLoading && <div style={{ padding: 16, background: C.surface2, borderRadius: 10, textAlign: "center" }}><div style={{ fontSize: 13, color: C.accent2, fontWeight: 600, animation: "pulse 1.5s infinite" }}>{aiStatus}</div></div>}
                  {aiError && <div style={{ padding: 16, background: `${C.red}10`, borderRadius: 10, border: `1px solid ${C.red}25`, fontSize: 13, color: "#FCA5A5" }}>⚠ {aiError}</div>}
                  {aiResult?.pages && aiResult.pages.length > 1 && (
                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.textDim, marginBottom: 8, textTransform: "uppercase", letterSpacing: 1 }}>Pages Found</label>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {aiResult.pages.map((pg, i) => (
                          <button key={i} onClick={() => handlePageSelect(i)}
                            style={{ padding: "6px 14px", borderRadius: 8, border: `1px solid ${selectedPage === i ? C.accent : C.border}`, background: selectedPage === i ? `${C.accent}15` : "transparent", color: selectedPage === i ? C.accent2 : C.textDim, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                            {pg.page || `Page ${i + 1}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {currentPage?.extracted_copy && (
                    <div>
                      <label style={{ display: "block", fontSize: 11, fontWeight: 700, color: C.textDim, marginBottom: 8, textTransform: "uppercase", letterSpacing: 1 }}>Extracted Copy</label>
                      <div style={{ maxHeight: 140, overflow: "auto", padding: 14, background: C.bg, borderRadius: 8, border: `1px solid ${C.border}`, fontSize: 12, color: C.textDim, lineHeight: 1.7, fontFamily: "'JetBrains Mono', monospace", whiteSpace: "pre-wrap" }}>
                        {currentPage.extracted_copy}
                      </div>
                    </div>
                  )}
                </div>
                <button onClick={runUrlAudit} disabled={!url.trim() || aiLoading}
                  style={{ padding: "14px", borderRadius: 10, border: "none", background: url.trim() && !aiLoading ? `linear-gradient(135deg, ${C.accent}, #7C5CFC)` : C.surface2, color: url.trim() && !aiLoading ? "#FFF" : C.textMuted, fontSize: 14, fontWeight: 700, cursor: url.trim() && !aiLoading ? "pointer" : "not-allowed" }}>
                  {aiLoading ? "⏳ Scanning..." : "🌐 Scan & Audit Website"}
                </button>
              </>
            )}
          </div>

          {/* RIGHT */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {!localResult && !aiResult ? (
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 14, border: `1px dashed ${C.border}`, minHeight: 480 }}>
                <div style={{ textAlign: "center", color: C.textMuted }}>
                  <div style={{ fontSize: 48, marginBottom: 14, opacity: 0.3 }}>{mode === "paste" ? "✏️" : "🌐"}</div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: C.textDim }}>{mode === "paste" ? "Paste copy & run audit" : "Enter a URL & scan"}</div>
                  <div style={{ fontSize: 12, marginTop: 8 }}>12 SOP principles · Banned words · CTA audit · Readability</div>
                </div>
              </div>
            ) : (
              <>
                {/* Score Card */}
                {displayScore !== null && grade && (
                  <div style={{ background: `linear-gradient(135deg, ${C.surface}, ${C.surface2})`, borderRadius: 14, padding: "20px 24px", border: `1px solid ${C.border}`, animation: "slideUp 0.3s ease-out" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
                      <div style={{ position: "relative", width: 92, height: 92, flexShrink: 0 }}>
                        <svg viewBox="0 0 100 100" style={{ transform: "rotate(-90deg)" }}>
                          <circle cx="50" cy="50" r="42" fill="none" stroke={C.border} strokeWidth="6" />
                          <circle cx="50" cy="50" r="42" fill="none" stroke={grade.c} strokeWidth="6" strokeDasharray={`${displayScore * 2.64} 264`} strokeLinecap="round" style={{ transition: "stroke-dasharray 0.8s ease-out" }} />
                        </svg>
                        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                          <span style={{ fontSize: 26, fontWeight: 800, color: grade.c, fontFamily: "'JetBrains Mono'" }}>{displayScore}</span>
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: 1.2, color: C.textMuted, marginBottom: 4 }}>{currentPage?.page || "Copy"} Score</div>
                        <div style={{ fontSize: 20, fontWeight: 800, color: grade.c }}>{grade.g} — {grade.l}</div>
                        {localResult && <div style={{ fontSize: 11, color: C.textDim, marginTop: 6 }}>{localResult.structure.words}w · Grade {localResult.readability.grade} · {localResult.bannedWords.length} banned · {localResult.structure.passiveRatio}% passive</div>}
                      </div>
                    </div>
                  </div>
                )}

                {/* Download Report Button */}
                {(localResult || aiResult) && (
                  <button onClick={handleDownloadReport} disabled={reportLoading}
                    style={{ padding: "11px 18px", borderRadius: 10, border: `1px solid ${C.accent}40`, background: `${C.accent}10`, color: C.accent2, fontSize: 13, fontWeight: 700, cursor: reportLoading ? "wait" : "pointer", transition: "all 0.15s", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
                    onMouseOver={e => { if (!reportLoading) e.target.style.background = `${C.accent}25`; }} onMouseOut={e => { e.target.style.background = `${C.accent}10`; }}>
                    {reportLoading ? "⏳ Generating..." : "📄 Download PDF Report"}
                  </button>
                )}

                {/* Tabs */}
                <div style={{ display: "flex", gap: 2, background: C.surface, borderRadius: 10, padding: 3, border: `1px solid ${C.border}` }}>
                  {[
                    { id: "overview", label: "Principles" },
                    { id: "words", label: "Words" },
                    { id: "stats", label: "Stats" },
                    ...(currentPage?.top_3_fixes ? [{ id: "rewrites", label: "✨ Rewrites" }] : []),
                    ...(aiResult?.site_summary ? [{ id: "summary", label: "Summary" }] : []),
                  ].map(t => (
                    <button key={t.id} onClick={() => setActiveTab(t.id)}
                      style={{ flex: 1, padding: "8px 8px", borderRadius: 8, border: "none", background: activeTab === t.id ? C.border : "transparent", color: activeTab === t.id ? C.white : C.textDim, fontSize: 11, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                <div style={{ flex: 1, overflow: "auto", maxHeight: 460, borderRadius: 12, border: `1px solid ${C.border}`, background: C.surface }}>

                  {activeTab === "overview" && localResult && (
                    <div>{(currentPage?.principle_scores || localResult.principles).map((p, i, arr) => (
                      <div key={p.id} style={{ padding: "14px 18px", borderBottom: i < arr.length - 1 ? `1px solid ${C.border}` : "none" }}>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{ fontSize: 10, fontWeight: 800, color: C.textMuted, fontFamily: "'JetBrains Mono'" }}>P{String(p.id).padStart(2, "0")}</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: C.text }}>{p.name}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ fontSize: 13, fontWeight: 800, color: getColor(p.score), fontFamily: "'JetBrains Mono'" }}>{p.score ?? "—"}</span>
                            <span style={{ fontSize: 9, fontWeight: 700, padding: "3px 8px", borderRadius: 100, background: `${getColor(p.score)}12`, color: getColor(p.score), textTransform: "uppercase" }}>{getLabel(p.score)}</span>
                          </div>
                        </div>
                        {p.score !== null && <div style={{ height: 2, borderRadius: 1, background: C.border, marginBottom: 7, overflow: "hidden" }}><div style={{ height: "100%", width: `${p.score}%`, borderRadius: 1, background: getColor(p.score), transition: "width 0.6s ease-out" }} /></div>}
                        <p style={{ fontSize: 12, color: C.textDim, margin: 0, lineHeight: 1.6 }}>{p.tip || p.finding || ""}</p>
                        {p.fix && <p style={{ fontSize: 12, color: C.accent2, margin: "4px 0 0", lineHeight: 1.6 }}>💡 {p.fix}</p>}
                      </div>
                    ))}</div>
                  )}

                  {activeTab === "words" && localResult && (
                    <div style={{ padding: 18 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700, color: C.white, margin: "0 0 12px" }}>🚫 Banned Words ({localResult.bannedWords.length})</h3>
                      {localResult.bannedWords.length === 0
                        ? <div style={{ padding: 14, background: `${C.green}10`, borderRadius: 8, fontSize: 13, color: C.green, textAlign: "center" }}>✓ Clean</div>
                        : localResult.bannedWords.map((bw, i) => (
                          <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 14px", marginBottom: 5, background: `${C.red}08`, borderRadius: 8, borderLeft: `3px solid ${C.red}` }}>
                            <span style={{ fontSize: 13, fontWeight: 700, color: "#FCA5A5", fontFamily: "'JetBrains Mono'" }}>"{bw.word}"</span>
                            <span style={{ fontSize: 11, color: C.textDim }}>{bw.reason}</span>
                          </div>
                        ))}
                      <h3 style={{ fontSize: 14, fontWeight: 700, color: C.white, margin: "20px 0 12px" }}>💪 CTA</h3>
                      {[...localResult.ctaAnalysis.strengths.map(s => ({ t: s, ok: true })), ...localResult.ctaAnalysis.issues.map(s => ({ t: s, ok: false }))].map((item, i) => (
                        <div key={i} style={{ padding: "8px 14px", marginBottom: 5, background: item.ok ? `${C.green}08` : `${C.red}08`, borderRadius: 8, borderLeft: `3px solid ${item.ok ? C.green : C.red}`, fontSize: 12, color: item.ok ? "#6EE7B7" : "#FCA5A5" }}>{item.t}</div>
                      ))}
                      <h3 style={{ fontSize: 14, fontWeight: 700, color: C.white, margin: "20px 0 12px" }}>✨ Power Words ({localResult.structure.powerWordCount})</h3>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                        {POWER_WORDS.filter(pw => new RegExp(`\\b${pw}\\b`, "i").test(mode === "paste" ? copy : currentPage?.extracted_copy || "")).map(pw => (
                          <span key={pw} style={{ padding: "4px 12px", borderRadius: 100, background: `${C.accent}12`, border: `1px solid ${C.accent}20`, fontSize: 12, fontWeight: 600, color: C.accent2 }}>{pw}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === "stats" && localResult && (
                    <div style={{ padding: 18 }}>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        {[
                          { l: "Words", v: localResult.structure.words },
                          { l: "Sentences", v: localResult.structure.sentences },
                          { l: "Avg Sentence", v: `${localResult.structure.avgSentenceLength}w`, t: "12–18", w: localResult.structure.avgSentenceLength > 22 },
                          { l: "Reading Grade", v: localResult.readability.grade, t: "6–8", w: localResult.readability.grade > 10 },
                          { l: "Flesch Score", v: localResult.readability.score, t: "Higher=easier" },
                          { l: "Long Sentences", v: localResult.structure.longSentences, t: ">25w", w: localResult.structure.longSentences > 3 },
                          { l: "Long Paragraphs", v: localResult.structure.longParagraphs, t: ">4 sent", w: localResult.structure.longParagraphs > 2 },
                          { l: "Passive Voice", v: `${localResult.structure.passiveRatio}%`, t: "<10%", w: localResult.structure.passiveRatio > 15 },
                          { l: "Exclamations", v: localResult.structure.exclamations, t: "Max 1", w: localResult.structure.exclamations > 1 },
                          { l: "Questions", v: localResult.structure.questions, t: "1–3" },
                          { l: "Power Words", v: `${localResult.structure.powerWordDensity}%`, t: "1–3%" },
                          { l: "Paragraphs", v: localResult.structure.paragraphs },
                        ].map((s, i) => (
                          <div key={i} style={{ padding: "12px 14px", borderRadius: 8, background: s.w ? `${C.red}06` : C.surface2, border: `1px solid ${s.w ? `${C.red}20` : C.border}` }}>
                            <div style={{ fontSize: 10, color: C.textMuted, marginBottom: 4, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.8 }}>{s.l}</div>
                            <div style={{ fontSize: 20, fontWeight: 800, color: s.w ? "#FCA5A5" : C.white, fontFamily: "'JetBrains Mono'" }}>{s.v}</div>
                            {s.t && <div style={{ fontSize: 10, color: C.textMuted, marginTop: 2 }}>{s.t}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeTab === "rewrites" && currentPage?.top_3_fixes && (
                    <div style={{ padding: 18 }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700, color: C.white, margin: "0 0 16px" }}>✨ Priority Rewrites</h3>
                      {currentPage.top_3_fixes.map((fix, i) => (
                        <div key={i} style={{ marginBottom: 16, padding: 18, background: C.surface2, borderRadius: 10, border: `1px solid ${C.border}` }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                            <span style={{ width: 24, height: 24, borderRadius: 6, background: `${C.accent}20`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 800, color: C.accent2 }}>{fix.priority || i + 1}</span>
                            <span style={{ fontSize: 12, fontWeight: 600, color: C.textDim }}>{fix.reason}</span>
                          </div>
                          <div style={{ marginBottom: 10 }}>
                            <div style={{ fontSize: 10, fontWeight: 700, color: C.red, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>❌ Current</div>
                            <div style={{ padding: 12, background: `${C.red}08`, borderRadius: 8, borderLeft: `3px solid ${C.red}`, fontSize: 13, color: "#FCA5A5", lineHeight: 1.6, fontFamily: "'JetBrains Mono', monospace" }}>{fix.current}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10, fontWeight: 700, color: C.green, textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>✅ Suggested</div>
                            <div style={{ padding: 12, background: `${C.green}08`, borderRadius: 8, borderLeft: `3px solid ${C.green}`, fontSize: 13, color: "#6EE7B7", lineHeight: 1.6, fontFamily: "'JetBrains Mono', monospace" }}>{fix.suggested}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeTab === "summary" && aiResult?.site_summary && (
                    <div style={{ padding: 18 }}>
                      <div style={{ marginBottom: 20 }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: C.textMuted, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 }}>Site Score</div>
                        <div style={{ fontSize: 36, fontWeight: 800, color: getGrade(aiResult.site_summary.overall_score).c, fontFamily: "'JetBrains Mono'" }}>{aiResult.site_summary.overall_score}/100</div>
                      </div>
                      {aiResult.site_summary.tone_assessment && (
                        <div style={{ marginBottom: 16, padding: 14, background: `${C.accent}08`, borderRadius: 8, border: `1px solid ${C.accent}15` }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: C.accent2, marginBottom: 6, textTransform: "uppercase" }}>Tone</div>
                          <div style={{ fontSize: 13, color: C.textDim, lineHeight: 1.6 }}>{aiResult.site_summary.tone_assessment}</div>
                        </div>
                      )}
                      {aiResult.site_summary.biggest_wins?.map((w, i) => (
                        <div key={i} style={{ padding: "8px 14px", marginBottom: 5, background: `${C.green}08`, borderRadius: 8, borderLeft: `3px solid ${C.green}`, fontSize: 12, color: "#6EE7B7" }}>{w}</div>
                      ))}
                      {aiResult.site_summary.critical_fixes?.length > 0 && <div style={{ fontSize: 11, fontWeight: 700, color: C.red, textTransform: "uppercase", margin: "16px 0 8px" }}>🔴 Critical Fixes</div>}
                      {aiResult.site_summary.critical_fixes?.map((f, i) => (
                        <div key={i} style={{ padding: "8px 14px", marginBottom: 5, background: `${C.red}08`, borderRadius: 8, borderLeft: `3px solid ${C.red}`, fontSize: 12, color: "#FCA5A5" }}>{f}</div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div style={{ textAlign: "center", marginTop: 36, paddingTop: 16, borderTop: `1px solid ${C.border}`, fontSize: 11, color: C.textMuted }}>
          LK Digital Copy Audit Engine v2.0 · Paste mode + AI URL scanning · 12 Principles SOP
        </div>
      </div>
    </div>
  );
}
