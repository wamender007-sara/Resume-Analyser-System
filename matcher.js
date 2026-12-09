/**
 * matcher.js — Client-Side Resume vs Job Description Matcher
 *
 * Runs strictly in the browser reusing existing parsing and keyword helpers from
 * pdf-parser.js and analysis-engine.js. Never auto-edits the resume or invents
 * skills, metrics, or achievements.
 */

import { extractTextFromFile } from './pdf-parser.js';
import {
  ROLE_PROFILES,
  TECH_TAXONOMY,
  SKILL_KEYWORD_ALIASES,
  findMatchingRoleProfile,
  matchesSkillOrKeyword,
  extractJdSkillsAndKeywords,
  validateResumeDocument
} from './analysis-engine.js';

// Bidirectional acronym <-> full-form equivalence groups
export const ACRONYM_EQUIVALENCE_GROUPS = [
  { label: 'SEO (Search Engine Optimization)', forms: ['seo', 'search engine optimization'] },
  { label: 'SEM (Search Engine Marketing)', forms: ['sem', 'search engine marketing'] },
  { label: 'OOP (Object-Oriented Programming)', forms: ['oop', 'oops', 'object-oriented programming', 'object oriented programming', 'object-oriented'] },
  { label: 'SQL (Structured Query Language)', forms: ['sql', 'structured query language'] },
  { label: 'NoSQL (Non-Relational Database)', forms: ['nosql', 'non-relational database', 'non relational database'] },
  { label: 'HTML (HyperText Markup Language)', forms: ['html', 'html5', 'hypertext markup language'] },
  { label: 'CSS (Cascading Style Sheets)', forms: ['css', 'css3', 'cascading style sheets'] },
  { label: 'JS (JavaScript)', forms: ['js', 'javascript', 'es6'] },
  { label: 'TS (TypeScript)', forms: ['ts', 'typescript'] },
  { label: 'ML (Machine Learning)', forms: ['ml', 'machine learning'] },
  { label: 'AI (Artificial Intelligence)', forms: ['ai', 'artificial intelligence'] },
  { label: 'DL (Deep Learning)', forms: ['dl', 'deep learning'] },
  { label: 'NLP (Natural Language Processing)', forms: ['nlp', 'natural language processing'] },
  { label: 'LLM (Large Language Model)', forms: ['llm', 'llms', 'large language model', 'large language models'] },
  { label: 'API (Application Programming Interface)', forms: ['api', 'apis', 'application programming interface'] },
  { label: 'REST (Representational State Transfer)', forms: ['rest', 'rest api', 'rest apis', 'restful', 'restful api', 'representational state transfer'] },
  { label: 'CI/CD (Continuous Integration / Deployment)', forms: ['ci/cd', 'cicd', 'continuous integration', 'continuous deployment', 'continuous delivery'] },
  { label: 'AWS (Amazon Web Services)', forms: ['aws', 'amazon web services'] },
  { label: 'GCP (Google Cloud Platform)', forms: ['gcp', 'google cloud', 'google cloud platform'] },
  { label: 'K8s (Kubernetes)', forms: ['k8s', 'kubernetes'] },
  { label: 'DSA (Data Structures & Algorithms)', forms: ['dsa', 'data structures and algorithms', 'data structures & algorithms', 'data structures'] },
  { label: 'DBMS (Database Management System)', forms: ['dbms', 'rdbms', 'database management system', 'database management systems', 'relational database management system'] },
  { label: 'OS (Operating Systems)', forms: ['os', 'operating system', 'operating systems'] },
  { label: 'UI (User Interface)', forms: ['ui', 'user interface'] },
  { label: 'UX (User Experience)', forms: ['ux', 'user experience'] },
  { label: 'UI/UX (User Interface & Experience)', forms: ['ui/ux', 'ui ux', 'user interface and user experience'] },
  { label: 'QA (Quality Assurance)', forms: ['qa', 'quality assurance'] },
  { label: 'SDLC (Software Development Life Cycle)', forms: ['sdlc', 'software development life cycle', 'software development lifecycle'] },
  { label: 'TDD (Test-Driven Development)', forms: ['tdd', 'test-driven development', 'test driven development'] },
  { label: 'ORM (Object-Relational Mapping)', forms: ['orm', 'object-relational mapping', 'object relational mapping'] },
  { label: 'DOM (Document Object Model)', forms: ['dom', 'document object model'] },
  { label: 'JSON (JavaScript Object Notation)', forms: ['json', 'javascript object notation'] },
  { label: 'XML (Extensible Markup Language)', forms: ['xml', 'extensible markup language'] },
  { label: 'CRUD (Create, Read, Update, Delete)', forms: ['crud', 'create read update delete'] },
  { label: 'MVC (Model-View-Controller)', forms: ['mvc', 'model-view-controller', 'model view controller'] },
  { label: 'JWT (JSON Web Token)', forms: ['jwt', 'json web token', 'json web tokens'] },
  { label: 'IoT (Internet of Things)', forms: ['iot', 'internet of things'] },
  { label: 'BMS (Battery Management System)', forms: ['bms', 'battery management system'] },
  { label: 'EV (Electric Vehicle)', forms: ['ev', 'evs', 'electric vehicle', 'electric vehicles'] },
  { label: 'RBAC (Role-Based Access Control)', forms: ['rbac', 'role-based access control', 'role based access control'] },
  { label: 'SaaS (Software as a Service)', forms: ['saas', 'software as a service'] },
  { label: 'CRM (Customer Relationship Management)', forms: ['crm', 'customer relationship management'] },
  { label: 'KPI (Key Performance Indicator)', forms: ['kpi', 'kpis', 'key performance indicator', 'key performance indicators'] },
  { label: 'BI (Business Intelligence)', forms: ['bi', 'business intelligence'] }
];

