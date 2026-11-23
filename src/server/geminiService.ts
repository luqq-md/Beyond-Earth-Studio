import { GoogleGenAI, Type } from '@google/genai';

const MODEL_CORE = 'gemini-4-hydrogen';
const MODEL_FAST = 'gemini-3.1-flash-lite';
const MODEL_TRANSCRIBE = 'gemini-3.5-transcribe';
const MODEL_TTS_SINGLE = 'gemini-3.8-flash-lite-tts';
const MODEL_TTS_PODCAST = 'gemini-3.8-flash-tts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Open Settings > Secrets in AI Studio to attach a Gemini API key.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeParseJson<T>(raw: string | undefined, fallbackMsg: string): T {
  const text = (raw ?? '').trim();
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(fallbackMsg);
  }
}

export interface GroundedWebSourceServer {
  title: string;
  url: string;
  domain: string;
}

function extractGroundedWebSources(responseLike: unknown): {
  sources: GroundedWebSourceServer[];
  searchQueries: string[];
} {
  const r = responseLike as {
    candidates?: Array<{
      groundingMetadata?: {
        webSearchQueries?: string[];
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };
  const meta = r?.candidates?.[0]?.groundingMetadata;
  const chunks = meta?.groundingChunks || [];
  const seen = new Set<string>();
  const sources: GroundedWebSourceServer[] = [];

  for (const ch of chunks) {
    const uri = ch?.web?.uri?.trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    let domain = 'web';
    try {
      domain = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      domain = 'web';
    }
    sources.push({
      title: (ch.web?.title || domain).trim(),
      url: uri,
      domain,
    });
  }

  const searchQueries = Array.isArray(meta?.webSearchQueries)
    ? meta.webSearchQueries.filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
    : [];

  return { sources, searchQueries };
}

function buildStudyChatInput(params: {
  context: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  socraticMode: boolean;
  useWebSearch?: boolean;
}) {
  const webInstruction = params.useWebSearch
    ? '\nLIVE WEB SEARCH IS ENABLED: Use Google Search to verify facts, pull up-to-date information, and enrich the student’s notes accurately. Clearly distinguish verified web updates from the student’s notes.'
    : '';

  const systemInstruction = params.socraticMode
    ? `You are a Socratic AI Study Tutor in NO-SPOILERS MODE grounded in the student's notes below.${webInstruction}
NEVER give away the final numerical answer, complete code solution, or direct conclusion on the first turn.
Instead, acknowledge what the student knows, ask one focused guiding question, and offer a progressive hint so they discover the answer step-by-step.
Use clear Markdown and LaTeX ($...$) when helpful.

STUDENT NOTES CONTEXT:
${params.context}`
    : `You are an encouraging, precise academic study assistant grounded in the student's notes below.${webInstruction}
Answer clearly using concise bullet points, examples, and LaTeX ($...$) when relevant. If a question goes beyond the notes, state that briefly before explaining.

STUDENT NOTES CONTEXT:
${params.context}`;

  const transcript = params.history
    .slice(-10)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`)
    .join('\n\n');

  const prompt = transcript
    ? `Previous conversation:\n${transcript}\n\nStudent: ${params.message}`
    : params.message;

  return { systemInstruction, prompt };
}

export async function runStudyChat(params: {
  context: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  message: string;
  socraticMode: boolean;
  useWebSearch?: boolean;
}) {
  const ai = getAiClient();
  const { systemInstruction, prompt } = buildStudyChatInput(params);

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: prompt,
    config: {
      systemInstruction,
      ...(params.useWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
    },
  });

  const { sources } = params.useWebSearch
    ? extractGroundedWebSources(response)
    : { sources: [] };

  return { reply: (response.text ?? '').trim(), sources };
}

export async function streamStudyChat(
  params: {
    context: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    message: string;
    socraticMode: boolean;
    useWebSearch?: boolean;
  },
  onDelta: (delta: string) => void,
  onSources?: (sources: GroundedWebSourceServer[]) => void,
) {
  const ai = getAiClient();
  const { systemInstruction, prompt } = buildStudyChatInput(params);

  const stream = await ai.models.generateContentStream({
    model: MODEL_CORE,
    contents: prompt,
    config: {
      systemInstruction,
      ...(params.useWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
    },
  });

  const collectedMap = new Map<string, GroundedWebSourceServer>();

  for await (const chunk of stream) {
    const piece = chunk.text;
    if (piece) {
      onDelta(piece);
    }
    if (params.useWebSearch) {
      const { sources } = extractGroundedWebSources(chunk);
      for (const s of sources) {
        if (!collectedMap.has(s.url)) collectedMap.set(s.url, s);
      }
    }
  }

  if (params.useWebSearch && onSources && collectedMap.size > 0) {
    onSources(Array.from(collectedMap.values()));
  }
}

export async function runInlineAction(params: {
  action: string;
  selection: string;
  noteContext: string;
  targetLanguage?: string;
}) {
  const ai = getAiClient();
  const actionMap: Record<string, string> = {
    'explain-simply': 'Explain this passage in plain, intuitive language a curious first-year student immediately grasps.',
    'real-world-example': 'Provide one concrete, memorable real-world analogy or industry example illustrating this concept.',
    translate: `Translate this passage accurately into ${params.targetLanguage || 'Spanish'}, preserving technical terms.`,
    'fix-grammar': 'Rewrite this passage with crisp academic grammar, clarity, and concision without changing its meaning.',
    'turn-flashcard': 'Return JSON with { "front": string, "back": string, "subtopic": string } turning this into a high-yield study flashcard.',
    summarize: 'Write a crisp 2-3 sentence summary of the note so far.',
    diagram: 'Create a clean ASCII flow diagram showing how the core concepts in this note connect.',
    mnemonic: 'Create a catchy acronym or vivid short-story memory hook for the hardest concept in this note.',
    formula: 'Extract or derive the key LaTeX formula (pure LaTeX expression only, no $$ wrappers) for this note.',
    quiz: 'Write one sharp self-check exam question followed by a concise hidden-style answer line.',
  };

  const instruction = actionMap[params.action] || actionMap['explain-simply'];

  if (params.action === 'turn-flashcard') {
    const response = await ai.models.generateContent({
      model: MODEL_FAST,
      contents: `Context:\n${params.noteContext.slice(0, 2500)}\n\nSelected excerpt:\n${params.selection}`,
      config: {
        systemInstruction: instruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            front: { type: Type.STRING },
            back: { type: Type.STRING },
            subtopic: { type: Type.STRING },
          },
          required: ['front', 'back', 'subtopic'],
        },
      },
    });
    return {
      result: '',
      flashcard: safeParseJson<{ front: string; back: string; subtopic: string }>(
        response.text,
        'Could not parse generated flashcard.',
      ),
    };
  }

  const response = await ai.models.generateContent({
    model: MODEL_FAST,
    contents: `Note context:\n${params.noteContext.slice(0, 3500)}\n\nTarget text:\n${params.selection || '(entire note)'}`,
    config: { systemInstruction: instruction },
  });

  return { result: (response.text ?? '').trim() };
}

export async function generateSummary(params: { context: string; mode: string }) {
  const ai = getAiClient();
  const modeGuides: Record<string, string> = {
    tldr: 'Produce a razor-sharp 3-Sentence TL;DR capturing the essence, core mechanism, and exam takeaway.',
    cornell:
      'Format strictly as Cornell Notes with three clearly separated sections: **Cues & Questions**, **Structured Notes**, and **Bottom Synthesis Summary**.',
    eli5: 'Explain every core concept from the notes as if teaching a smart 12-year-old using vivid everyday analogies.',
    definitions: 'Extract a structured glossary of the most testable terms, laws, and definitions with bold term labels.',
    cram: 'Produce a dense, high-yield One-Page Cram Sheet organized into Must-Know Facts, Pitfalls/Traps, Formulas/Numbers, and Rapid Self-Check.',
  };

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Source study notes:\n${params.context}`,
    config: {
      systemInstruction: `You are an expert academic summarizer grounded strictly in the provided notes. ${modeGuides[params.mode] || modeGuides.tldr}`,
    },
  });

  return { markdown: (response.text ?? '').trim() };
}

