import React from 'react';
import { createRoot } from 'react-dom/client';

const h = React.createElement;

function CalculatorShell() {
  return h('main', { className: 'workspace' },
    h('aside', { className: 'panel history', 'aria-label': 'Calculation history' },
      h('h2', null, 'History'),
      h('p', { className: 'empty' }, 'Your calculations will appear here.')),
    h('section', { className: 'panel calculator', 'aria-label': 'Calculator' },
      h('h1', null, 'Interactive Calculator'),
      h('output', { className: 'display', 'aria-label': 'Calculator display' }, '0'),
      h('div', { className: 'buttons', 'aria-label': 'Basic arithmetic options' },
        ...['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'].map((label) =>
          h('button', { type: 'button', key: label, 'aria-label': label }, label)))),
    h('aside', { className: 'panel scratch', 'aria-label': 'Scratch pad' },
      h('h2', null, 'Scratch pad'),
      h('p', { className: 'empty' }, 'Canvas input is not enabled yet.')));
}

createRoot(document.getElementById('root')).render(h(CalculatorShell));