// Additional non-software skills (for marketing, analytics, UI/UX & general campus JDs)
const EXTRA_JD_TERMS = [
  'seo', 'search engine optimization', 'sem', 'search engine marketing',
  'google analytics', 'google ads', 'content marketing', 'keyword research',
  'excel', 'microsoft excel', 'power bi', 'tableau', 'figma', 'wordpress',
  'shopify', 'canva', 'autocad', 'copywriting', 'a/b testing', 'testing',
  'debugging', 'linux', 'networking', 'microservices', 'unit testing'
];

const FLATTENED_TAXONOMY = Object.values(TECH_TAXONOMY).flat();

const PRIORITY_META = {
  must_have: { label: 'Must-have', weight: 3 },
  preferred: { label: 'Preferred', weight: 2 },
  nice_to_have: { label: 'Nice-to-have', weight: 1 }
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Word/token-boundary match tolerant of punctuation like C++, Node.js, CI/CD, UI/UX.
 */
export function containsTermBoundary(textLower, term) {
  if (!textLower || !term) return false;
  const t = term.toLowerCase().trim();
  if (!t) return false;
  const escaped = escapeRegExp(t).replace(/\s+/g, '\\s+');
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
  return re.test(textLower);
}

/**
 * Count boundary-safe occurrences of a term inside text.
 */
export function countTermOccurrences(textLower, term) {
  if (!textLower || !term) return 0;
  const t = term.toLowerCase().trim();
  if (!t) return 0;
  const escaped = escapeRegExp(t).replace(/\s+/g, '\\s+');
  const re = new RegExp(`(?:^|[^a-z0-9])(${escaped})(?=$|[^a-z0-9])`, 'gi');
  let count = 0;
  while (re.exec(textLower) !== null) {
    count++;
    if (count > 50) break;
  }
  return count;
}

/**
 * Parse inline parenthetical acronym definitions inside JD text, e.g.:
 * "Search Engine Optimization (SEO)" or "SEO (Search Engine Optimization)"
 */
function extractDynamicAcronymPairs(jdText) {
  const pairs = [];
  if (!jdText) return pairs;

  const fullThenAcro = /\b([A-Za-z][A-Za-z0-9&\-\/\s]{4,48})\s*\(\s*([A-Z][A-Z0-9\/\-]{1,10})\s*\)/g;
  let m;
  while ((m = fullThenAcro.exec(jdText)) !== null) {
    const full = m[1].trim().replace(/\s+/g, ' ');
    const acro = m[2].trim();
    const words = full.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 6 && acro.length >= 2) {
      pairs.push({ acro: acro.toLowerCase(), full: full.toLowerCase(), display: `${acro} (${full})` });
    }
  }

  const acroThenFull = /\b([A-Z][A-Z0-9\/\-]{1,10})\s*\(\s*([A-Za-z][A-Za-z0-9&\-\/\s]{4,48})\s*\)/g;
  while ((m = acroThenFull.exec(jdText)) !== null) {
    const acro = m[1].trim();
    const full = m[2].trim().replace(/\s+/g, ' ');
    const words = full.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 6 && acro.length >= 2) {
      pairs.push({ acro: acro.toLowerCase(), full: full.toLowerCase(), display: `${acro} (${full})` });
    }
  }
  return pairs;
}

