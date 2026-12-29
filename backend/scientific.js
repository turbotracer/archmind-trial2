'use strict';

const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'ln', 'log10', 'exp']);

function invalidSyntax() {
  throw new Error('Invalid expression syntax');
}

function tokenize(expression) {
  const tokens = [];
  let index = 0;
  while (index < expression.length) {
    const char = expression[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    const logarithm = /^log10(?![a-zA-Z0-9])/.exec(expression.slice(index));
    if (logarithm) {
      tokens.push({ type: 'name', value: logarithm[0] });
      index += logarithm[0].length;
      continue;
    }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(expression.slice(index));
    if (number) {
      const value = Number(number[0]);
      if (!Number.isFinite(value)) throw new Error('Calculation result is not finite');
      tokens.push({ type: 'number', value });
      index += number[0].length;
      continue;
    }
    if (/[a-zA-Z]/.test(char) || char === 'π') {
      const name = char === 'π' ? char : /^[a-zA-Z]+/.exec(expression.slice(index))[0];
      tokens.push({ type: 'name', value: name });
      index += name.length;
      continue;
    }
    if ('+-*/^()'.includes(char)) {
      tokens.push({ type: char, value: char });
      index += 1;
      continue;
    }
    invalidSyntax();
  }
  tokens.push({ type: 'end' });
  return tokens;
}

function evaluateExpression(expression, angleMode = 'DEG') {
  if (typeof expression !== 'string' || expression.trim() === '') {
    throw new Error('Expression must be a non-empty string');
  }
  if (angleMode !== 'DEG' && angleMode !== 'RAD') {
    throw new Error('Angle mode must be DEG or RAD');
  }
  const tokens = tokenize(expression);
  let position = 0;
  const peek = () => tokens[position];
  const consume = (type) => {
    if (peek().type !== type) invalidSyntax();
    return tokens[position++];
  };
  const finite = (value) => {
    if (!Number.isFinite(value)) throw new Error('Calculation result is not finite');
    return value;
  };
  const domain = (value) => {
    if (Number.isNaN(value)) throw new Error('Real-number domain error');
    return finite(value);
  };
  const toRadians = (value) => angleMode === 'DEG' ? value * Math.PI / 180 : value;
  const fromRadians = (value) => angleMode === 'DEG' ? value * 180 / Math.PI : value;

  function parsePrimary() {
    if (peek().type === 'number') return consume('number').value;
    if (peek().type === '(') {
      consume('(');
      const value = parseAdditive();
      consume(')');
      return value;
    }
    if (peek().type === 'name') {
      const name = consume('name').value;
      if (name === 'pi' || name === 'π') return Math.PI;
      if (name === 'e') return Math.E;
      if (FUNCTIONS.has(name)) {
        if (peek().type !== '(') throw new Error(`Function ${name} requires parentheses`);
        consume('(');
        const argument = parseAdditive();
        consume(')');
        let value;
        switch (name) {
          case 'sin': value = Math.sin(toRadians(argument)); break;
          case 'cos': value = Math.cos(toRadians(argument)); break;
          case 'tan': {
            const radians = toRadians(argument);
            if (Math.abs(Math.cos(radians)) < 1e-12) throw new Error('Real-number domain error: tan is undefined at this angle');
            value = Math.tan(radians);
            break;
          }
          case 'asin':
            if (argument < -1 || argument > 1) throw new Error('Real-number domain error');
            value = fromRadians(Math.asin(argument));
            break;
          case 'acos':
            if (argument < -1 || argument > 1) throw new Error('Real-number domain error');
            value = fromRadians(Math.acos(argument));
            break;
          case 'atan': value = fromRadians(Math.atan(argument)); break;
          case 'sqrt':
            if (argument < 0) throw new Error('Real-number domain error');
            value = Math.sqrt(argument);
            break;
          case 'abs': value = Math.abs(argument); break;
          case 'ln':
            if (argument <= 0) throw new Error('Real-number domain error');
            value = Math.log(argument);
            break;
          case 'log10':
            if (argument <= 0) throw new Error('Real-number domain error');
            value = Math.log10(argument);
            break;
          case 'exp': value = Math.exp(argument); break;
          default: invalidSyntax();
        }
        return domain(value);
      }
      if (peek().type === '(') throw new Error(`Unsupported function: ${name}`);
      throw new Error(`Unsupported function or constant: ${name}`);
    }
    invalidSyntax();
  }

  function parsePower() {
    const base = parsePrimary();
    if (peek().type === '^') {
      consume('^');
      const exponent = parseUnary();
      const value = base ** exponent;
      if (Number.isNaN(value)) throw new Error('Real-number domain error');
      return finite(value);
    }
    return base;
  }

  function parseUnary() {
    if (peek().type === '+') {
      consume('+');
      return parseUnary();
    }
    if (peek().type === '-') {
      consume('-');
      return -parseUnary();
    }
    return parsePower();
  }

  function parseMultiplicative() {
    let value = parseUnary();
    while (peek().type === '*' || peek().type === '/') {
      const operator = tokens[position++].type;
      const right = parseUnary();
      if (operator === '/' && right === 0) throw new Error('Cannot divide by zero');
      value = operator === '*' ? value * right : value / right;
      finite(value);
    }
    return value;
  }

  function parseAdditive() {
    let value = parseMultiplicative();
    while (peek().type === '+' || peek().type === '-') {
      const operator = tokens[position++].type;
      const right = parseMultiplicative();
      value = operator === '+' ? value + right : value - right;
      finite(value);
    }
    return value;
  }

  const result = parseAdditive();
  if (peek().type !== 'end') {
    const next = peek().type;
    if (next === 'number' || next === 'name' || next === '(') {
      throw new Error('Add * for multiplication between values');
    }
    invalidSyntax();
  }
  return finite(result);
}

module.exports = { evaluateExpression };
