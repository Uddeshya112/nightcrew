export class UnreadableReply extends Error {
  constructor(message = 'The AI reply was cut short. Try again.') {
    super(message);
    this.name = 'UnreadableReply';
  }
}

/** Finds the first complete JSON object in a model reply, whatever is written around it. */
export function extractJson(text: string): unknown {
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (c === '\\') i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        const slice = text.slice(start, i + 1);
        try {
          return JSON.parse(slice);
        } catch {
          try {
            // Models sometimes leave raw line breaks inside strings.
            return JSON.parse(escapeBreaks(slice));
          } catch {
            break;
          }
        }
      }
    }
  }
  throw new UnreadableReply();
}

function escapeBreaks(s: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (inString && c === '\\') {
      out += c + (s[++i] ?? '');
      continue;
    }
    if (c === '"') inString = !inString;
    out += inString && c === '\n' ? '\\n' : inString && c === '\r' ? '' : inString && c === '\t' ? '\\t' : c;
  }
  return out;
}