/**
 * Build lookup map: lowercase term -> canonical equivalence record { key, label, forms }
 */
export function buildAcronymEquivalence(jdText = '') {
  const formToGroup = new Map();

  ACRONYM_EQUIVALENCE_GROUPS.forEach((grp, idx) => {
    const forms = Array.from(new Set(grp.forms.map(f => f.toLowerCase().trim())));
    const record = { key: `grp_${idx}`, label: grp.label, forms };
    forms.forEach(f => {
      if (!formToGroup.has(f)) formToGroup.set(f, record);
    });
  });

  const dynamicPairs = extractDynamicAcronymPairs(jdText);
  dynamicPairs.forEach((p, idx) => {
    const existing = formToGroup.get(p.acro) || formToGroup.get(p.full);
    if (existing) {
      if (!existing.forms.includes(p.acro)) existing.forms.push(p.acro);
      if (!existing.forms.includes(p.full)) existing.forms.push(p.full);
    } else {
      const record = { key: `dyn_${idx}`, label: p.display, forms: [p.acro, p.full] };
      formToGroup.set(p.acro, record);
      formToGroup.set(p.full, record);
    }
  });

  return formToGroup;
}

function getAllEquivalentForms(term, formToGroup) {
  const lower = term.toLowerCase().trim();
  const forms = new Set([lower]);

  const grp = formToGroup.get(lower);
  if (grp) {
    grp.forms.forEach(f => forms.add(f));
  }

  // Bidirectional check with SKILL_KEYWORD_ALIASES from analysis-engine.js
  if (SKILL_KEYWORD_ALIASES[lower]) {
    SKILL_KEYWORD_ALIASES[lower].forEach(a => forms.add(a.toLowerCase()));
  }
  for (const [canon, aliases] of Object.entries(SKILL_KEYWORD_ALIASES)) {
    if (aliases.some(a => a.toLowerCase() === lower)) {
      forms.add(canon.toLowerCase());
    }
  }

  return {
    canonicalKey: grp ? grp.key : lower,
    displayLabel: grp ? grp.label : term,
    forms: Array.from(forms)
  };
}

/**
 * Check whether resume satisfies any equivalent form (including acronyms & full forms).
 */
function checkKeywordInResume(term, resumeLower, resumeUniqueSkills, formToGroup) {
  const { forms, displayLabel, canonicalKey } = getAllEquivalentForms(term, formToGroup);

  // 1. Check direct form & acronym/full-form list with safe word boundaries
  for (const form of forms) {
    if (containsTermBoundary(resumeLower, form)) {
      return { matched: true, matchedVia: form, displayLabel, canonicalKey, forms };
    }
  }

  // 2. Fall back to analysis-engine.js matchesSkillOrKeyword for broader taxonomy links
  if (matchesSkillOrKeyword(term, resumeLower, resumeUniqueSkills)) {
    return { matched: true, matchedVia: term.toLowerCase(), displayLabel, canonicalKey, forms };
  }

  return { matched: false, matchedVia: null, displayLabel, canonicalKey, forms };
}

/**
 * Determine priority tier (must_have | preferred | nice_to_have) for keywords from JD context.
 */
