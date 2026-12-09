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
  { label: 'RAG (Retrieval-Augmented Generation)', forms: ['rag', 'retrieval-augmented generation', 'retrieval augmented generation'] },
  { label: 'PostgreSQL', forms: ['postgresql', 'postgres'] },
  { label: 'React', forms: ['react', 'react.js', 'reactjs'] },
  { label: 'Node.js', forms: ['node.js', 'nodejs'] },
  { label: 'Python', forms: ['python', 'py'] },
  { label: 'C++', forms: ['c++', 'cpp'] },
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

// Expanded curated tools, libraries, frameworks, cloud services, and certifications
const CURATED_TECH_AND_DOMAIN_SKILLS = [
  // Analytics, Marketing, Design & Core Engineering tools
  'seo', 'search engine optimization', 'sem', 'search engine marketing',
  'google analytics', 'google ads', 'content marketing', 'keyword research',
  'excel', 'microsoft excel', 'power bi', 'tableau', 'figma', 'wordpress',
  'shopify', 'canva', 'autocad', 'copywriting', 'a/b testing', 'unit testing',
  'integration testing', 'debugging', 'linux', 'networking', 'microservices',
  // AI / ML / Data Stack
  'hugging face', 'huggingface', 'langchain', 'llamaindex', 'rag',
  'retrieval-augmented generation', 'vector database', 'vector databases',
  'faiss', 'pinecone', 'chromadb', 'weaviate', 'milvus',
  'mlflow', 'kubeflow', 'mlops', 'weights & biases', 'wandb',
  'transformers', 'spacy', 'nltk', 'xgboost', 'lightgbm', 'catboost',
  'matplotlib', 'seaborn', 'plotly', 'streamlit', 'gradio',
  'openai api', 'gemini api', 'vertex ai', 'bedrock', 'sagemaker',
  'spark', 'pyspark', 'airflow', 'kafka', 'hadoop', 'dbt', 'snowflake', 'bigquery',
  // Web / Backend / Cloud / QA tools
  'fastapi', 'flask', 'django', 'spring boot', 'nestjs', 'next.js', 'nuxt',
  'graphql', 'grpc', 'pytest', 'playwright', 'selenium', 'junit', 'postman',
  'swagger', 'openapi', 'prometheus', 'grafana', 'helm', 'terraform', 'ansible',
  'oauth', 'jwt', 'rbac', 'websockets', 'celery', 'rabbitmq'
];

// Recognized certifications and exam credentials
const KNOWN_CERTIFICATIONS = [
  'aws certified', 'aws solutions architect', 'aws cloud practitioner',
  'azure fundamentals', 'az-900', 'ai-900', 'dp-900', 'azure developer',
  'google cloud certified', 'associate cloud engineer',
  'tensorflow developer certificate', 'cka', 'ckad', 'ccna',
  'comptia security+', 'comptia network+', 'comptia a+',
  'certified scrum master', 'csm', 'pmp', 'oracle certified',
  'google analytics certification', 'nptel'
];

// Meaningful multi-word role titles and domain specialty phrases
const SPECIALTY_AND_ROLE_PHRASES = [
  'machine learning', 'deep learning', 'computer vision', 'natural language processing',
  'generative ai', 'large language model', 'large language models',
  'data science', 'data engineering', 'data analytics', 'business intelligence',
  'predictive modeling', 'statistical modeling', 'feature engineering',
  'model deployment', 'fine-tuning', 'prompt engineering', 'neural networks',
  'time series', 'recommendation systems', 'reinforcement learning', 'transfer learning',
  'full stack', 'backend development', 'frontend development', 'web development',
  'cloud computing', 'system design', 'software architecture', 'cyber security',
  'embedded systems', 'quality assurance', 'search engine optimization',
  'search engine marketing', 'data structures and algorithms', 'data structures & algorithms',
  ...ROLE_PROFILES.map(p => p.title.toLowerCase()),
  ...ROLE_PROFILES.flatMap(p => (p.aliases || []).filter(a => a.includes(' ')).map(a => a.toLowerCase()))
];

