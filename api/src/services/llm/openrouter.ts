import OpenAI from 'openai';
import { env } from '../../lib/config';

/**
 * Extract a JSON object from an LLM response that may contain preamble text.
 * Handles cases like:
 *  - "{\n{"questions": [...]}"  (double opening brace)
 *  - ".{"questions": [...]}"    (leading punctuation)
 *  - "5 questions.\n\n{"questions": [...]}" (leading prose)
 */
function extractJSON(text: string): any {
  // First, try direct parse
  try {
    return JSON.parse(text);
  } catch {
    // continue to extraction
  }

  // Find the first '{' or '[' and try to parse from there
  const firstBrace = text.indexOf('{');
  const firstBracket = text.indexOf('[');
  
  const starts: number[] = [];
  if (firstBrace !== -1) starts.push(firstBrace);
  if (firstBracket !== -1) starts.push(firstBracket);
  
  if (starts.length === 0) {
    throw new Error('No JSON found in response');
  }

  // Try from each potential start position
  for (const start of starts.sort((a, b) => a - b)) {
    const substr = text.substring(start);
    try {
      return JSON.parse(substr);
    } catch {
      // If there's a double brace like "{\n{", skip the first one
      if (substr.startsWith('{')) {
        const nextBrace = substr.indexOf('{', 1);
        if (nextBrace !== -1) {
          try {
            return JSON.parse(substr.substring(nextBrace));
          } catch {
            // continue
          }
        }
      }
    }
  }

  // Last resort: extract with regex
  const match = text.match(/\{[\s\S]*"questions"\s*:\s*\[[\s\S]*\]\s*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch {
      // fall through
    }
  }

  throw new Error('Could not extract valid JSON from response');
}

let client: OpenAI;

function getClient() {
  if (!client) {
    if (!env.OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY is not set");
    }
    client = new OpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: env.OPENROUTER_API_KEY,
      defaultHeaders: {
        "HTTP-Referer": "https://infex.ai", // Replace with actual site
        "X-Title": "Infex Ingestion",
      },
    });
  }
  return client;
}

export interface QuestionGenerationContext {
  documentName: string;
  chunkIndex: number;
  totalChunks: number;
  chunkContent: string;
}

/**
 * Extract identifying information from filename (year, version, type, etc.)
 * Examples:
 * - "doc_policy_2023.txt" -> "2023 policy"
 * - "product_spec_v2.pdf" -> "product spec v2"
 * - "employee_handbook_2024_q1.docx" -> "2024 Q1 employee handbook"
 */