export function classifyJdKeywords(jdText, targetRole = '', formToGroup = null) {
  const map = formToGroup || buildAcronymEquivalence(jdText);
  const jdLower = (jdText || '').toLowerCase();
  const jdInfo = extractJdSkillsAndKeywords(jdText, targetRole);
  const roleProfile = targetRole && targetRole !== 'auto'
    ? findMatchingRoleProfile(targetRole)
    : null;
  const coreRoleSkills = new Set((roleProfile?.skills || []).slice(0, 6).map(s => s.toLowerCase()));

  // Scan JD lines to tag each line's contextual priority
  const lines = jdText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let activeTier = null; // null = not yet inside a named priority section
  const taggedLines = lines.map(line => {
    const l = line.toLowerCase();
    const looksLikeHeading = l.length <= 80 && (
      l.endsWith(':') ||
      /^(?:required|must[\s-]have|mandatory|minimum|essential|preferred|nice[\s-]to[\s-]have|good[\s-]to[\s-]have|bonus|optional|plus|responsibilities|qualifications|skills|key\s+skills|technical\s+skills)/i.test(l)
    );

    if (looksLikeHeading) {
      if (/\b(?:nice[\s-]to[\s-]have|good[\s-]to[\s-]have|bonus|optional|added\s+advantage|brownie\s+points)\b/i.test(l)) {
        activeTier = 'nice_to_have';
      } else if (/\b(?:preferred|desirable|recommended|plus)\b/i.test(l)) {
        activeTier = 'preferred';
      } else if (/\b(?:must[\s-]have|required|mandatory|minimum\s+qualifications|essential|core\s+(?:skills|requirements|competencies)|key\s+skills|technical\s+skills)\b/i.test(l)) {
        activeTier = 'must_have';
      } else if (/\b(?:responsibilities|qualifications|what\s+you|skills)\b/i.test(l)) {
        activeTier = 'preferred';
      }
    }

    let lineTier = activeTier;
    if (/\b(?:nice[\s-]to[\s-]have|good[\s-]to[\s-]have|bonus|optional|added\s+advantage)\b/i.test(l)) {
      lineTier = 'nice_to_have';
    } else if (/\b(?:preferred|strong\s+plus|good\s+understanding|desirable)\b/i.test(l)) {
      lineTier = 'preferred';
    } else if (/\b(?:must[\s-]have|required|mandatory|minimum|essential|strong\s+(?:proficiency|foundation|knowledge))\b/i.test(l)) {
      lineTier = 'must_have';
    }

    return { lower: l, tier: lineTier };
  });

  // Assemble candidate raw terms from JD
  const candidatePool = [];
  const seenRaw = new Set();
  const pushCandidate = (raw, source) => {
    const clean = raw.toLowerCase().trim().replace(/[.:;]+$/, '');
    if (!clean || clean.length < 2 || seenRaw.has(clean)) return;
    seenRaw.add(clean);
    candidatePool.push({ raw: clean, source });
  };

  jdInfo.explicitSkills.forEach(s => pushCandidate(s, 'explicit'));
  jdInfo.scannedSkills.forEach(s => pushCandidate(s, 'taxonomy'));
  EXTRA_JD_TERMS.forEach(t => {
    if (containsTermBoundary(jdLower, t)) pushCandidate(t, 'extra_skill');
  });
  for (const [form] of map.entries()) {
    if (containsTermBoundary(jdLower, form)) pushCandidate(form, 'acronym_group');
  }
  jdInfo.cleanTokens.slice(0, 12).forEach(tok => pushCandidate(tok, 'domain_token'));

  // Deduplicate canonical concepts (so e.g. SEO and Search Engine Optimization collapse to 1 item)
  const dedupedByCanon = new Map();

  for (const cand of candidatePool) {
    const eq = getAllEquivalentForms(cand.raw, map);
    // Count how often any form appears in the JD and detect strongest priority line cue
    let jdFreq = 0;
    eq.forms.forEach(f => { jdFreq += countTermOccurrences(jdLower, f); });

    let foundLineTier = null;
    for (const tl of taggedLines) {
      if (eq.forms.some(f => containsTermBoundary(tl.lower, f))) {
        if (tl.tier === 'must_have') { foundLineTier = 'must_have'; break; }
        if (tl.tier === 'preferred' && foundLineTier !== 'must_have') foundLineTier = 'preferred';
        if (tl.tier === 'nice_to_have' && !foundLineTier) foundLineTier = 'nice_to_have';
      }
    }

    let priority = foundLineTier;
    if (!priority) {
      if (cand.source === 'explicit' || eq.forms.some(f => coreRoleSkills.has(f)) || jdFreq >= 2) {
        priority = 'must_have';
      } else if (cand.source === 'taxonomy' || cand.source === 'extra_skill' || cand.source === 'acronym_group') {
        priority = 'preferred';
      } else {
        priority = 'nice_to_have';
      }
    }

    const existing = dedupedByCanon.get(eq.canonicalKey);
    if (!existing) {
      dedupedByCanon.set(eq.canonicalKey, {
        keyword: eq.displayLabel,
        canonicalKey: eq.canonicalKey,
        rawTerms: [cand.raw],
        priority,
        jdFreq,
        source: cand.source
      });
    } else {
      if (!existing.rawTerms.includes(cand.raw)) existing.rawTerms.push(cand.raw);
      // Upgrade priority if a stronger cue was found for its sibling form
      if (PRIORITY_META[priority].weight > PRIORITY_META[existing.priority].weight) {
        existing.priority = priority;
      }
    }
  }

  return Array.from(dedupedByCanon.values())
    .sort((a, b) => PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight || b.jdFreq - a.jdFreq)
    .slice(0, 28);
}

/**
 * Extract basic skills & detected sections from resume text safely.
 */
