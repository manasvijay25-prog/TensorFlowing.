import {
  ActionItem,
  Highlight,
  Meeting,
  supabase,
  TranscriptSegment,
  updateMeeting,
} from '@/lib/supabase';
import { formatTime } from '@/lib/format';

const GEMINI_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() || '';
const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

export function isGeminiConfigured(): boolean {
  return Boolean(GEMINI_API_KEY && !GEMINI_API_KEY.includes('YOUR_GEMINI_API_KEY'));
}

export interface GeneratedNotesResponse {
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: ActionItem[];
  highlights: string[];
  notesError?: string;
  error?: string;
}

export interface AskNotesResponse {
  answer: string;
  sources: string[];
  error?: string;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

async function callGeminiJson<T>(parts: Array<Record<string, unknown>>): Promise<T> {
  if (!isGeminiConfigured()) {
    throw new Error(
      'Gemini API key is not configured. Add VITE_GEMINI_API_KEY to your .env.local file and restart the dev server.'
    );
  }

  const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(GEMINI_API_KEY)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`Gemini API error (${res.status}): ${errBody || res.statusText}`);
  }

  const payload = await res.json();
  const rawText: string | undefined = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

/**
 * Transcribes a recorded audio Blob (Browser Tab, Mic, or Mic + Tab) using Gemini 2.5 Flash.
 */
export async function transcribeAudioWithGemini(
  blob: Blob,
  defaultSpeaker = 'Remote'
): Promise<TranscriptSegment[]> {
  if (!blob || blob.size < 500) {
    return [];
  }

  const base64Audio = await blobToBase64(blob);
  const mimeType = (blob.type || 'audio/webm').split(';')[0];

  const prompt = `Transcribe all spoken words from this audio recording accurately.
Return strict JSON matching this schema:
{
  "segments": [
    { "timestamp": 0, "speaker": "${defaultSpeaker}", "text": "exact spoken sentence" }
  ]
}
Rules:
- "timestamp" must be an integer number of seconds from the start of the clip.
- If multiple voices are clearly distinguishable, label them "Speaker 1", "Speaker 2", etc.; otherwise use "${defaultSpeaker}".
- Do NOT invent speech. If there is no intelligible speech, return {"segments": []}.`;

  const parsed = await callGeminiJson<{
    segments?: Array<{ timestamp?: number; speaker?: string; text?: string }>;
  }>([
    { text: prompt },
    { inlineData: { mimeType, data: base64Audio } },
  ]);

  const rawSegments = Array.isArray(parsed.segments) ? parsed.segments : [];
  return rawSegments
    .filter((s) => typeof s.text === 'string' && s.text.trim().length > 0)
    .map((s) => ({
      text: s.text!.trim(),
      speaker: s.speaker?.trim() || defaultSpeaker,
      timestamp: typeof s.timestamp === 'number' && Number.isFinite(s.timestamp) ? Math.max(0, Math.floor(s.timestamp)) : 0,
      source: 'diarized' as const,
    }));
}

