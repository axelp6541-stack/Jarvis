/**
 * Safe recursive-descent arithmetic expression evaluator.
 * Supports +, -, *, /, %, ^, parentheses, decimals, and scientific helpers (sqrt, sin, cos, tan, log, abs).
 * Never uses eval() or Function().
 */

type Token =
  | { type: 'num'; value: number }
  | { type: 'op'; value: string }
  | { type: 'fn'; value: string }
  | { type: 'paren'; value: '(' | ')' };

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: (x) => Math.sqrt(x),
  sin: (x) => Math.sin((x * Math.PI) / 180),
  cos: (x) => Math.cos((x * Math.PI) / 180),
  tan: (x) => Math.tan((x * Math.PI) / 180),
  log: (x) => Math.log10(x),
  ln: (x) => Math.log(x),
  abs: (x) => Math.abs(x),
};

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').toLowerCase();

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < s.length && /[0-9.]/.test(s[i])) {
        numStr += s[i++];
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new Error('Número inválido');
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-z]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-z]/.test(s[i])) {
        ident += s[i++];
      }
      if (ident in CONSTANTS) {
        tokens.push({ type: 'num', value: CONSTANTS[ident] });
      } else if (ident in FUNCTIONS) {
        tokens.push({ type: 'fn', value: ident });
      } else {
        throw new Error(`Función desconocida: ${ident}`);
      }
      continue;
    }
    if ('+-*/^%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    throw new Error(`Carácter no admitido: ${ch}`);
  }
  return tokens;
}

export function safeEvaluateMath(expression: string): number {
  const trimmed = expression.trim();
  if (!trimmed) throw new Error('Escribe una expresión matemática.');
  const tokens = tokenize(trimmed);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek() as { value: string }).value.match(/^[*\/%]$/)) {
      const op = (consume() as { value: string }).value;
      const right = parsePower();
      if (op === '/') {
        if (right === 0) throw new Error('No se puede dividir entre cero.');
        left = left / right;
      } else if (op === '%') {
        left = left % right;
      } else {
        left = left * right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '+') {
      consume();
      return parseUnary();
    }
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Expresión incompleta.');

    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'fn') {
      consume();
      const open = consume();
      if (!open || open.type !== 'paren' || open.value !== '(') {
        throw new Error(`Falta paréntesis en ${tok.value}(...)`);
      }
      const arg = parseExpression();
      const close = consume();
      if (!close || close.type !== 'paren' || close.value !== ')') {
        throw new Error('Falta paréntesis de cierre.');
      }
      return FUNCTIONS[tok.value](arg);
    }
    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const val = parseExpression();
      const close = consume();
      if (!close || close.type !== 'paren' || close.value !== ')') {
        throw new Error('Falta paréntesis de cierre.');
      }
      return val;
    }
    throw new Error('Sintaxis inválida.');
  };

  const result = parseExpression();
  if (pos < tokens.length) throw new Error('Expresión inválida.');
  if (!Number.isFinite(result)) throw new Error('Resultado fuera de rango.');
  return Math.round(result * 1e10) / 1e10;
}