function extractResumeSignals(resumeText) {
  const lower = resumeText.toLowerCase();
  const uniqueSkills = [];
  FLATTENED_TAXONOMY.forEach(skill => {
    if (containsTermBoundary(lower, skill) && !uniqueSkills.includes(skill)) {
      uniqueSkills.push(skill);
    }
  });

  const sections = {
    summary: /\b(?:summary|professional summary|career objective|objective|about me)\b/i.test(resumeText),
    skills: /\b(?:skills|technical skills|core competencies|tech stack|technologies)\b/i.test(resumeText),
    projects: /\b(?:projects|key projects|academic projects|personal projects)\b/i.test(resumeText),
    experience: /\b(?:experience|work experience|internships?|employment)\b/i.test(resumeText),
    education: /\b(?:education|b\.tech|b\.e|bca|mca|cgpa|university|college)\b/i.test(resumeText),
    certifications: /\b(?:certifications?|courses?|licenses?)\b/i.test(resumeText)
  };

  return { lower, uniqueSkills, sections };
}

/**
 * Deterministic recommendation for which resume section fits a missing keyword.
 */
export function suggestPlacementSection(keyword, resumeSections = {}) {
  const k = keyword.toLowerCase();

  if (/\b(?:certif|course|badge|training)\b/i.test(k)) {
    return {
      section: 'Certifications / Courses',
      tip: 'List the completed certification title and issuing organization if you earned one.'
    };
  }

  if (/\b(?:agile|scrum|jira|ci\/cd|testing|unit testing|tdd|sdlc|collaboration|debugging|monitoring|analytics)\b/i.test(k)) {
    return {
      section: resumeSections.experience ? 'Work Experience / Internships or Projects' : 'Projects',
      tip: 'Describe how you applied this workflow or practice inside a real project or internship bullet.'
    };
  }

  if (/\b(?:seo|sem|search engine|strategy|communication|architecture|system design|problem solving|kpi)\b/i.test(k)) {
    return {
      section: resumeSections.projects ? 'Projects & Professional Summary' : 'Technical Skills & Summary',
      tip: 'Include in your Summary or Projects bullet explaining the measurable outcome you achieved with it.'
    };
  }

  return {
    section: resumeSections.projects ? 'Technical Skills & Projects' : 'Technical Skills',
    tip: 'Add it under Technical Skills and back it up inside a genuine project or internship bullet.'
  };
}

/**
 * Detect unnatural keyword stuffing or verbatim JD pasting inside resume text.
 */
export function checkNaturalKeywordUsage(resumeText, jdKeywords, formToGroup) {
  const warnings = [];
  const resumeLower = resumeText.toLowerCase();
  const totalWords = resumeText.split(/\s+/).filter(Boolean).length;

  // 1. Check excessive repetition of any individual keyword/concept
  const repeatedTerms = [];
  for (const item of jdKeywords) {
    const eq = getAllEquivalentForms(item.rawTerms[0], formToGroup);
    let totalCount = 0;
    eq.forms.forEach(f => {
      totalCount += countTermOccurrences(resumeLower, f);
    });
    if (totalCount >= 6 || (totalWords >= 80 && (totalCount / totalWords) > 0.045 && totalCount >= 4)) {
      repeatedTerms.push(`${item.keyword} (${totalCount}×)`);
    }
  }
  if (repeatedTerms.length > 0) {
    warnings.push({
      title: 'Repeated keywords may trigger stuffing filters',
      detail: `These terms appear unusually often in your resume: ${repeatedTerms.slice(0, 4).join(', ')}. Aim for 1–3 natural mentions across Skills and project bullets.`
    });
  }

  // 2. Check dense comma-separated keyword walls with minimal bullet context
  const lines = resumeText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const commaDenseLines = lines.filter(line => (line.match(/,/g) || []).length >= 14);
  const bulletLines = lines.filter(line => /^[•\-*▪●]/.test(line) || /\b(?:built|developed|implemented|created|designed|led|optimized|deployed|improved)\b/i.test(line));
  if (commaDenseLines.length > 0 && bulletLines.length < 3) {
    warnings.push({
      title: 'Long comma-separated skill list without project context',
      detail: 'Packing many terms into a flat list with very few action bullets looks automated to reviewers. Back key tools with concise project outcomes.'
    });
  }

  return warnings;
}

/**
 * Main deterministic JD vs Resume comparison function (pure, browser-safe).
 */