export async function generateMeetingNotes(params: {
  meetingId: string;
  title?: string;
  transcript: TranscriptSegment[];
  durationSeconds: number;
  highlights: Highlight[];
}): Promise<Meeting> {
  const { meetingId, title, transcript, durationSeconds, highlights } = params;

  if (!transcript || transcript.length === 0) {
    throw new Error('Cannot generate notes from an empty transcript.');
  }

  await updateMeeting(meetingId, { notes_status: 'processing' });

  try {
    let generated: GeneratedNotesResponse;

    if (isGeminiConfigured()) {
      const formattedTranscript = transcript
        .map((s) => `[${formatTime(s.timestamp)}] ${s.speaker || 'Speaker'}: ${s.text}`)
        .join('\n');

      const highlightList = highlights.map((h) => formatTime(h.timestamp)).join(', ');

      const prompt = `You are an expert executive meeting notetaker. Analyze the following real meeting transcript and return structured meeting notes in strict JSON.

Meeting Title: ${title || 'Untitled Meeting'}
Duration: ${formatTime(durationSeconds)}
${highlightList ? `User-Flagged Highlight Timestamps: ${highlightList}` : ''}

Transcript:
${formattedTranscript}

Return strict JSON matching this exact schema:
{
  "summary": "2-4 sentence overall summary grounded strictly in the transcript",
  "keyPoints": ["concise key discussion point 1", "point 2"],
  "decisions": ["concrete decision 1"],
  "actionItems": [
    {
      "task": "specific action item or follow-up task",
      "assignee": "person responsible if identifiable from transcript, otherwise null",
      "deadline": "deadline if mentioned, otherwise null",
      "status": "open"
    }
  ]
}
Rules:
- Ground every point strictly in the transcript. Never invent facts, names, or decisions.
- Include both action items and important follow-up tasks in "actionItems".`;

      const result = await callGeminiJson<{
        summary?: string;
        keyPoints?: string[];
        decisions?: string[];
        actionItems?: ActionItem[];
      }>([{ text: prompt }]);

      generated = {
        summary: result.summary || '',
        keyPoints: Array.isArray(result.keyPoints) ? result.keyPoints : [],
        decisions: Array.isArray(result.decisions) ? result.decisions : [],
        actionItems: Array.isArray(result.actionItems)
          ? result.actionItems.map((item) => ({
            task: item.task || '',
            assignee: item.assignee ?? null,
            deadline: item.deadline ?? null,
            status: item.status === 'done' ? 'done' : 'open',
          }))
          : [],
        highlights: [],
      };
    } else if (supabase) {
      const { data, error } = await supabase.functions.invoke<GeneratedNotesResponse>(
        'generate-notes',
        {
          body: { transcript, durationSeconds, highlights },
        }
      );

      if (error || !data || data.error) {
        throw new Error(
          data?.error ||
          error?.message ||
          'Failed to generate notes. Set VITE_GEMINI_API_KEY in .env.local.'
        );
      }
      generated = data;
    } else {
      throw new Error(
        'Gemini API key is not configured. Add VITE_GEMINI_API_KEY to your .env.local file and restart the dev server.'
      );
    }

    return await updateMeeting(meetingId, {
      summary: generated.summary,
      key_points: generated.keyPoints ?? [],
      decisions: generated.decisions ?? [],
      action_items: generated.actionItems ?? [],
      notes_status: generated.notesError ? 'error' : 'ready',
    });
  } catch (err) {
    await updateMeeting(meetingId, { notes_status: 'error' }).catch(() => { });
    throw err;
  }
}

export async function askAcrossMeetings(
  question: string,
  meetings: Meeting[]
): Promise<AskNotesResponse> {
  if (isGeminiConfigured()) {
    const context = meetings
      .slice(0, 15)
      .map(
        (m) =>
          `## ${m.title} (${m.created_at})\nSummary: ${m.summary || 'None'}\nDecisions: ${(m.decisions || []).join('; ')}\nAction Items: ${(m.action_items || []).map((a) => `${a.task}${a.assignee ? ` (${a.assignee})` : ''}`).join('; ')}\nTranscript excerpt: ${(m.transcript || []).map((s) => `${s.speaker || 'Speaker'}: ${s.text}`).join(' ').slice(0, 1500)}`
      )
      .join('\n\n');

    const prompt = `Answer the user's question using ONLY the saved meeting notes below.
Return strict JSON: { "answer": "direct answer", "sources": ["Exact Meeting Title 1"] }

Question: ${question}

Saved Meetings:
${context || 'No meetings recorded yet.'}`;

    const data = await callGeminiJson<AskNotesResponse>([{ text: prompt }]);
    return {
      answer: data.answer ?? '',
      sources: Array.isArray(data.sources) ? data.sources : [],
    };
  }

  if (supabase) {
    const payload = meetings.map((m) => ({
      id: m.id,
      title: m.title,
      created_at: m.created_at,
      summary: m.summary,
      decisions: m.decisions,
      actionItems: m.action_items,
      transcript: m.transcript,
    }));

    const { data, error } = await supabase.functions.invoke<AskNotesResponse>('ask-notes', {
      body: { question, meetings: payload },
    });

    if (error || !data || data.error) {
      throw new Error(data?.error || error?.message || 'Could not query meeting notes.');
    }

    return {
      answer: data.answer ?? '',
      sources: Array.isArray(data.sources) ? data.sources : [],
    };
  }

  throw new Error('Add VITE_GEMINI_API_KEY to .env.local to ask questions across meetings.');
}

export async function tryUploadMeetingAudio(
  meetingId: string,
  blob: Blob
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const path = `${meetingId}.webm`;
    const { error } = await supabase.storage
      .from('meeting-audio')
      .upload(path, blob, { contentType: blob.type || 'audio/webm', upsert: true });
    if (error) return null;
    await updateMeeting(meetingId, { audio_path: path });
    return path;
  } catch {
    return null;
  }
}