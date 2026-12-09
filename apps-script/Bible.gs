// ============================================================
// CONTENT BIBLE DRAFT (roadmap D5) — only for NEW clients: those who answered the onboarding form in the panel
// (form.html). Existing clients already have a Bible in Drive and are never generated here.
// The draft follows the sections of the RCS Bible (Social Media Strategy + Content Plan), is reviewed and edited
// by the account manager in the panel, and approved there. Admin-only answers (prices, revenue) never go into
// the prompt, so they can't leak into a document the team reads.
// Tab "Bibles" in the panel's data spreadsheet: one row per version.
// ============================================================
const BIBLE_COLS = ["key", "v", "status", "lang", "text", "created", "by", "updated"];
const BIBLE_STRUCTURE = `# Social Media Strategy
(short intro: the role of social media in this business right now)
## 1. Diagnosis
(the business, its market, current presence, what has to change, the moment and opportunities; end with a bullet summary)
## 2. Objectives
(3 priority objectives for the first cycle, each as "### Objective N: ..." with a line of why and a "KPIs:" bullet list; then "### Why these 3 objectives")
## 3. Audience
### 3.1 Core audience
### 3.2 Priority segments
### 3.3 Main pains
### 3.4 Who the brand does not want to attract
## 4. Offer and positioning
### 4.1 What the brand sells
### 4.2 Offers with priority (short term and strategic)
### 4.3 Positioning (how it wants to be perceived, its differentiator)
## 5. Message strategy
(5 to 6 messages, each "### 5.N Name" with a paragraph and a bolded central message line; then "### Narrative lines" as bullets)
## 6. Execution plan
### 6.1 Direction for the first month (from the posts per month in the contract)
### 6.2 Structure of each video (hook, context or pain, clear explanation, CTA) and the operation
### 6.3 Approval process (who approves, turnaround, channel)
### 6.4 Face of the brand and recording availability
# Content Plan
## Pillars
(3 pillars, each "### N. Name" with what it is, "Pillar objective:" and "Content types:" bullets)
## Topics
(4 to 6 topic groups "#### A. ..." each with 3 to 6 concrete video ideas)
## Journey
(stages "### Stage N: ..." from attraction to lead capture, qualification, nurture, conversion and retention, adapted to the tools and sales process this client has)
## How we identify and move this lead through the funnel
(numbered steps, bold first line each)`;