export function runJdMatchAnalysis(resumeText, jobDescription, targetRole = 'auto') {
  const cleanResume = typeof resumeText === 'string' ? resumeText.trim() : '';
  const cleanJd = typeof jobDescription === 'string' ? jobDescription.trim() : '';

  if (cleanResume.length < 30) {
    return {
      ok: false,
      error: 'Please upload a resume file or paste at least a short draft of your resume text.'
    };
  }

  // Re-use non-resume document validation to catch course certificates, marksheets, or lab manuals
  const docValidation = validateResumeDocument(cleanResume);
  if (!docValidation.isValid && docValidation.documentType !== 'incomplete_resume') {
    return {
      ok: false,
      error: `${docValidation.reason}. ${docValidation.details}`
    };
  }

  const jdWords = cleanJd.split(/\s+/).filter(Boolean);
  if (cleanJd.length < 25 || jdWords.length < 5) {
    return {
      ok: false,
      error: 'Please paste a full Job Description (at least a few sentences or bullet requirements) to match accurately.'
    };
  }

  const formToGroup = buildAcronymEquivalence(cleanJd);
  const jdKeywords = classifyJdKeywords(cleanJd, targetRole, formToGroup);

  if (jdKeywords.length === 0) {
    return {
      ok: false,
      error: 'Could not find recognizable role skills or requirements in that Job Description. Try pasting the Qualifications or Skills section.'
    };
  }

  const { lower: resumeLower, uniqueSkills, sections } = extractResumeSignals(cleanResume);

  const matched = [];
  const missing = [];
  let earnedWeight = 0;
  let totalWeight = 0;

  const counts = {
    must_have: { matched: 0, total: 0 },
    preferred: { matched: 0, total: 0 },
    nice_to_have: { matched: 0, total: 0 }
  };

  for (const kw of jdKeywords) {
    const meta = PRIORITY_META[kw.priority];
    totalWeight += meta.weight;
    counts[kw.priority].total++;

    // Check against resume (treats acronyms and full forms symmetrically)
    let hit = { matched: false };
    for (const raw of kw.rawTerms) {
      const check = checkKeywordInResume(raw, resumeLower, uniqueSkills, formToGroup);
      if (check.matched) {
        hit = check;
        break;
      }
    }

    if (hit.matched) {
      earnedWeight += meta.weight;
      counts[kw.priority].matched++;
      matched.push({
        keyword: kw.keyword,
        priority: kw.priority,
        priorityLabel: meta.label,
        matchedVia: hit.matchedVia
      });
    } else {
      const placement = suggestPlacementSection(kw.keyword, sections);
      missing.push({
        keyword: kw.keyword,
        priority: kw.priority,
        priorityLabel: meta.label,
        suggestedSection: placement.section,
        tip: placement.tip,
        honestyWarning: 'Only add this if you genuinely have this skill'
      });
    }
  }

  const matchScore = Math.min(100, Math.max(0, Math.round((earnedWeight / Math.max(1, totalWeight)) * 100)));
  const unnaturalWarnings = checkNaturalKeywordUsage(cleanResume, jdKeywords, formToGroup);

  // Additional check: raw copied JD phrasing pasted inside resume
  const jdLongChunks = cleanJd
    .split(/[\n.;]+/)
    .map(s => s.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(s => s.split(' ').length >= 8);
  const normalizedResume = cleanResume.toLowerCase().replace(/\s+/g, ' ');
  if (jdLongChunks.some(chunk => normalizedResume.includes(chunk))) {
    unnaturalWarnings.push({
      title: 'Verbatim job description sentence detected',
      detail: 'A full multi-word sentence from the Job Description appears verbatim in your resume. Rewrite achievements in your own words to reflect real work.'
    });
  }

  return {
    ok: true,
    matchScore,
    matched,
    missing,
    counts,
    unnaturalWarnings,
    resumeWordCount: cleanResume.split(/\s+/).filter(Boolean).length,
    jdKeywordCount: jdKeywords.length
  };
}

// ─── DOM WIRING (runs only when loaded inside matcher.html) ─────────
function initMatcherPage() {
  if (typeof document === 'undefined') return;
  const formEl = document.getElementById('matcherForm');
  if (!formEl) return;

  const fileInput = document.getElementById('matcherFileInput');
  const dropzone = document.getElementById('matcherDropzone');
  const fileInfoBox = document.getElementById('matcherFileInfo');
  const fileNameLabel = document.getElementById('matcherFileName');
  const removeFileBtn = document.getElementById('matcherRemoveFileBtn');
  const resumeTextarea = document.getElementById('matcherResumeText');
  const clearResumeBtn = document.getElementById('matcherClearResumeBtn');
  const roleSelect = document.getElementById('matcherRoleSelect');
  const customRoleWrap = document.getElementById('matcherCustomRoleWrap');
  const customRoleInput = document.getElementById('matcherCustomRoleInput');
  const jdTextarea = document.getElementById('matcherJdText');
  const analyzeBtn = document.getElementById('analyzeMatchBtn');

  const emptyState = document.getElementById('matcherEmptyState');
  const loadingState = document.getElementById('matcherLoadingState');
  const loadingMsg = document.getElementById('matcherLoadingMsg');
  const errorState = document.getElementById('matcherErrorState');
  const errorMsg = document.getElementById('matcherErrorMsg');
  const resultsWrap = document.getElementById('matcherResults');

  // Populate Target Role options cleanly from ROLE_PROFILES
  if (roleSelect && roleSelect.options.length <= 1) {
    ROLE_PROFILES.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.title;
      opt.textContent = p.title;
      roleSelect.appendChild(opt);
    });
    const extraRoles = ['Digital Marketing / SEO Specialist', 'UI/UX Designer'];
    extraRoles.forEach(r => {
      const opt = document.createElement('option');
      opt.value = r;
      opt.textContent = r;
      roleSelect.appendChild(opt);
    });
    const customOpt = document.createElement('option');
    customOpt.value = '__custom__';
    customOpt.textContent = 'Other / Custom Role...';
    roleSelect.appendChild(customOpt);
  }

  roleSelect?.addEventListener('change', () => {
    if (customRoleWrap) {
      customRoleWrap.classList.toggle('hidden', roleSelect.value !== '__custom__');
    }
  });

  function setUiState(state, message = '') {
    emptyState?.classList.toggle('hidden', state !== 'empty');
    loadingState?.classList.toggle('hidden', state !== 'loading');
    errorState?.classList.toggle('hidden', state !== 'error');
    resultsWrap?.classList.toggle('hidden', state !== 'results');
    if (state === 'loading' && loadingMsg) loadingMsg.textContent = message || 'Analyzing match...';
    if (state === 'error' && errorMsg) errorMsg.textContent = message;
  }

  async function handleFileUpload(file) {
    if (!file) return;
    setUiState('loading', `Reading "${file.name}" in your browser...`);
    if (analyzeBtn) analyzeBtn.disabled = true;

    try {
      const extracted = await extractTextFromFile(file);
      if (!extracted || extracted.trim().length < 20) {
        throw new Error('Could not extract readable text from this file. If it is a scanned image PDF, please paste your resume text instead.');
      }
      if (resumeTextarea) resumeTextarea.value = extracted.trim();
      if (fileNameLabel) fileNameLabel.textContent = file.name;
      fileInfoBox?.classList.remove('hidden');
      setUiState('empty');
    } catch (err) {
      setUiState('error', err.message || 'Unable to parse uploaded file.');
    } finally {
      if (analyzeBtn) analyzeBtn.disabled = false;
    }
  }

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
  });

  if (dropzone) {
    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) handleFileUpload(file);
    });
  }

  removeFileBtn?.addEventListener('click', () => {
    if (fileInput) fileInput.value = '';
    fileInfoBox?.classList.add('hidden');
    if (fileNameLabel) fileNameLabel.textContent = '';
  });

  clearResumeBtn?.addEventListener('click', () => {
    if (resumeTextarea) resumeTextarea.value = '';
    if (fileInput) fileInput.value = '';
    fileInfoBox?.classList.add('hidden');
    setUiState('empty');
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderResults(res) {
    const scoreNumEl = document.getElementById('matcherScoreNum');
    const scoreVerdictEl = document.getElementById('matcherScoreVerdict');
    const scoreSummaryEl = document.getElementById('matcherScoreSummary');
    const ringFillEl = document.getElementById('matcherRingFill');
    const tierStatsEl = document.getElementById('matcherTierStats');
    const stuffingBoxEl = document.getElementById('matcherStuffingBox');
    const matchedListEl = document.getElementById('matcherMatchedList');
    const missingListEl = document.getElementById('matcherMissingList');

    if (scoreNumEl) scoreNumEl.textContent = String(res.matchScore);
    if (ringFillEl) {
      const circumference = 314;
      const offset = circumference - (res.matchScore / 100) * circumference;
      ringFillEl.style.strokeDashoffset = String(offset);
      ringFillEl.style.stroke = res.matchScore >= 75 ? '#10b981' : res.matchScore >= 50 ? '#0284c7' : '#ef4444';
    }

    if (scoreVerdictEl) {
      if (res.matchScore >= 75) {
        scoreVerdictEl.textContent = 'Strong Alignment';
        scoreVerdictEl.className = 'verdict-pill verdict-good';
      } else if (res.matchScore >= 50) {
        scoreVerdictEl.textContent = 'Moderate Match — Review Missing Must-Haves';
        scoreVerdictEl.className = 'verdict-pill verdict-mid';
      } else {
        scoreVerdictEl.textContent = 'Low Alignment — Key Gaps Detected';
        scoreVerdictEl.className = 'verdict-pill verdict-low';
      }
    }

    if (scoreSummaryEl) {
      scoreSummaryEl.textContent = `Checked ${res.jdKeywordCount} weighted keywords and phrases from the Job Description across your ${res.resumeWordCount}-word resume. Acronyms and full forms are matched equally.`;
    }

    if (tierStatsEl) {
      tierStatsEl.innerHTML = [
        { key: 'must_have', label: 'Must-have', cls: 'tier-must' },
        { key: 'preferred', label: 'Preferred', cls: 'tier-pref' },
        { key: 'nice_to_have', label: 'Nice-to-have', cls: 'tier-nice' }
      ].map(t => {
        const c = res.counts[t.key];
        return `<div class="matcher-tier-chip ${t.cls}"><span>${t.label}</span><strong>${c.matched} / ${c.total}</strong></div>`;
      }).join('');
    }

    if (stuffingBoxEl) {
      if (res.unnaturalWarnings.length > 0) {
        stuffingBoxEl.classList.remove('hidden');
        stuffingBoxEl.innerHTML = res.unnaturalWarnings.map(w => `
          <div class="matcher-warning-item">
            <strong>Warning: ${escapeHtml(w.title)}</strong>
            <p>${escapeHtml(w.detail)}</p>
          </div>
        `).join('');
      } else {
        stuffingBoxEl.classList.add('hidden');
        stuffingBoxEl.innerHTML = '';
      }
    }

    if (matchedListEl) {
      matchedListEl.innerHTML = res.matched.length > 0
        ? res.matched.map(m => `
          <div class="matcher-kw-card matched">
            <div class="matcher-kw-top">
              <span class="matcher-kw-name">${escapeHtml(m.keyword)}</span>
              <span class="matcher-prio-badge prio-${m.priority}">${escapeHtml(m.priorityLabel)}</span>
            </div>
            <div class="matcher-kw-sub">Found in resume via: <code>${escapeHtml(m.matchedVia)}</code></div>
          </div>
        `).join('')
        : '<p class="matcher-empty-msg">No keywords from the job description matched your resume yet.</p>';
    }

    if (missingListEl) {
      missingListEl.innerHTML = res.missing.length > 0
        ? res.missing.map(m => `
          <div class="matcher-kw-card missing">
            <div class="matcher-kw-top">
              <span class="matcher-kw-name">${escapeHtml(m.keyword)}</span>
              <span class="matcher-prio-badge prio-${m.priority}">${escapeHtml(m.priorityLabel)}</span>
            </div>
            <div class="matcher-kw-sub"><strong>Suggested section:</strong> ${escapeHtml(m.suggestedSection)}</div>
            <div class="matcher-kw-tip">${escapeHtml(m.tip)}</div>
            <div class="matcher-honesty-note">${escapeHtml(m.honestyWarning)}</div>
          </div>
        `).join('')
        : '<p class="matcher-empty-msg">Great coverage — every detected keyword from this Job Description already appears in your resume.</p>';
    }

    setUiState('results');
  }

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const resumeText = resumeTextarea?.value || '';
    const jdText = jdTextarea?.value || '';
    let selectedRole = roleSelect?.value || 'auto';
    if (selectedRole === '__custom__') {
      selectedRole = customRoleInput?.value?.trim() || 'auto';
    }

    setUiState('loading', 'Comparing resume keywords, acronyms, and priority sections...');
    if (analyzeBtn) analyzeBtn.disabled = true;

    // Brief micro-delay so the loading indicator renders smoothly before synchronous analysis
    setTimeout(() => {
      try {
        const result = runJdMatchAnalysis(resumeText, jdText, selectedRole);
        if (!result.ok) {
          setUiState('error', result.error);
        } else {
          renderResults(result);
        }
      } catch (err) {
        setUiState('error', err.message || 'An unexpected error occurred while analyzing the match.');
      } finally {
        if (analyzeBtn) analyzeBtn.disabled = false;
      }
    }, 30);
  });

  setUiState('empty');
}

initMatcherPage();
