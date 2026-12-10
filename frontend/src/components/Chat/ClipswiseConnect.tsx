import { useState } from 'react';
import { clipswiseConfig, clipswiseConnected, connectClipswise, disconnectClipswise } from '../../lib/clipswise';

export function ClipswiseConnect() {
  const [connected, setConnected] = useState(clipswiseConnected);
  const [origin, setOrigin] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  return <details className="text-xs" onToggle={event => {
    if (!event.currentTarget.open) return;
    void clipswiseConfig().then(value => { setOrigin(value.origin); setStatus(''); })
      .catch(error => setStatus(error.message));
  }}>
    <summary className="cursor-pointer">Clipswise {connected && '· Connected'}</summary>
    {origin && <p>Video processing on <a href={origin} target="_blank" rel="noreferrer">{origin}</a></p>}
    {connected ? <button type="button" onClick={() => {
      disconnectClipswise();
      setConnected(false);
      setStatus('Disconnected.');
    }}>Disconnect</button> : origin && <form className="flex flex-wrap items-center gap-2" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      setBusy(true);
      setStatus('Connecting…');
      try {
        await connectClipswise(String(data.get('email')), String(data.get('password')));
        setConnected(true);
        setStatus('Connected. Try “Make 3 clips from” followed by a video link.');
      } catch (error) {
        setStatus(error instanceof Error ? error.message : 'Unable to connect.');
      } finally {
        form.reset();
        setBusy(false);
      }
    }}>
      <input className="rounded border px-2" aria-label="Clipswise email" placeholder="Email" name="email" type="email" autoComplete="username" required />
      <input className="rounded border px-2" aria-label="Clipswise password" placeholder="Password" name="password" type="password" autoComplete="current-password" required />
      <button className="rounded border px-2" disabled={busy}>Connect</button>
    </form>}
    <p role="status">{status}</p>
  </details>;
}
