import { useEffect, useState } from 'react';
import { api, QR_SRC } from './api';
import { usePartyName } from './usePartyName';
import './QrPage.css';

/** Printable sign: big QR code that opens /join. */
export function QrPage() {
  const [joinUrl, setJoinUrl] = useState('');
  const partyName = usePartyName();
  useEffect(() => {
    api.config().then((c) => setJoinUrl(c.joinUrl), () => {});
  }, []);

  return (
    <main className="qr-sheet">
      <h1>Scan to join the {partyName ? `${partyName} ` : ''}Christmas leaderboard</h1>
      <img className="qr-code" src={QR_SRC} alt={`QR code for ${joinUrl}`} />
      <p className="qr-steps">Open your phone camera, point it here, take a festive selfie.</p>
      {joinUrl && <p className="qr-url">{joinUrl.replace(/^https?:\/\//, '')}</p>}
      <button className="btn qr-print" onClick={() => window.print()}>
        Print this page
      </button>
    </main>
  );
}