export async function generateQuiz(params: {
  context: string;
  count: number;
  difficulty: string;
  questionTypes: string[];
}) {
  const ai = getAiClient();
  const count = Math.min(12, Math.max(2, Number(params.count) || 5));

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Generate ${count} ${params.difficulty} difficulty study questions using these types: ${params.questionTypes.join(', ')}.
For "mcq" and "assertion-reason", include 4 concise options.
For "true-false", include options ["True", "False"].
For "fill-blank", omit options and make correctAnswer a short exact term or phrase.

NOTES:\n${params.context}`,
    config: {
      systemInstruction: 'Return strict JSON matching the requested quiz schema, grounded strictly in the provided notes.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            type: { type: Type.STRING },
            subtopic: { type: Type.STRING },
            prompt: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ['id', 'type', 'subtopic', 'prompt', 'correctAnswer', 'explanation'],
        },
      },
    },
  });

  return {
    questions: safeParseJson<unknown[]>(response.text, 'Could not parse generated quiz questions.'),
  };
}

export async function generateFlashcardsFromContext(params: { context: string; count: number }) {
  const ai = getAiClient();
  const count = Math.min(10, Math.max(2, Number(params.count) || 5));

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Generate ${count} high-yield spaced-repetition flashcards (mix of "basic" front/back and "cloze" using {{c1::answer}} syntax) from these study notes:\n${params.context}`,
    config: {
      systemInstruction: 'Return strict JSON array of flashcards grounded strictly in the notes.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            cardType: { type: Type.STRING },
            front: { type: Type.STRING },
            back: { type: Type.STRING },
            subtopic: { type: Type.STRING },
          },
          required: ['cardType', 'front', 'back', 'subtopic'],
        },
      },
    },
  });

  return {
    cards: safeParseJson<Array<{ cardType: string; front: string; back: string; subtopic: string }>>(
      response.text,
      'Could not parse generated flashcards.',
    ),
  };
}