const FLATTENED_TAXONOMY = Object.values(TECH_TAXONOMY).flat();
const ROLE_SKILLS_ALL = ROLE_PROFILES.flatMap(p => p.skills || []).map(s => s.toLowerCase());
const VERIFIED_SKILL_LOOKUP = new Set([
  ...FLATTENED_TAXONOMY.map(s => s.toLowerCase()),
  ...ROLE_SKILLS_ALL,
  ...CURATED_TECH_AND_DOMAIN_SKILLS,
  ...KNOWN_CERTIFICATIONS,
  ...SPECIALTY_AND_ROLE_PHRASES
]);

// Ordinary prose words, generic verbs/nouns, and standalone non-skill titles that must NEVER appear as keywords
export const STOP_AND_GENERIC_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'with', 'that', 'this', 'these', 'those',
  'from', 'have', 'has', 'had', 'will', 'would', 'should', 'could', 'can', 'may',
  'your', 'our', 'their', 'about', 'must', 'into', 'onto', 'over', 'under',
  'include', 'includes', 'including', 'included', 'focus', 'focuses', 'focused', 'focusing',
  'application', 'applications', 'app', 'apps', 'scaling', 'scale', 'scaled', 'scalable',
  'engineer', 'engineers', 'engineering', 'developer', 'developers', 'developing', 'develop', 'developed',
  'team', 'teams', 'teamwork', 'role', 'roles', 'work', 'works', 'working', 'worked',
  'strong', 'ability', 'abilities', 'responsibilities', 'responsibility', 'responsible',
  'build', 'builds', 'building', 'built', 'design', 'designs', 'designing', 'designed',
  'create', 'creates', 'creating', 'created', 'manage', 'manages', 'managing', 'managed',
  'support', 'supports', 'supporting', 'maintain', 'maintains', 'maintaining',
  'collaborate', 'collaborating', 'collaboration', 'knowledge', 'understand', 'understanding',
  'proficiency', 'proficient', 'familiarity', 'familiar', 'experience', 'experienced', 'experiences',
  'requirement', 'requirements', 'required', 'qualification', 'qualifications', 'qualified',
  'preferred', 'prefer', 'nice', 'good', 'great', 'best', 'better', 'plus', 'bonus', 'optional',
  'mandatory', 'essential', 'core', 'key', 'basic', 'advanced', 'modern', 'real', 'world',
  'use', 'uses', 'using', 'used', 'across', 'within', 'through', 'various', 'multiple',
  'related', 'relevant', 'field', 'fields', 'domain', 'domains', 'hands', 'hands-on',
  'based', 'driven', 'oriented', 'end', 'high', 'large', 'small', 'complex', 'simple', 'new',
  'solution', 'solutions', 'project', 'projects', 'system', 'systems', 'service', 'services',
  'tool', 'tools', 'technology', 'technologies', 'tech', 'framework', 'frameworks', 'library', 'libraries',
  'skill', 'skills', 'task', 'tasks', 'code', 'coding', 'software', 'product', 'products',
  'company', 'business', 'client', 'clients', 'user', 'users', 'customer', 'customers',
  'model', 'models', 'modeling', 'data', 'write', 'writing', 'written', 'help', 'helps',
  'ensure', 'ensuring', 'improve', 'improving', 'improvement', 'performance', 'quality',
  'process', 'processes', 'production', 'deploy', 'deploying', 'deployment', 'integrate', 'integrating',
  'candidate', 'candidates', 'applicant', 'applicants', 'fresher', 'freshers', 'graduate', 'graduates',
  'intern', 'interns', 'internship', 'internships', 'degree', 'bachelor', 'master', 'btech', 'be', 'mca', 'bca',
  'opportunity', 'opportunities', 'position', 'job', 'jobs', 'career', 'looking', 'seeking',
  'ideal', 'equivalent', 'etc', 'other', 'well', 'such', 'like', 'also', 'both', 'each', 'every',
  'year', 'years', 'month', 'months', 'india', 'remote', 'hybrid', 'onsite', 'full-time', 'part-time'
]);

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
function cleanAcronymPhrase(raw) {
  const words = raw.trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
  while (words.length > 1 && STOP_AND_GENERIC_WORDS.has(words[0].toLowerCase())) {
    words.shift();
  }
  return words.join(' ');
}