function extractDocumentIdentifier(filename: string): string {
  // Remove extension
  const nameWithoutExt = filename.replace(/\.[^.]+$/, '');
  
  // Extract year (4 digits)
  const yearMatch = nameWithoutExt.match(/\b(19|20)\d{2}\b/);
  const year = yearMatch ? yearMatch[0] : null;
  
  // Extract version (v1, v2, version 1, etc.)
  const versionMatch = nameWithoutExt.match(/\b(v\d+|version\s*\d+)\b/i);
  const version = versionMatch ? versionMatch[0] : null;
  
  // Extract quarter (Q1, Q2, etc.)
  const quarterMatch = nameWithoutExt.match(/\b(Q[1-4])\b/i);
  const quarter = quarterMatch ? quarterMatch[0].toUpperCase() : null;
  
  // Extract document type keywords
  const typeKeywords = ['policy', 'handbook', 'guide', 'manual', 'spec', 'report', 'contract', 'agreement'];
  const foundTypes = typeKeywords.filter(t => nameWithoutExt.toLowerCase().includes(t));
  const docType = foundTypes.length > 0 ? foundTypes[0] : null;
  
  // Build identifier string
  const parts: string[] = [];
  if (year) parts.push(year);
  if (quarter) parts.push(quarter);
  if (docType) parts.push(docType);
  if (version) parts.push(version);
  
  // If we found something meaningful, return it
  if (parts.length > 0) {
    return parts.join(' ');
  }
  
  // Fallback: clean up the filename
  return nameWithoutExt
    .replace(/[_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sanitize a candidate question string so it contains only a single question.
 * - trims whitespace
 * - removes leading list markers ("1.", "-", bullets)
 * - strips surrounding quotes
 * - if multiple sentences/questions are present, returns only the first question (up to first '?')
 * - ensures the returned string ends with a '?'
 */
function sanitizeQuestionText(text: string): string {
  if (!text) return text;
  let s = text.trim();

  // Remove common leading markers: bullets, numbering, lettered lists
  s = s.replace(/^([\-\*\u2022]|\d+\.|[a-zA-Z]\))\s+/, '');

  // Remove surrounding quotes or typographic quotes
  s = s.replace(/^['"“”‘’]+/, '').replace(/['"“”‘’]+$/, '').trim();

  // If there is a question mark, keep only up to the first question mark
  const qIdx = s.indexOf('?');
  if (qIdx !== -1) {
    s = s.substring(0, qIdx + 1).trim();
    return s;
  }

  // No question mark found: if multiple sentences, take the first sentence
  const dotIdx = s.indexOf('.');
  if (dotIdx !== -1 && dotIdx < 200) {
    s = s.substring(0, dotIdx).trim();
  }

  // Ensure it ends with a question mark
  if (!s.endsWith('?')) s = s.replace(/[\.\!\,;:]+$/g, '').trim() + '?';
  return s;
}

/**
 * Given either a parsed object or raw string content, collect probable question strings.
 * Prefers explicit schema fields (question, question1..3, questions array). Returns
 * sanitized, unique questions (strings that end with '?').
 */
function collectQuestionsFromParsed(parsed: any, rawText?: string): string[] {
  const found: string[] = [];

  if (parsed && typeof parsed === 'object') {
    // Common schema shapes
    if (typeof parsed.question === 'string') found.push(parsed.question);
    if (typeof parsed.question1 === 'string') found.push(parsed.question1);
    if (typeof parsed.question2 === 'string') found.push(parsed.question2);
    if (typeof parsed.question3 === 'string') found.push(parsed.question3);
    if (Array.isArray(parsed.questions)) {
      for (const q of parsed.questions) if (typeof q === 'string') found.push(q);
    }

    // If the object itself is a flat map of strings, collect those values as last resort
    if (found.length === 0) {
      for (const key of Object.keys(parsed)) {
        const v = parsed[key];
        if (typeof v === 'string' && v.length > 5) found.push(v);
      }
    }
  }

  // If nothing found from parsed object, try to extract question-like lines from raw text
  if (found.length === 0 && rawText) {
    const lines = rawText.split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);
    for (const line of lines) {
      // lines that end with ? are good candidates
      if (line.endsWith('?')) found.push(line);
      // Or lines that start with common question words
      else if (/^(who|what|when|where|why|how|which|does|is|are|can)\b/i.test(line)) found.push(line);
    }
  }

  // Sanitize, dedupe and ensure questions end with '?'
  const sanitized = Array.from(new Set(found.map(sanitizeQuestionText)))
    .filter(q => typeof q === 'string' && q.length > 3 && q.includes('?'));

  return sanitized;
}

export async function generateHypotheticalQuestions(
  chunkContent: string,
  context?: QuestionGenerationContext
): Promise<string[]> {
  try {
    const openai = getClient();

    // Extract document identifier from filename (year, version, type)
    const docName = context?.documentName || 'unknown';
    const docIdentifier = extractDocumentIdentifier(docName);

    const prompt = `You are generating search queries for a semantic document retrieval system.

TASK: Generate 3 diverse, natural-language questions that someone would realistically search for when looking for the information in this text chunk.

DOCUMENT CONTEXT:
- Filename: ${docName}
- Document identifier: ${docIdentifier}

TEXT CHUNK:
${chunkContent.substring(0, 2000)}

REQUIREMENTS:
1. Questions MUST be answerable using ONLY the information in the text chunk above
2. Use natural, conversational language (how people actually search)
3. Include specific details: names, numbers, dates, measurements, versions
4. Vary question types: what, how, when, where, why, how much/many
5. Each question should target a different key fact from the text
6. NEVER reference: chunk numbers, section headers, page numbers, or document structure
7. If the chunk contains no meaningful information, return empty questions

GOOD EXAMPLES:
"What is the maximum daily dosage of Drug A for adult patients?"
"How many remote work days are allowed per week in the 2023 policy?"
"What is the wireless range of Model X in meters?"

BAD EXAMPLES (don't do these):
"What information is in chunk 3?" (references chunk number)
"How many mg (400) does the drug have?" (unnatural, includes answer)
"What is this text about?" (too vague, no specific details)
`;

    const completion = await openai.chat.completions.create({
      model: env.OPENROUTER_MODEL,
      messages: [
        { role: "user", content: prompt }
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "questions",
          strict: true,
          schema: {
            type: "object",
            properties: {
              question1: {
                type: "string",
                description: "First question",
              },
              question2: {
                type: "string",
                description: "Second question",
              },
              question3: {
                type: "string",
                description: "Third question",
              },
            },
            required: ["question1", "question2", "question3"],
            additionalProperties: false,
          },
        },
      } as any, // OpenAI SDK types don't include json_schema yet
      max_tokens: 800,
    });
    const raw = completion.choices?.[0]?.message?.content;
    if (!raw) return [];

    // Try to parse JSON if raw is a string, otherwise treat as object
    let parsed: any = null;
    if (typeof raw === 'string') {
      try {
        parsed = extractJSON(raw);
      } catch {
        parsed = null;
      }
    } else if (typeof raw === 'object') {
      parsed = raw;
    }

    // Collect questions using helper; prefer schema fields, otherwise fall back to raw string extraction
    const questions = collectQuestionsFromParsed(parsed, typeof raw === 'string' ? raw : undefined);

    // If nothing found, return a safe fallback question
    if (questions.length === 0) return [`What information does this text contain?`];

    return questions;
  } catch (error) {
    console.error("Error generating questions:", error);
    return []; // Fail gracefully, maybe we just index the chunk itself?
  }
}

export async function generateText(prompt: string, options?: { maxTokens?: number }): Promise<string> {
  const openai = getClient();

  const completion = await openai.chat.completions.create({
    model: env.OPENROUTER_MODEL,
    messages: [{ role: "user", content: prompt }],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "question",
        strict: true,
        schema: {
          type: "object",
          properties: {
            question: {
              type: "string",
              description: "A specific search question based on the text",
            },
          },
          required: ["question"],
          additionalProperties: false,
        },
      },
    } as any,
    max_tokens: options?.maxTokens || 200,
    temperature: 0.3,
  });

  const raw = completion.choices?.[0]?.message?.content;
  if (!raw) return "";

  // If provider already returned an object, use it; otherwise try to parse JSON from string
  let parsed: any = null;
  if (typeof raw === 'object') parsed = raw;
  else if (typeof raw === 'string') {
    try { parsed = extractJSON(raw); } catch { parsed = null; }
  }

  // Prefer explicit 'question' field
  if (parsed && typeof parsed.question === 'string') {
    return sanitizeQuestionText(parsed.question);
  }

  // If parsed object didn't have the field, but has other string values, pick the first
  if (parsed && typeof parsed === 'object') {
    for (const k of Object.keys(parsed)) {
      const v = parsed[k];
      if (typeof v === 'string' && v.length > 3) return sanitizeQuestionText(v);
    }
  }

  // Last resort: use raw string and extract first question-like sentence
  const rawStr = typeof raw === 'string' ? raw : JSON.stringify(raw);
  const candidates = collectQuestionsFromParsed(null, rawStr);
  if (candidates.length > 0) return candidates[0];

  return "";
}
