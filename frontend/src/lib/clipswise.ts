import { apiFetch } from './api';

const SESSION = 'openjarvis-clipswise-session';
const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export function clipswiseCommand(text: string) {
  const status = /^(?:please\s+)?(?:check|show) (?:my )?clipswise (?:job |project )?([a-f0-9]{12})[?.!]?$/i.exec(text);
  if (status) return { kind: 'status' as const, id: status[1].toLowerCase() };
  if (!/^(?:please\s+)?(?:make|create|generate|cut)\s+(?:(?:a|some|\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+)?(?:(?:\d+[- ]seconds?|short|vertical|video)\s+)*clips?\b/i.test(text)) return null;
  const url = text.match(/https:\/\/[^\s<>"`]+/i)?.[0].replace(/[.,!;)]+$/, '');
  const words = text.replace(/https:\/\/\S+/gi, '');
  const count = words.match(/(?:make|create|generate|cut)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/i)?.[1].toLowerCase();
  const seconds = words.match(/\b(\d+)\s*[- ]\s*seconds?\b/i)?.[1];
  return { kind: 'create' as const, url, count: count ? Number(count) || NUMBERS.indexOf(count) : /^(?:please\s+)?(?:make|create|generate|cut) a\b/i.test(words) ? 1 : 3,
    seconds: seconds ? Number(seconds) : undefined, english_captions: /\benglish\b.*\b(?:captions|subtitles)\b/i.test(words) };
}

async function call(path: string, method = 'GET', body?: unknown) {
  const headers = { 'Content-Type': 'application/json', 'X-Clipswise-Session': sessionStorage.getItem(SESSION) ?? '' };
  const response = await apiFetch('/api/clipswise' + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.detail && typeof result.detail === 'string' ? result.detail : 'Clipswise request failed. Check the URL, clip count and duration.');
  return result;
}

export const clipswiseConfig = () => call('/config');
export const clipswiseConnected = () => Boolean(sessionStorage.getItem(SESSION));
export async function connectClipswise(email: string, password: string) {
  const { session } = await call('/session', 'POST', { email, password });
  sessionStorage.setItem(SESSION, session);
}
export function disconnectClipswise() { sessionStorage.removeItem(SESSION); }

type Clip = { downloadUrl?: string; srtUrl?: string };
export async function runClipswise(command: NonNullable<ReturnType<typeof clipswiseCommand>>, update: (text: string) => void) {
  if (!clipswiseConnected()) throw new Error('Open Clipswise above the message box and connect your account first.');
  if (command.kind === 'create' && !command.url) throw new Error('Give me the HTTPS link to the video you want clipped.');
  if (command.kind === 'create' && (command.count < 1 || command.count > 10)) throw new Error('Ask for 1 to 10 clips.');
  if (command.kind === 'create' && command.seconds !== undefined && (command.seconds < 5 || command.seconds > 120)) throw new Error('Request a duration from 5 to 120 seconds.');
  const id = command.kind === 'status' ? command.id : (await call('/jobs', 'POST', command)).id;
  let previous = '';
  if (command.kind === 'create') update(`Clipswise queued project ${id}. I’ll check for results here.`);
  for (let attempt = 0; attempt < 120; attempt++) {
    let job;
    try { job = await call('/jobs/' + id); }
    catch (error) { throw new Error(`Project ${id}. ${error instanceof Error ? error.message : 'Could not check progress.'}`); }
    if (job.status === 'done') {
      const links = (job.clips as Clip[]).flatMap((clip, index) => {
        const files = [clip.downloadUrl && `[Clip ${index + 1} MP4](${clip.downloadUrl})`,
          clip.srtUrl && `[Captions](${clip.srtUrl})`].filter(Boolean);
        return files.length ? ['- ' + files.join(' · ')] : [];
      });
      update(links.length ? `Clipswise project ${id} is ready. Sign in on the Clipswise website to open the files.\n\n${links.join('\n')}`
        : `Clipswise project ${id} finished. No clip file links were returned.`);
      return;
    }
    if (job.status === 'error') {
      update(`Clipswise could not render project ${id}. Open Clipswise to see the project error.`);
      return;
    }
    const stage = job.status === 'queued' ? 'Waiting for a worker' :
      ['Preparing video', 'Transcribing', 'Finding highlights', 'Rendering clips'][job.stage] ?? 'Processing';
    if (stage !== previous) { update(`Clipswise project ${id} · ${stage}`); previous = stage; }
    if (command.kind === 'status') return;
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  update(`Clipswise project ${id} is still processing. Send “Check Clipswise ${id}” to check again.`);
}