function isValidDynamicPair(acro, full) {
  const fullClean = cleanAcronymPhrase(full);
  const fullWords = fullClean.split(/\s+/).filter(Boolean);
  if (fullWords.length < 2 || fullWords.length > 5 || acro.length < 2) return null;
  // Require every content word not to be pure trailing filler
  const nonStop = fullWords.filter(w => !STOP_AND_GENERIC_WORDS.has(w.toLowerCase()));
  if (nonStop.length < 2) return null;
  // Require initial alignment between acronym characters and phrase words (prevents spurious matches)
  const acroLetters = acro.replace(/[^A-Za-z]/g, '').toUpperCase();
  const initials = fullWords.map(w => w[0].toUpperCase()).join('');
  const nonStopInitials = nonStop.map(w => w[0].toUpperCase()).join('');
  if (acroLetters.length >= 2 && !(initials.includes(acroLetters[0]) && nonStopInitials.includes(acroLetters[acroLetters.length - 1]))) {
    return null;
  }
  return { acro: acro.toLowerCase(), full: fullClean.toLowerCase(), display: `${acro} (${fullClean})` };
}

function extractDynamicAcronymPairs(jdText) {
  const pairs = [];
  if (!jdText) return pairs;

  // Match within a single line/phrase (space only, never crossing newlines or bullet symbols)
  const fullThenAcro = /\b([A-Za-z][A-Za-z0-9&\/\- ]{3,45})[ \t]*\(\s*([A-Z][A-Z0-9\/\-]{1,10})\s*\)/g;
  let m;
  while ((m = fullThenAcro.exec(jdText)) !== null) {
    const valid = isValidDynamicPair(m[2].trim(), m[1]);
    if (valid) pairs.push(valid);
  }

  const acroThenFull = /\b([A-Z][A-Z0-9\/\-]{1,10})[ \t]*\(\s*([A-Za-z][A-Za-z0-9&\/\- ]{3,45})\s*\)/g;
  while ((m = acroThenFull.exec(jdText)) !== null) {
    const valid = isValidDynamicPair(m[1].trim(), m[2]);
    if (valid) pairs.push(valid);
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

  return {
    canonicalKey: grp ? grp.key : lower,
    displayLabel: grp ? grp.label : term,
    forms: Array.from(forms)
  };
}

/**
 * Check whether resume satisfies any equivalent form (exact skill, spelling variant, or acronym/full-form pair).
 */
function checkKeywordInResume(term, resumeLower, resumeUniqueSkills, formToGroup) {
  const { forms, displayLabel, canonicalKey } = getAllEquivalentForms(term, formToGroup);

  for (const form of forms) {
    if (containsTermBoundary(resumeLower, form) || resumeUniqueSkills.includes(form)) {
      return { matched: true, matchedVia: form, displayLabel, canonicalKey, forms };
    }
  }

  return { matched: false, matchedVia: null, displayLabel, canonicalKey, forms };
}

/**
 * Strip leading JD filler prefixes from explicit list fragments and validate whether a term is a real skill/tool/cert/role phrase.
 */
function sanitizeExplicitSkillFragment(raw) {
  let cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/^(?:experience\s+(?:with|in)|proficiency\s+(?:in|with)|strong\s+(?:knowledge|understanding|background|foundation)\s+(?:of|in)|knowledge\s+of|familiarity\s+with|hands-on\s+(?:experience\s+)?(?:in|with)|working\s+knowledge\s+of|ability\s+to|understanding\s+of|skills?\s+in)\s+/i, '')
    .replace(/[.:;]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip trailing generic nouns like "ai applications" -> keep "ai" only if verified, drop generic fragments
  cleaned = cleaned.replace(/\s+(?:applications?|solutions?|systems?|projects?|tools?|technologies|frameworks?|skills?|experience)$/i, '').trim();
  return cleaned;
}

export function isMeaningfulKeyword(term, source, formToGroup) {
  const t = (term || '').toLowerCase().trim();
  if (!t || t.length < 2) return false;
  if (STOP_AND_GENERIC_WORDS.has(t)) return false;

  // Reject single ordinary generic verbs/gerunds/plural filler unless explicitly verified
  if (VERIFIED_SKILL_LOOKUP.has(t)) return true;
  if (formToGroup && formToGroup.has(t)) return true;
  if (/\b(?:certified|certification|certificate|az-900|ai-900|dp-900)\b/i.test(t) && t.split(/\s+/).length <= 5) return true;

  // Only allow uncatalogued explicit skill fragments if concise (<=3 words), free of stop words, and non-prose
  if (source === 'explicit') {
    const words = t.split(/\s+/).filter(Boolean);
    if (words.length === 0 || words.length > 3) return false;
    if (words.some(w => STOP_AND_GENERIC_WORDS.has(w))) return false;
    if (words.length === 1 && /(?:ing|ed|ly|tion|tions|ment|ments)$/.test(t) && !VERIFIED_SKILL_LOOKUP.has(t)) {
      return false;
    }
    return true;
  }

  return false;
}

/**
 * Determine priority tier (must_have | preferred | nice_to_have) for meaningful keywords only.
 */
export function classifyJdKeywords(jdText, targetRole = '', formToGroup = null) {
  const map = formToGroup || buildAcronymEquivalence(jdText);
  const jdLower = (jdText || '').toLowerCase();
  const jdInfo = extractJdSkillsAndKeywords(jdText, targetRole);
  const roleQuery = targetRole && targetRole !== 'auto'
    ? targetRole
    : (jdText.split(/\r?\n/)[0] || '');
  const roleProfile = roleQuery ? findMatchingRoleProfile(roleQuery) : null;
  const coreRoleSkills = new Set((roleProfile?.skills || []).slice(0, 6).map(s => s.toLowerCase()));

  // Scan JD lines to tag each line's contextual priority
  const lines = jdText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  let activeTier = null;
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

  // Assemble strictly filtered meaningful candidate terms (no generic prose cleanTokens)
  const candidatePool = [];
  const seenRaw = new Set();
  const pushCandidate = (raw, source) => {
    const clean = source === 'explicit' ? sanitizeExplicitSkillFragment(raw) : raw.toLowerCase().trim().replace(/[.:;]+$/, '');
    if (!isMeaningfulKeyword(clean, source, map)) return;
    if (seenRaw.has(clean)) return;
    seenRaw.add(clean);
    candidatePool.push({ raw: clean, source });
  };

  jdInfo.explicitSkills.forEach(s => pushCandidate(s, 'explicit'));
  jdInfo.scannedSkills.forEach(s => pushCandidate(s, 'taxonomy'));

  // Scan curated skills, certifications, and role/specialty phrases safely across JD
  VERIFIED_SKILL_LOOKUP.forEach(term => {
    if (containsTermBoundary(jdLower, term)) {
      pushCandidate(term, 'verified_skill');
    }
  });

  for (const [form] of map.entries()) {
    if (containsTermBoundary(jdLower, form)) {
      pushCandidate(form, 'acronym_group');
    }
  }

  // Deduplicate canonical concepts (so e.g. SEO and Search Engine Optimization collapse to 1 item)
  const dedupedByCanon = new Map();

  for (const cand of candidatePool) {
    const eq = getAllEquivalentForms(cand.raw, map);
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
      } else if (cand.source === 'taxonomy' || cand.source === 'verified_skill' || cand.source === 'acronym_group') {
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
      if (PRIORITY_META[priority].weight > PRIORITY_META[existing.priority].weight) {
        existing.priority = priority;
      }
    }
  }

  // Keep Nice-to-have bounded so secondary verified items don't dilute core requirements
  const allItems = Array.from(dedupedByCanon.values())
    .sort((a, b) => PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight || b.jdFreq - a.jdFreq);

  const mustAndPref = allItems.filter(i => i.priority !== 'nice_to_have');
  const niceOnly = allItems.filter(i => i.priority === 'nice_to_have').slice(0, 6);

  return [...mustAndPref, ...niceOnly].slice(0, 26);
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

  if (/\b(?:certif\w*|course\w*|badge\w*|training|az-900|ai-900|dp-900|cka|ccna|aws solutions architect|aws cloud practitioner)\b/i.test(k)) {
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
 * Detect section label for each line and count occurrences per section + line number.
 */
function locateKeywordMentions(resumeText, forms) {
  const lines = resumeText.split(/\r?\n/);
  let currentSection = 'Header / Top';
  const sectionCounts = new Map();
  let totalCount = 0;

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    if (trimmed.length <= 45) {
      if (/^(?:summary|professional\s+summary|career\s+objective|objective|about\s+me)\b/i.test(trimmed)) currentSection = 'Summary';
      else if (/^(?:technical\s+skills|skills|core\s+competencies|tech\s+stack|technologies)\b/i.test(trimmed)) currentSection = 'Technical Skills';
      else if (/^(?:work\s+experience|experience|professional\s+experience|internships?|employment)\b/i.test(trimmed)) currentSection = 'Experience';
      else if (/^(?:projects|key\s+projects|academic\s+projects|personal\s+projects)\b/i.test(trimmed)) currentSection = 'Projects';
      else if (/^(?:education|academic\s+background|qualifications)\b/i.test(trimmed)) currentSection = 'Education';
      else if (/^(?:certifications?|courses?|licenses?)\b/i.test(trimmed)) currentSection = 'Certifications';
    }

    const lowerLine = trimmed
      .toLowerCase()
      .replace(/https?:\/\/\S+|(?:github\.com|linkedin\.com)\/\S+/g, ' ');
    const sortedForms = Array.from(new Set(forms))
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(f => escapeRegExp(f).replace(/\s+/g, '\\s+'));
    let lineHits = 0;
    if (sortedForms.length > 0) {
      const combinedRe = new RegExp(`(?:^|[^a-z0-9])(${sortedForms.join('|')})(?=$|[^a-z0-9])`, 'gi');
      while (combinedRe.exec(lowerLine) !== null) {
        lineHits++;
        if (lineHits > 50) break;
      }
    }
    if (lineHits > 0) {
      totalCount += lineHits;
      if (!sectionCounts.has(currentSection)) {
        sectionCounts.set(currentSection, { count: 0, lines: [] });
      }
      const entry = sectionCounts.get(currentSection);
      entry.count += lineHits;
      entry.lines.push(idx + 1);
    }
  });

  const whereList = Array.from(sectionCounts.entries()).map(([sec, info]) => {
    const uniqueLines = Array.from(new Set(info.lines)).slice(0, 5);
    const lineLabel = uniqueLines.length === 1 ? `line ${uniqueLines[0]}` : `lines ${uniqueLines.join(', ')}`;
    return `${sec} (${lineLabel}: ${info.count}×)`;
  });

  return {
    totalCount,
    whereSummary: whereList.join('; ')
  };
}

