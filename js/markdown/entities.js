// Entitas HTML (&amp;copy; dan kawan-kawan), garis miring terbalik, dan pelolosan teks untuk HTML.

const NAMED = new Map(
  (
    "amp:& lt:< gt:> quot:\" apos:' nbsp:\u00a0 copy:© reg:® trade:™ hellip:… mdash:— ndash:– " +
    "lsquo:‘ rsquo:’ ldquo:“ rdquo:” laquo:« raquo:» bull:• middot:· deg:° plusmn:± times:× " +
    "divide:÷ frac12:½ frac14:¼ frac34:¾ sup1:¹ sup2:² sup3:³ micro:µ para:¶ sect:§ cent:¢ " +
    "pound:£ yen:¥ euro:€ curren:¤ iexcl:¡ iquest:¿ larr:← uarr:↑ rarr:→ darr:↓ harr:↔ " +
    "lArr:⇐ rArr:⇒ hArr:⇔ infin:∞ ne:≠ le:≤ ge:≥ asymp:≈ equiv:≡ sum:∑ prod:∏ radic:√ " +
    "part:∂ int:∫ nabla:∇ isin:∈ notin:∉ sub:⊂ sup:⊃ cup:∪ cap:∩ forall:∀ exist:∃ empty:∅ " +
    "and:∧ or:∨ not:¬ alpha:α beta:β gamma:γ delta:δ epsilon:ε theta:θ lambda:λ mu:μ pi:π " +
    "sigma:σ tau:τ phi:φ omega:ω Delta:Δ Sigma:Σ Omega:Ω Pi:Π hearts:♥ spades:♠ clubs:♣ " +
    "diams:♦ star:☆ starf:★ check:✓ cross:✗ dagger:† Dagger:‡ permil:‰ prime:′ ensp:\u2002 " +
    "emsp:\u2003 thinsp:\u2009 zwj:\u200d zwnj:\u200c aacute:á eacute:é iacute:í oacute:ó " +
    "uacute:ú ntilde:ñ ccedil:ç auml:ä ouml:ö uuml:ü colon:: lpar:( rpar:) num:# ast:* " +
    "lowbar:_ lbrack:[ rbrack:] grave:` excl:! quest:? period:. comma:, semi:; sol:/"
  )
    .split(" ")
    .map((entry) => [entry.slice(0, entry.indexOf(":")), entry.slice(entry.indexOf(":") + 1)]),
);

const ENTITY = /&(?:#[xX]([0-9a-fA-F]{1,6})|#(\d{1,7})|([a-zA-Z][a-zA-Z0-9]{1,31}));/y;

function fromCode(code) {
  const invalid = code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff);
  return invalid ? "\ufffd" : String.fromCodePoint(code);
}

/** Entitas yang dimulai di `index`: `{ value, end }`, atau null. */
export function entityAt(text, index) {
  ENTITY.lastIndex = index;
  const match = ENTITY.exec(text);
  if (!match) return null;
  const [whole, hex, decimal, name] = match;
  let value = NAMED.get(name);
  if (hex) value = fromCode(parseInt(hex, 16));
  if (decimal) value = fromCode(Number(decimal));
  return value === undefined ? null : { value, end: index + whole.length };
}

export const PUNCTUATION = /[!-/:-@[-`{-~]/;

export function unescapeText(text) {
  if (!/[\\&]/.test(text)) return text;
  let result = "";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const entity = char === "&" ? entityAt(text, index) : null;
    if (char === "\\" && PUNCTUATION.test(text[index + 1] ?? "")) {
      index += 1;
      result += text[index];
    } else if (entity) {
      result += entity.value;
      index = entity.end - 1;
    } else {
      result += char;
    }
  }
  return result;
}

const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "\0": "\ufffd" };

export function escapeHtml(text) {
  // eslint-disable-next-line no-control-regex
  return text.replace(/[&<>"\u0000]/g, (char) => ESCAPES[char]);
}
