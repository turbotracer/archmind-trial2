import { useEffect, useState } from 'react';

export default function App() {
  const [apiStatus, setApiStatus] = useState('Checking backend…');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Backend unavailable');
        return response.json();
      })
      .then((result) => setApiStatus(`Backend ${result.status}; database ${result.database}`))
      .catch((error) => {
        if (error.name !== 'AbortError') setApiStatus('Backend connection unavailable');
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="app-shell">
      <h1>Interactive Calculator</h1>
      <p className="intro">Application foundation is ready.</p>
      <section aria-labelledby="service-status">
        <h2 id="service-status">Service status</h2>
        <p role="status">{apiStatus}</p>
      </section>
    </main>
  );
}
