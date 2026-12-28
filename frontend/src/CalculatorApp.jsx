import React, { useState } from 'react';

const keys = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'];

function App() {
  const [display, setDisplay] = useState('0');
  const [stored, setStored] = useState(null);
  const [operator, setOperator] = useState(null);
  const [history, setHistory] = useState([]);

  async function press(key) {
    if (/^[0-9.]$/.test(key)) {
      setDisplay(value => value === '0' && key !== '.' ? key : value + key);
      return;
    }
    if (key === 'C') { setDisplay('0'); setStored(null); setOperator(null); return; }
    if (key !== '=') { setStored(Number(display)); setOperator(key); setDisplay('0'); return; }
    if (stored === null || !operator) return;
    const right = Number(display);
    const operation = ({ '+': 'add', '−': 'subtract', '×': 'multiply', '÷': 'divide' })[operator];
    let answer;
    try {
      const response = await fetch('/api/calculate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operand1: stored, operand2: right, operation })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Calculation failed');
      answer = String(Number(payload.result.toPrecision(10)));
    } catch {
      answer = 'Error';
    }
    setHistory(items => [`${stored} ${operator} ${right} = ${answer}`, ...items]);
    setDisplay(answer);
    setStored(null);
    setOperator(null);
  }

  return <main className="workspace">
    <header className="topbar"><div className="brand"><span className="brand-mark">∑</span><span>CalcSpace</span></div><span className="status">Basic calculator</span></header>
    <div className="panels">
      <section className="panel history-panel" aria-labelledby="history-title">
        <div className="panel-heading"><div><p className="eyebrow">YOUR WORKSPACE</p><h2 id="history-title">History</h2></div><span className="history-count">{history.length}</span></div>
        {history.length ? <ul className="history-list">{history.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <div className="empty-history"><span className="empty-icon">↶</span><p>No calculations yet</p><span>Your results will show up here.</span></div>}
      </section>
      <section className="panel calculator-panel" aria-labelledby="calculator-title">
        <div className="panel-heading"><div><p className="eyebrow">LET’S WORK IT OUT</p><h2 id="calculator-title">Calculator</h2></div><span className="mode-chip">STANDARD</span></div>
        <div className="calculator"><div className="display" aria-live="polite"><span className="display-caption">{stored !== null ? `${stored} ${operator}` : 'Ready'}</span><output>{display}</output></div>
          <div className="keypad">{keys.map(key => <button key={key} className={`${key === '=' ? 'equals' : ['÷', '×', '−', '+'].includes(key) ? 'operator' : ''}`} onClick={() => press(key)} aria-label={key === '÷' ? 'divide' : key === '×' ? 'multiply' : key === '−' ? 'subtract' : key === '+' ? 'add' : key === '=' ? 'equals' : key}>{key}</button>)}</div>
          <button className="clear-button" onClick={() => press('C')}>Clear</button>
        </div>
      </section>
      <section className="panel scratch-panel" aria-labelledby="scratch-title">
        <div className="panel-heading"><div><p className="eyebrow">A SPACE TO THINK</p><h2 id="scratch-title">Scratchpad</h2></div><span className="soon-chip">COMING SOON</span></div>
        <div className="scratch-area"><span className="scratch-icon">✎</span><p>Your scratch space</p><span>Use this area to work through an idea.</span><span className="scratch-note">Canvas tools coming soon</span></div>
      </section>
    </div>
    <footer>Made for curious minds <span>·</span> Your calculations, all in one place</footer>
  </main>;
}


export default App;