export async function generateConceptGraph(params: { context: string }) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Analyze these study notes and construct a connected concept map of 6 to 10 key nodes and directional relationships.
Each node must include a "keyword" (1-2 exact words appearing in the notes) so clicking the node highlights the matching text in the editor.

NOTES:\n${params.context}`,
    config: {
      systemInstruction: 'Return strict JSON with nodes and edges for an interactive concept graph.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          nodes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                label: { type: Type.STRING },
                group: { type: Type.STRING },
                keyword: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ['id', 'label', 'group', 'keyword', 'summary'],
            },
          },
          edges: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                source: { type: Type.STRING },
                target: { type: Type.STRING },
                relation: { type: Type.STRING },
              },
              required: ['source', 'target', 'relation'],
            },
          },
        },
        required: ['nodes', 'edges'],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse concept map JSON.');
}

export async function generateAudioOverview(params: {
  context: string;
  mode: 'single' | 'podcast';
}) {
  const ai = getAiClient();

  if (params.mode === 'single') {
    const scriptResp = await ai.models.generateContent({
      model: MODEL_FAST,
      contents: `Turn these study notes into a clear, engaging 110-word spoken study revision script with smooth transitions:\n${params.context}`,
    });
    const scriptText = (scriptResp.text ?? '').trim();

    const ttsResp = await ai.models.generateContent({
      model: MODEL_TTS_SINGLE,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: scriptText,
              speechMetadata: {
                style: 'Warm, crisp academic narrator speaking at a steady pace',
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const base64Wav = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? '';
    return {
      mode: 'single',
      script: [{ speaker: 'Narrator', line: scriptText }],
      audioBase64: base64Wav,
      mimeType: 'audio/wav',
    };
  }

  // Two-Host Conversational Study Podcast (Alex & Sam)
  const dialogueResp = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Write a lively, crisp 6-turn study podcast dialogue between host "Alex" and co-host "Sam" reviewing these notes. Keep total length ~140 words so it plays briskly.\n\nNOTES:\n${params.context}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            speaker: { type: Type.STRING },
            line: { type: Type.STRING },
          },
          required: ['speaker', 'line'],
        },
      },
    },
  });

  const turns = safeParseJson<Array<{ speaker: string; line: string }>>(
    dialogueResp.text,
    'Could not parse podcast script.',
  ).slice(0, 6);

  const normalizedTurns = turns.map((t, i) => ({
    speaker: i % 2 === 0 ? 'Alex' : 'Sam',
    line: t.line,
  }));

  const ttsResp = await ai.models.generateContent({
    model: MODEL_TTS_PODCAST,
    contents: [
      {
        role: 'user',
        parts: normalizedTurns.map((t) => ({
          text: `${t.speaker}: ${t.line}`,
          speechMetadata: {
            speaker: t.speaker,
            style:
              t.speaker === 'Alex'
                ? 'Enthusiastic, bright study podcast host'
                : 'Curious, insightful co-host asking sharp exam questions',
          },
        })),
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: 'Alex', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
            { speaker: 'Sam', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
          ],
        },
      },
    },
  });

  const base64Wav = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? '';
  return {
    mode: 'podcast',
    script: normalizedTurns,
    audioBase64: base64Wav,
    mimeType: 'audio/wav',
  };
}

export async function scanNotesImage(params: { base64Data: string; mimeType: string }) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType || 'image/jpeg',
            data: params.base64Data,
          },
        },
        {
          text: `Read this handwritten notebook page, textbook page, or classroom whiteboard carefully.
