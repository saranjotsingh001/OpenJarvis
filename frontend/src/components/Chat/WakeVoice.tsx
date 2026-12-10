import { useEffect, useRef, useState } from 'react';

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{isFinal: boolean; 0: { transcript: string }}> }) => void) | null;
  onerror: ((event: {error: string}) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

export function WakeVoice({ onPrompt, busy }: { onPrompt: (text: string) => void; busy: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [message, setMessage] = useState('');
  const current = useRef({onPrompt, busy});
  useEffect(() => { current.current = {onPrompt, busy}; }, [onPrompt, busy]);
  const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Engine = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  useEffect(() => {
    if (!enabled || !Engine) return;
    const mic = new Engine();
    let live = true;
    let until = 0;
    let restart: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (!live) return;
      try { mic.start(); } catch { setMessage('Could not start the microphone. Try again.'); setEnabled(false); }
    };
    mic.continuous = true;
    mic.interimResults = true;
    mic.lang = 'en-IN';
    mic.onresult = event => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const heard = result[0].transcript.trim();
        setMessage('Heard: ' + heard);
        if (!result.isFinal || current.current.busy) continue;
        const wake = /^(?:hey|hi|okay|key)[,\s-]+(?:jarvis|jarviz|jarive|jervis)\b[,.!?\s-]*/i;
        if (!wake.test(heard) && Date.now() > until) continue;
        const prompt = heard.replace(wake, '').trim();
        if (!prompt) { until = Date.now() + 10000; setMessage('Say your question now'); continue; }
        until = 0;
        current.current.onPrompt(prompt);
        break;
      }
    };
    mic.onerror = event => {
      if (event.error === 'no-speech' || event.error === 'aborted') return;
      live = false;
      setMessage('Microphone: ' + event.error);
      setEnabled(false);
    };
    mic.onend = () => { if (live) restart = setTimeout(start, 400); };
    start();
    return () => {
      live = false;
      clearTimeout(restart);
      mic.onresult = mic.onerror = mic.onend = null;
      mic.abort();
    };
  }, [Engine, enabled]);
  if (!Engine) return null;
  return <>
    <button type="button" className="px-2 py-1 text-xs rounded border" aria-pressed={enabled}
      onClick={() => { setMessage(enabled ? '' : 'Listening for Hey Jarvis'); setEnabled(!enabled); }}>
      {enabled ? 'Stop listening' : 'Enable Hey Jarvis'}
    </button>
    <span className="text-xs" role="status">{message}</span>
  </>;
}