function bibleSheet() {
  const ss = getDataSpreadsheet(); let sh = ss.getSheetByName("Bibles");
  if (!sh) { sh = ss.insertSheet("Bibles"); sh.getRange(1, 1, 1, BIBLE_COLS.length).setValues([BIBLE_COLS]).setFontWeight("bold"); sh.setFrozenRows(1); }
  return sh;
}
function bibleRows(key) {
  const sh = bibleSheet(), last = sh.getLastRow(); if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, BIBLE_COLS.length).getDisplayValues().map((r, i) => {
    const o = { _row: i + 2 }; BIBLE_COLS.forEach((k, j) => o[k] = String(r[j] || "")); o.v = Number(o.v) || 0; return o;
  }).filter(o => o.key === key);
}
// what the panel shows: can it be generated (new client with the form sent), and the latest version
function bibleGet(key) {
  const k = onbKey(key), link = onbRows(onbLSheet(), ONB_L_COLS).find(r => r.key === k);
  const rows = bibleRows(k).sort((a, b) => b.v - a.v), cur = rows[0];
  return { eligible: !!(link && link.submitted), submitted: link ? link.submitted : "", versions: rows.length,
    bible: cur ? { v: cur.v, status: cur.status, lang: cur.lang, text: cur.text, created: cur.created, by: cur.by, updated: cur.updated } : null };
}
function biblePrompt(key, lang) {
  const k = onbKey(key), link = onbRows(onbLSheet(), ONB_L_COLS).find(r => r.key === k);
  if (!link || !link.submitted) throw new Error("Only for new clients who sent the onboarding form in the panel.");
  const { questions, answers } = onbAnswers(k, false);   // team view: admin-only answers are left out
  let sec = "", qa = "";
  questions.filter(q => q.active && !q.hidden && answers[q.id] && answers[q.id].answer).forEach(q => {
    if (q.section !== sec) { sec = q.section; qa += "\n## " + sec + "\n"; }
    qa += "- " + q.text + "\n  " + String(answers[q.id].answer).replace(/\n/g, "\n  ") + "\n";
  });
  if (qa.length < 300) throw new Error("Too few answers to write a Bible.");
  const c = listContracts(false).find(x => x.client === k);
  const contract = c ? [c.size ? "Videos per month in the contract: " + c.size : "", c.posts_by ? "Who posts: " + c.posts_by : "", c.research ? "The contract starts with a paid research phase." : ""].filter(Boolean).join("\n") : "";
  const language = lang === "en" ? "English" : "Brazilian Portuguese (keep marketing terms like Reels, CTA, KPIs, lead in English, as RCS does)";
  return `You are the content strategist of Real Content Strategy (RCS), an agency that plans, scripts, records and edits short-form videos (Reels, TikTok, Shorts) for businesses.
Write the first draft of the "Social Media Content Bible" for the client "${link.name}", from their onboarding form answers below. The account manager will review it.

Rules:
- Write in ${language}.
- Use ONLY what the answers say or what follows directly from them. Do not invent numbers, prices, results, names, tools or facts. When something important is missing, write [to confirm with the client: ...] in that spot.
- Be specific to this business: their offers, audience, pains, objections, differentiators and goals, in their own terms. No generic marketing filler.
- No prices, revenue or money values anywhere.
- Markdown only: #, ##, ###, ####, bullets with "-", numbered lists, **bold**. No tables, no emojis, no text before or after the document.
- Follow exactly this structure and these headings (translate the headings to the document language):

${BIBLE_STRUCTURE}
${contract ? "\nContract:\n" + contract + "\n" : ""}
Onboarding answers:
${qa}`;
}
function bibleGenerate(key, lang, dry) {
  const k = onbKey(key), l = lang === "en" ? "en" : "pt", prompt = biblePrompt(k, l);
  if (dry) return { dry: true, prompt_chars: prompt.length, prompt };
  const last = bibleRows(k).sort((a, b) => b.v - a.v)[0];
  if (last && Date.now() - new Date(last.created).getTime() < 10 * 60000) throw new Error("A draft was made less than 10 minutes ago.");
  const text = callClaude(AI_MODEL_ANALYSIS, prompt, 12000).trim();
  if (text.length < 1500) throw new Error("The AI answer was too short. Try again.");
  return withLock(() => {
    const sh = bibleSheet(), v = (last ? last.v : 0) + 1, now = new Date().toISOString();
    sh.getRange(sh.getLastRow() + 1, 1, 1, BIBLE_COLS.length).setNumberFormat("@").setValues([[k, String(v), "draft", l, text.slice(0, 45000), now, "AI", now]]);
    return bibleGet(k);
  });
}
// the manager's edits and approval change the latest version in place (the AI draft stays as it was only until edited)
function bibleSave(key, text, status) {
  const k = onbKey(key), t = String(text || "").trim(); if (t.length < 200) throw new Error("The document is too short.");
  if (["draft", "review", "approved"].indexOf(status) < 0) throw new Error("Unknown status");
  return withLock(() => {
    const cur = bibleRows(k).sort((a, b) => b.v - a.v)[0]; if (!cur) throw new Error("No draft yet");
    bibleSheet().getRange(cur._row, 3, 1, 1).setValue(status);
    bibleSheet().getRange(cur._row, 5, 1, 1).setNumberFormat("@").setValue(t.slice(0, 45000));
    bibleSheet().getRange(cur._row, 7, 1, 2).setNumberFormat("@").setValues([["team", new Date().toISOString()]]);
    return bibleGet(k);
  });
}
