import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

function App() {
  return <main><h1>Interactive Calculator</h1><p>Calculator workspace</p></main>;
}

createRoot(document.getElementById('root')).render(<App />);
