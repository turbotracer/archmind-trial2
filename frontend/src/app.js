import React from 'react';
import { createRoot } from 'react-dom/client';

const h = React.createElement;

function CalculatorShell() {
  const [display, setDisplay] = React.useState('0');
  const [storedValue, setStoredValue] = React.useState(null);
  const [operator, setOperator] = React.useState(null);
  const [startNewValue, setStartNewValue] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [history, setHistory] = React.useState([]);
  const historyRequestId = React.useRef(0);
  const [theme, setTheme] = React.useState('system');
  const [systemDark, setSystemDark] = React.useState(false);
  const themeRef = React.useRef(theme);
  themeRef.current = theme;

  React.useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    setSystemDark(preference.matches);
    const handlePreferenceChange = (event) => setSystemDark(event.matches);
    if (preference.addEventListener) preference.addEventListener('change', handlePreferenceChange);
    else preference.addListener(handlePreferenceChange);
    return () => {
      if (preference.removeEventListener) preference.removeEventListener('change', handlePreferenceChange);
      else preference.removeListener(handlePreferenceChange);
    };
  }, []);

  async function loadHistory() {
    const response = await fetch('/api/history');
    if (!response.ok) throw new Error('History request failed');
    const payload = await response.json();
    if (!Array.isArray(payload.history)) throw new Error('Invalid history response');
    return payload.history;
  }

  function refreshHistory() {
    const requestId = ++historyRequestId.current;
    return loadHistory().then((records) => {
      if (requestId === historyRequestId.current) setHistory(records);
    });
  }

  React.useEffect(() => {
    refreshHistory().catch(() => {});
    return () => { historyRequestId.current += 1; };
  }, []);

  function enterDigit(label) {
    if (startNewValue) {
      setDisplay(label === '.' ? '0.' : label);
    } else if (label === '.') {
      if (!display.includes('.')) setDisplay(`${display}.`);
    } else {
      setDisplay(display === '0' ? label : `${display}${label}`);
    }
    setStartNewValue(false);
  }

  function chooseOperator(nextOperator) {
    if (operator === null) setStoredValue(Number(display));
    setOperator(nextOperator);
    setStartNewValue(true);
    setMessage('');
  }

  async function submitCalculation() {
    if (storedValue === null || operator === null) return;
    setMessage('Calculating…');
    try {
      const response = await fetch('/api/calculate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ left: storedValue, operator, right: Number(display) }),
      });
      const payload = await response.json();
      if (!response.ok || typeof payload.result !== 'number') {
        throw new Error(payload.error || 'Calculation failed');
      }
      setDisplay(String(payload.result));
      setStoredValue(null);
      setOperator(null);
      setStartNewValue(true);
      setMessage('');
      try {
        await refreshHistory();
      } catch {
        // A history refresh failure must not turn a successful calculation into an error.
      }
    } catch {
      setMessage('Unable to calculate. Please try again.');
    }
  }

  function backspace() {
    setDisplay((currentDisplay) => currentDisplay.slice(0, -1));
  }

  function clearCalculation() {
    setDisplay('0');
    setStoredValue(null);
    setOperator(null);
    setStartNewValue(false);
    setMessage('');
  }

  const labels = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'];
  const operators = { '+': '+', '−': '-', '×': '*', '÷': '/' };

  const activeTheme = theme === 'system' ? (systemDark ? 'night' : 'day') : theme;

  return h('main', { className: 'workspace', 'data-theme': activeTheme },
    h('aside', { className: 'panel history', 'aria-label': 'Calculation history' },
      h('h2', null, 'History'),
      history.length
        ? h('ol', { className: 'history-list' }, ...history.map((record) => h('li', { key: record.id },
          h('span', null, record.expression),
          h('strong', null, record.result))))
        : h('p', { className: 'empty' }, 'Your calculations will appear here.')),
    h('section', { className: 'panel calculator', 'aria-label': 'Calculator' },
      h('div', { className: 'calculator-heading' },
        h('h1', null, 'Interactive Calculator'),
        h('label', { className: 'theme-control' },
          h('span', null, 'Theme'),
          h('select', {
            'aria-label': 'Color theme',
            value: theme,
            onChange: (event) => {
              themeRef.current = event.target.value;
              setTheme(event.target.value);
            },
          },
          h('option', { value: 'day' }, 'Day'),
          h('option', { value: 'night' }, 'Night'),
          h('option', { value: 'system' }, 'System')))),
      h('output', { className: 'display', 'aria-label': 'Calculator display' }, display),
      message ? h('p', { role: 'status', className: 'calculation-message' }, message) : null,
      h('div', { className: 'buttons', 'aria-label': 'Basic arithmetic options' },
        ...labels.map((label) => h('button', {
          type: 'button',
          key: label,
          'aria-label': label,
          onClick: label === '='
            ? submitCalculation
            : Object.hasOwn(operators, label)
              ? () => chooseOperator(operators[label])
              : () => enterDigit(label),
        }, label)),
        h('button', {
          type: 'button',
          key: 'backspace',
          'aria-label': 'Backspace',
          onClick: backspace,
        }, 'Backspace'),
        h('button', {
          type: 'button',
          key: 'clear',
          'aria-label': 'Clear',
          onClick: clearCalculation,
        }, 'Clear'))),
    h('aside', { className: 'panel scratch', 'aria-label': 'Scratch pad' },
      h('h2', null, 'Scratch pad'),
      h('p', { className: 'empty' }, 'Canvas input is not enabled yet.')));
}

createRoot(document.getElementById('root')).render(h(CalculatorShell));