function buildCoreRoleTermSet(targetRole, jdText, formToGroup) {
  const coreTerms = new Set();
  const roleHint = targetRole && targetRole !== 'auto'
    ? targetRole
    : (jdText.split(/\r?\n/).slice(0, 3).join(' '));
  const profile = roleHint ? findMatchingRoleProfile(roleHint) : null;

  const seed = [...(profile?.skills || [])];
  const rLower = (roleHint || '').toLowerCase();
  if (/\b(?:ai|ml|machine learning|artificial intelligence|data scientist)\b/i.test(rLower)) {
    seed.push('ai', 'artificial intelligence', 'ml', 'machine learning', 'dl', 'deep learning', 'nlp', 'llm', 'python');
  }
  if (/\b(?:seo|digital marketing)\b/i.test(rLower)) {
    seed.push('seo', 'search engine optimization', 'sem', 'google analytics');
  }

  seed.forEach(s => {
    const eq = getAllEquivalentForms(s, formToGroup);
    coreTerms.add(eq.canonicalKey);
    eq.forms.forEach(f => coreTerms.add(f));
  });

  return { coreTerms, roleTitle: profile?.title || (targetRole && targetRole !== 'auto' ? targetRole : 'target role') };
}

/**
 * Detect unnatural keyword stuffing or verbatim JD pasting inside resume text,
 * using higher thresholds for core terms of the selected role and reporting exact counts & sections.
 */
