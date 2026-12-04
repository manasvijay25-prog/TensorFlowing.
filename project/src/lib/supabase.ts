import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

const OWNER_KEY_STORAGE = 'vinxa.owner-key';
const LOCAL_MEETINGS_STORAGE = 'vinxa.meetings.v1';

function getOwnerKey(): string {
  let key = localStorage.getItem(OWNER_KEY_STORAGE);
  if (!key) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(OWNER_KEY_STORAGE, key);
  }
  return key;
}

export const ownerKey = getOwnerKey();

export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
  SUPABASE_ANON_KEY &&
  !SUPABASE_URL.includes('YOUR_PROJECT_ID') &&
  !SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { 'x-owner-key': ownerKey } },
  })
  : null;

export interface ActionItem {
  task: string;
  assignee: string | null;
  deadline: string | null;
  status: string;
}

export interface Highlight {
  timestamp: number;
}

export interface TranscriptSegment {
  text: string;
  speaker?: string | null;
  timestamp: number;
  source?: 'live' | 'diarized' | 'manual';
}

export type NotesStatus = 'pending' | 'processing' | 'ready' | 'error';

export interface Meeting {
  id: string;
  share_token: string;
  title: string;
  created_at: string;
  duration_seconds: number;
  transcript: TranscriptSegment[];
  speakers: string[];
  summary: string | null;
  key_points: string[];
  decisions: string[];
  action_items: ActionItem[];
  highlights: Highlight[];
  transcript_source: string | null;
  notes_status: NotesStatus;
  recording_status: string;
  is_public: boolean;
  language: string | null;
  audio_path?: string | null;
}

function readLocalMeetings(): Meeting[] {
  try {
    const raw = localStorage.getItem(LOCAL_MEETINGS_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Meeting[]).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  } catch {
    return [];
  }
}

function writeLocalMeetings(meetings: Meeting[]): void {
  try {
    localStorage.setItem(LOCAL_MEETINGS_STORAGE, JSON.stringify(meetings));
  } catch (err) {
    console.warn('Could not persist meetings to localStorage:', err);
  }
}

function generateHexToken(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function shareUrl(meeting: Pick<Meeting, 'share_token'>): string {
  return `${window.location.origin}/notes/${meeting.share_token}`;
}

export async function listMeetings(): Promise<Meeting[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('meetings')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        const remote = data as Meeting[];
        const local = readLocalMeetings();
        const remoteIds = new Set(remote.map((m) => m.id));
        const merged = [...remote, ...local.filter((m) => !remoteIds.has(m.id))].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        return merged;
      }
      console.warn('Supabase listMeetings failed, falling back to local storage:', error?.message);
    } catch (err) {
      console.warn('Supabase listMeetings error, falling back to local storage:', err);
    }
  }
  return readLocalMeetings();
}

export async function getMeeting(id: string): Promise<Meeting | null> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('meetings')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) return data as Meeting;
    } catch {
      // Fallback to local
    }
  }
  return readLocalMeetings().find((m) => m.id === id) ?? null;
}

export async function getMeetingByToken(token: string): Promise<Meeting | null> {
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc('get_shared_meeting', {
        p_share_token: token,
      });
      if (!error && data) return data as Meeting;
    } catch {
      // Fallback to local
    }
  }
  return readLocalMeetings().find((m) => m.share_token === token && m.is_public) ?? null;
}

export interface NewMeetingInput {
  title: string;
  durationSeconds: number;
  transcript: TranscriptSegment[];
  speakers: string[];
  highlights: Highlight[];
  transcriptSource: string | null;
  language: string | null;
}

export async function createMeeting(input: NewMeetingInput): Promise<Meeting> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('meetings')
        .insert({
          owner_key: ownerKey,
          title: input.title,
          duration_seconds: input.durationSeconds,
          transcript: input.transcript,
          speakers: input.speakers,
          highlights: input.highlights,
          transcript_source: input.transcriptSource,
          language: input.language,
          notes_status: 'pending',
          recording_status: 'completed',
        })
        .select()
        .single();
      if (!error && data) {
        return data as Meeting;
      }
      console.warn(
        'Supabase createMeeting failed (e.g. RLS policy), saving locally instead:',
        error?.message
      );
    } catch (err) {
      console.warn('Supabase createMeeting error, saving locally instead:', err);
    }
  }

  const localMeeting: Meeting = {
    id: crypto.randomUUID ? crypto.randomUUID() : `local-${generateHexToken(12)}`,
    share_token: generateHexToken(24),
    title: input.title,
    created_at: new Date().toISOString(),
    duration_seconds: input.durationSeconds,
    transcript: input.transcript,
    speakers: input.speakers,
    summary: null,
    key_points: [],
    decisions: [],
    action_items: [],
    highlights: input.highlights,
    transcript_source: input.transcriptSource,
    notes_status: 'pending',
    recording_status: 'completed',
    is_public: false,
    language: input.language,
    audio_path: null,
  };

  const existing = readLocalMeetings();
  writeLocalMeetings([localMeeting, ...existing]);
  return localMeeting;
}

export interface NotesPatch {
  summary?: string | null;
  key_points?: string[];
  decisions?: string[];
  action_items?: ActionItem[];
  highlights?: Highlight[];
  transcript?: TranscriptSegment[];
  speakers?: string[];
  transcript_source?: string | null;
  notes_status?: NotesStatus;
  is_public?: boolean;
  audio_path?: string | null;
}

export async function updateMeeting(id: string, patch: NotesPatch): Promise<Meeting> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('meetings')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (!error && data) return data as Meeting;
    } catch {
      // Fallback to local
    }
  }

  const existing = readLocalMeetings();
  const idx = existing.findIndex((m) => m.id === id);
  if (idx === -1) {
    throw new Error('Meeting not found.');
  }
  const updated: Meeting = { ...existing[idx], ...patch };
  existing[idx] = updated;
  writeLocalMeetings(existing);
  return updated;
}

export async function deleteMeeting(id: string): Promise<void> {
  if (supabase) {
    try {
      await supabase.from('meetings').delete().eq('id', id);
    } catch {
      // Continue to local delete
    }
  }
  const existing = readLocalMeetings().filter((m) => m.id !== id);
  writeLocalMeetings(existing);
}