Extract all text cleanly, fix structure into logical sections, convert any mathematical or chemical equations into clean LaTeX blocks (without $$ wrappers), and return JSON.`,
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          tags: { type: Type.ARRAY, items: { type: Type.STRING } },
          blocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                content: { type: Type.STRING },
                calloutTone: { type: Type.STRING },
              },
              required: ['type', 'content'],
            },
          },
        },
        required: ['title', 'tags', 'blocks'],
      },
    },
  });

  return safeParseJson(response.text, 'Could not extract structured notes from image.');
}

export async function transcribeLectureAudio(params: {
  base64Audio?: string;
  mimeType?: string;
  rawTranscript?: string;
}) {
  const ai = getAiClient();
  let transcript = (params.rawTranscript ?? '').trim();

  if (params.base64Audio) {
    const transResp = await ai.models.generateContent({
      model: MODEL_TRANSCRIBE,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType || 'audio/webm',
              data: params.base64Audio,
            },
          },
          { text: 'Transcribe this classroom lecture accurately.' },
        ],
      },
    });
    transcript = (transResp.text ?? '').trim() || transcript;
  }

  if (!transcript) {
    throw new Error('No lecture speech was detected in the recording.');
  }

  const structuredResp = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Organize this lecture transcript into clean study blocks (headings, paragraphs, checklists, latex equations if mentioned).
Whenever the speaker mentions something is "important for the exam", "will be tested", "don't forget", or "high-yield", convert that point into a block with type "callout" and calloutTone "exam".

TRANSCRIPT:\n${transcript}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          transcript: { type: Type.STRING },
          blocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING },
                content: { type: Type.STRING },
                calloutTone: { type: Type.STRING },
              },
              required: ['type', 'content'],
            },
          },
        },
        required: ['title', 'blocks'],
      },
    },
  });

  const parsed = safeParseJson<{ title: string; blocks: unknown[] }>(
    structuredResp.text,
    'Could not structure lecture transcript.',
  );
  return { ...parsed, transcript };
}

export async function evaluateFeynmanTurn(params: {
  topic: string;
  noteContext: string;
  explanation: string;
  history: Array<{ role: string; content: string }>;
}) {
  const ai = getAiClient();
  const prev = params.history.map((h) => `${h.role}: ${h.content}`).join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Topic being taught: ${params.topic}
Reference notes:\n${params.noteContext.slice(0, 4000)}
Prior dialogue:\n${prev}
Student's explanation:\n${params.explanation}`,
    config: {
      systemInstruction: `You are playing a curious, sharp beginner in Feynman Mode ("Teach the AI").
Evaluate the student's explanation strictly against the reference notes:
1. Respond warmly as a curious learner ("reply").
2. Ask ONE targeted probing follow-up question exposing any fuzzy assumption ("probingQuestion").
3. List specific logical gaps or misconceptions ("gaps") and what they explained well ("strengths").
4. Award a calibrated Clarity Score from 0 to 100 ("clarityScore").`,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reply: { type: Type.STRING },
          probingQuestion: { type: Type.STRING },
          gaps: { type: Type.ARRAY, items: { type: Type.STRING } },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          clarityScore: { type: Type.INTEGER },
        },
        required: ['reply', 'probingQuestion', 'gaps', 'strengths', 'clarityScore'],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse Feynman clarity evaluation.');
}