export function checkNaturalKeywordUsage(resumeText, jdKeywords, formToGroup, targetRole = 'auto', jdText = '') {
  const warnings = [];
  const totalWords = resumeText.split(/\s+/).filter(Boolean).length;
  const { coreTerms, roleTitle } = buildCoreRoleTermSet(targetRole, jdText, formToGroup);

  for (const item of jdKeywords) {
    const rawPrimary = item.rawTerms[0];
    const grp = formToGroup.get(rawPrimary.toLowerCase().trim());
    const directForms = Array.from(new Set([
      ...item.rawTerms,
      ...(grp ? grp.forms : [])
    ]));
    const isCoreRoleTerm = coreTerms.has(item.canonicalKey) || directForms.some(f => coreTerms.has(f));
    const countThreshold = isCoreRoleTerm ? 10 : 6;
    const densityThreshold = isCoreRoleTerm ? 0.08 : 0.065;
    const densityMinCount = isCoreRoleTerm ? 8 : 5;

    const { totalCount, whereSummary } = locateKeywordMentions(resumeText, directForms);
    const densityExceeded = totalWords >= 40 && totalCount >= densityMinCount && (totalCount / totalWords) >= densityThreshold;

    if (totalCount >= countThreshold || densityExceeded) {
      warnings.push({
        title: `Unnatural repetition of "${item.keyword}" (${totalCount} times)`,
        detail: `Appears ${totalCount} times (${isCoreRoleTerm ? `core term for ${roleTitle}; warning threshold: ${countThreshold}+` : `warning threshold: ${countThreshold}+`}). Where to check: ${whereSummary}. Keep core mentions focused in Technical Skills and distinct project outcomes.`
      });
    }
  }

  // Check dense comma-separated keyword walls with minimal bullet context
  const lines = resumeText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const commaDenseLineIdx = [];
  let sectionName = 'Body';
  lines.forEach((line, idx) => {
    if (/^(?:technical\s+skills|skills)\b/i.test(line)) sectionName = 'Skills';
    if ((line.match(/,/g) || []).length >= 16) commaDenseLineIdx.push(`${sectionName} (line ${idx + 1})`);
  });
  const bulletLines = lines.filter(line => /^[•\-*▪●]/.test(line) || /\b(?:built|developed|implemented|created|designed|led|optimized|deployed|improved)\b/i.test(line));
  if (commaDenseLineIdx.length > 0 && bulletLines.length < 3) {
    warnings.push({
      title: 'Long comma-separated skill list without project context',
      detail: `Check ${commaDenseLineIdx.join(', ')}. Packing many terms into a single list with fewer than 3 action bullets looks unnatural—back key tools inside project or internship outcomes.`
    });
  }

  return warnings;
}

/**
 * Compute verdict label strictly from must-have coverage first, then preferred coverage.
 * Never warns about missing must-haves when all must-haves are matched.
 */
export function computeMatchLabel(counts, matchScore = 0) {
  const mustTotal = counts?.must_have?.total || 0;
  const mustMatched = counts?.must_have?.matched || 0;
  const prefTotal = counts?.preferred?.total || 0;
  const prefMatched = counts?.preferred?.matched || 0;

  const mustRatio = mustTotal > 0 ? mustMatched / mustTotal : 1;
  const prefRatio = prefTotal > 0 ? prefMatched / prefTotal : 1;

  if (mustMatched === mustTotal) {
    if (prefMatched === prefTotal) {
      return {
        text: matchScore === 100
          ? 'Strong Match — All Detected Keywords Covered'
          : 'Strong on Must-Haves & Preferred Skills',
        toneClass: 'verdict-good'
      };
    }
    if (prefRatio >= 0.5) {
      return {
        text: 'Strong on must-haves, add preferred skills if you have them',
        toneClass: 'verdict-good'
      };
    }
    return {
      text: 'All must-haves matched — add genuine preferred skills to strengthen fit',
      toneClass: 'verdict-mid'
    };
  }

  if (mustRatio >= 0.6) {
    return {
      text: prefRatio >= 0.6
        ? 'Good Coverage — Review Missing Must-Haves'
        : 'Partial Match — Review Missing Must-Haves & Preferred Skills',
      toneClass: 'verdict-mid'
    };
  }

  return {
    text: 'Low Alignment — Review Missing Must-Haves',
    toneClass: 'verdict-low'
  };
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
  const verdict = computeMatchLabel(counts, matchScore);
  const isIndicative = jdKeywords.length < 8;
  const unnaturalWarnings = checkNaturalKeywordUsage(cleanResume, jdKeywords, formToGroup, targetRole, cleanJd);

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
    verdict,
    isIndicative,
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
    const indicativeBannerEl = document.getElementById('matcherIndicativeBanner');
    const indicativePillEl = document.getElementById('matcherIndicativePill');
    const scoreNumEl = document.getElementById('matcherScoreNum');
    const scoreVerdictEl = document.getElementById('matcherScoreVerdict');
    const scoreSummaryEl = document.getElementById('matcherScoreSummary');
    const ringFillEl = document.getElementById('matcherRingFill');
    const tierStatsEl = document.getElementById('matcherTierStats');
    const stuffingBoxEl = document.getElementById('matcherStuffingBox');
    const matchedListEl = document.getElementById('matcherMatchedList');
    const missingListEl = document.getElementById('matcherMissingList');

    if (indicativeBannerEl) {
      if (res.isIndicative) {
        indicativeBannerEl.textContent = `Only ${res.jdKeywordCount} keywords were found in this job description. Paste the full job description for a more reliable score.`;
        indicativeBannerEl.classList.remove('hidden');
      } else {
        indicativeBannerEl.classList.add('hidden');
        indicativeBannerEl.textContent = '';
      }
    }
    if (indicativePillEl) {
      indicativePillEl.classList.toggle('hidden', !res.isIndicative);
    }

    if (scoreNumEl) scoreNumEl.textContent = String(res.matchScore);
    if (ringFillEl) {
      const circumference = 314;
      const offset = circumference - (res.matchScore / 100) * circumference;
      ringFillEl.style.strokeDashoffset = String(offset);
      const tone = res.verdict?.toneClass || '';
      ringFillEl.style.stroke = tone === 'verdict-good' ? '#10b981' : tone === 'verdict-mid' ? '#0284c7' : '#ef4444';
    }

    if (scoreVerdictEl) {
      const verdict = res.verdict || computeMatchLabel(res.counts, res.matchScore);
      scoreVerdictEl.textContent = verdict.text;
      scoreVerdictEl.className = `verdict-pill ${verdict.toneClass}`;
    }

    if (scoreSummaryEl) {
      scoreSummaryEl.textContent = `${res.isIndicative ? 'Indicative result: checked' : 'Checked'} ${res.jdKeywordCount} weighted keywords and phrases from the Job Description across your ${res.resumeWordCount}-word resume. Acronyms and full forms are matched equally.`;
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