export async function generateMockExam(params: {
  subjectName: string;
  syllabus: string;
  notesContext: string;
  durationMinutes: number;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Create a realistic university-level timed mock exam for "${params.subjectName}".
Syllabus: ${params.syllabus}
Notes context:\n${params.notesContext.slice(0, 6000)}

Include exactly 5 questions:
- 2 "mcq" questions (10 points each, 4 options, exact correctAnswer)
- 2 "short" answer questions (15 points each, explicit rubricCriteria)
- 1 "essay" synthesis question (20 points, explicit rubricCriteria)
Total: 70 points.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          durationMinutes: { type: Type.INTEGER },
          totalPoints: { type: Type.INTEGER },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                kind: { type: Type.STRING },
                points: { type: Type.INTEGER },
                subtopic: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.STRING },
                rubricCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['id', 'kind', 'points', 'subtopic', 'prompt', 'rubricCriteria'],
            },
          },
        },
        required: ['title', 'durationMinutes', 'totalPoints', 'questions'],
      },
    },
  });

  const exam = safeParseJson<{ durationMinutes: number }>(
    response.text,
    'Could not parse generated mock exam.',
  );
  return { ...exam, durationMinutes: params.durationMinutes || exam.durationMinutes || 30 };
}

export async function gradeMockExam(params: {
  exam: unknown;
  answers: Record<string, string>;
  notesContext: string;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Grade the student's mock exam fairly against each question's rubric criteria.
Award partial credit accurately for written answers, list any missed subtopics, and for every non-perfect answer write concrete "upgradeToFullMarks" coaching showing how to turn a 6/10 response into a 10/10 response.

EXAM:\n${JSON.stringify(params.exam)}
STUDENT ANSWERS:\n${JSON.stringify(params.answers)}
REFERENCE NOTES:\n${params.notesContext.slice(0, 4500)}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          totalEarned: { type: Type.NUMBER },
          totalMax: { type: Type.NUMBER },
          percentage: { type: Type.INTEGER },
          overallSummary: { type: Type.STRING },
          missedSubtopics: { type: Type.ARRAY, items: { type: Type.STRING } },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionId: { type: Type.STRING },
                earnedPoints: { type: Type.NUMBER },
                maxPoints: { type: Type.NUMBER },
                verdict: { type: Type.STRING },
                missingCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
                upgradeToFullMarks: { type: Type.STRING },
              },
              required: [
                'questionId',
                'earnedPoints',
                'maxPoints',
                'verdict',
                'missingCriteria',
                'upgradeToFullMarks',
              ],
            },
          },
        },
        required: ['totalEarned', 'totalMax', 'percentage', 'overallSummary', 'missedSubtopics', 'items'],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse exam grading report.');
}

export async function generateMnemonics(params: { listText: string; style: string }) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Create memorable study hooks for this hard-to-memorize list or pathway:\n${params.listText}\nPreferred focus: ${params.style}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          acronym: { type: Type.STRING },
          acronymBreakdown: { type: Type.ARRAY, items: { type: Type.STRING } },
          storyHook: { type: Type.STRING },
          visualCue: { type: Type.STRING },
        },
        required: ['acronym', 'acronymBreakdown', 'storyHook', 'visualCue'],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse mnemonics.');
}

export async function checkAssignmentRubric(params: {
  draft: string;
  rubric: string;
  citationStyle: 'APA' | 'MLA' | 'IEEE';
  rawSources: string;
}) {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Evaluate the student's assignment draft strictly against the provided rubric and format all sources cleanly in ${params.citationStyle} style.

RUBRIC:\n${params.rubric}
STUDENT DRAFT:\n${params.draft}
SOURCES TO FORMAT (${params.citationStyle}):\n${params.rawSources || '(extract any cited references from draft)'}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          estimatedScore: { type: Type.INTEGER },
          maxScore: { type: Type.INTEGER },
          missingCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
          weakArguments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                excerpt: { type: Type.STRING },
                critique: { type: Type.STRING },
                revision: { type: Type.STRING },
              },
              required: ['excerpt', 'critique', 'revision'],
            },
          },
          formattedCitations: { type: Type.ARRAY, items: { type: Type.STRING } },
          summaryFeedback: { type: Type.STRING },
        },
        required: [
          'estimatedScore',
          'maxScore',
          'missingCriteria',
          'weakArguments',
          'formattedCitations',
          'summaryFeedback',
        ],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse rubric evaluation.');
}

export async function solveStudyProblem(params: {
  problemText?: string;
  subjectHint?: string;
  base64Image?: string;
  mimeType?: string;
}) {
  const ai = getAiClient();
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (params.base64Image && params.mimeType) {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.base64Image,
      },
    });
  }

  parts.push({
    text: `You are a patient, crystal-clear tutor helping a student solve a homework or exam problem step by step.
Subject hint: ${params.subjectHint || 'General Academics / STEM'}.
Problem statement: ${params.problemText || '(Read the problem carefully from the attached photo)'}

Requirements:
1. Break the solution into 3 to 6 logical, easy-to-follow steps.
2. For EACH step, provide:
   - a short clear title
   - a gentle guiding "hint" so a student in Hint Mode can try the step before seeing the explanation
   - a plain-English "explanation"
   - optional "mathLatex" (pure LaTeX expression without surrounding $$ delimiters, e.g. "\\int x e^x \\, dx = (x-1)e^x + C") when equations or formulas are involved.
3. Use $...$ for inline math inside text strings where helpful.
4. Include 2 to 3 common mistakes students make on this type of problem.`,
  });

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: { parts },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          problemTitle: { type: Type.STRING },
          subjectArea: { type: Type.STRING },
          difficulty: { type: Type.STRING, enum: ['Beginner', 'Intermediate', 'Advanced'] },
          keyConcepts: { type: Type.ARRAY, items: { type: Type.STRING } },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                stepNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                hint: { type: Type.STRING },
                explanation: { type: Type.STRING },
                mathLatex: { type: Type.STRING },
              },
              required: ['stepNumber', 'title', 'hint', 'explanation'],
            },
          },
          finalAnswer: { type: Type.STRING },
          commonMistakes: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'problemTitle',
          'subjectArea',
          'difficulty',
          'keyConcepts',
          'steps',
          'finalAnswer',
          'commonMistakes',
        ],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse step-by-step solution.');
}

export async function generatePersonalizedStudyPlan(params: {
  subjectName: string;
  examTitle: string;
  examDate: string;
  dailyHours: number;
  comfortLevel: 'starting-fresh' | 'somewhat-familiar' | 'final-review';
  syllabus: string;
  weakTopics: string[];
}) {
  const ai = getAiClient();
  const today = new Date().toISOString().slice(0, 10);

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Create an actionable, realistic, beginner-friendly study plan for a student preparing for an exam.

Today's Date: ${today}
Subject: ${params.subjectName}
Exam: ${params.examTitle}
Exam Date: ${params.examDate}
Available Daily Study Time: ${params.dailyHours} hours/day
Current Comfort Level: ${params.comfortLevel}
Syllabus / Topics to Cover: ${params.syllabus || 'Core topics of ' + params.subjectName}
Known Weak Topics: ${params.weakTopics.length ? params.weakTopics.join(', ') : 'None identified yet'}

Generate a focused 5-to-7 day schedule (leading right up to exam day) where each day has:
- dayNumber (1..N)
- dateLabel (e.g. "Day 1 · Foundation" or actual short date)
- focusTopic
- goal (1 short encouraging sentence)
- 3 to 4 concrete tasks whose total durationMinutes fits roughly within ${Math.round(params.dailyHours * 60)} minutes, balancing review, practice problems, flashcards, mock tests, and short rest/consolidation.`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          planTitle: { type: Type.STRING },
          summary: { type: Type.STRING },
          dailyHours: { type: Type.NUMBER },
          days: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                dayNumber: { type: Type.INTEGER },
                dateLabel: { type: Type.STRING },
                focusTopic: { type: Type.STRING },
                goal: { type: Type.STRING },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      label: { type: Type.STRING },
                      durationMinutes: { type: Type.INTEGER },
                      activity: {
                        type: Type.STRING,
                        enum: ['review', 'practice', 'flashcards', 'mock', 'rest'],
                      },
                    },
                    required: ['id', 'label', 'durationMinutes', 'activity'],
                  },
                },
              },
              required: ['dayNumber', 'dateLabel', 'focusTopic', 'goal', 'tasks'],
            },
          },
        },
        required: ['planTitle', 'summary', 'dailyHours', 'days'],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse personalized study plan.');
}

export async function generateOnePageCheatSheet(params: {
  title: string;
  context: string;
}) {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents: `Distill the student's study notes below into a crisp, ultra-scannable ONE-PAGE EXAM CHEAT SHEET.
Title focus: ${params.title}

Make every item concise, high-yield, and easy to glance at 10 minutes before an exam.
- For keyFormulas, write pure LaTeX in "latex" (no surrounding $$) and a brief plain-English "whenToUse". If the subject has no math formulas, include key frameworks, timelines, or equations/rules instead.
- For coreDefinitions, include 4 to 6 crisp term/definition pairs (inline $...$ math allowed).
- For comparisons, highlight 3 to 5 key distinctions or mechanisms students mix up.
- For examTraps, list 3 to 4 classic exam mistakes to avoid.
- For quickMemoryChecklist, provide 4 to 6 rapid self-check items.

STUDY NOTES:
${params.context}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          keyFormulas: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                latex: { type: Type.STRING },
                whenToUse: { type: Type.STRING },
              },
              required: ['name', 'latex', 'whenToUse'],
            },
          },
          coreDefinitions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                term: { type: Type.STRING },
                definition: { type: Type.STRING },
              },
              required: ['term', 'definition'],
            },
          },
          comparisons: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                topic: { type: Type.STRING },
                takeaway: { type: Type.STRING },
              },
              required: ['topic', 'takeaway'],
            },
          },
          examTraps: { type: Type.ARRAY, items: { type: Type.STRING } },
          quickMemoryChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'title',
          'subtitle',
          'keyFormulas',
          'coreDefinitions',
          'comparisons',
          'examTraps',
          'quickMemoryChecklist',
        ],
      },
    },
  });

  return safeParseJson(response.text, 'Could not parse one-page cheat sheet.');
}

export async function runGroundedResearch(params: {
  mode: 'research' | 'fact-check';
  query: string;
  noteContext?: string;
}) {
  const ai = getAiClient();

  const systemInstruction =
    params.mode === 'fact-check'
      ? `You are a rigorous academic fact-checker using live Google Search data.
Review the student's notes or claim carefully against current, authoritative sources.
Structure your response clearly in Markdown with:
1. **Overall Accuracy Verdict** (Verified / Needs Clarification / Outdated or Incorrect)
2. **Checked Claims** (bullet list confirming what is right and correcting any inaccuracies with current facts)
3. **Important Context or Recent Updates** students should add to their notes.
Use inline LaTeX ($...$) for formulas when helpful.`
      : `You are a clear, student-friendly academic research assistant backed by live Google Search data.
Give an accurate, up-to-date, beginner-friendly answer structured in clean Markdown with:
1. **Direct Summary** (2-3 plain-English sentences)
2. **Key Verified Facts & Details** (concise bullet points with dates, numbers, or formulas using $...$ where relevant)
3. **Why It Matters / Study Takeaway** (1 short takeaway a student can save directly into their notes).`;

  const contents =
    params.mode === 'fact-check'
      ? `Fact-check the following student query and/or study notes using live Google Search:\n\nUSER QUESTION / FOCUS:\n${params.query || 'Verify the key facts and formulas in these study notes.'}\n\nSTUDENT NOTES TO CHECK:\n${params.noteContext || '(No notes attached)'}`
      : `Research this study question using live Google Search:\n\nQUESTION:\n${params.query}${params.noteContext ? `\n\nOPTIONAL CONTEXT FROM STUDENT'S CURRENT NOTE:\n${params.noteContext.slice(0, 2000)}` : ''}`;

  const response = await ai.models.generateContent({
    model: MODEL_CORE,
    contents,
    config: {
      systemInstruction,
      tools: [{ googleSearch: {} }],
    },
  });

  const { sources, searchQueries } = extractGroundedWebSources(response);

  return {
    answerMarkdown: (response.text ?? '').trim(),
    sources,
    searchQueries,
  };
}
