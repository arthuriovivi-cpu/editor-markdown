// Tabel bahasa untuk pewarna kode: kata kunci dan pola tiap keluarga bahasa.

const words = (text) => new Set(text.split(" "));

// Pola string berhenti di akhir baris kalau tanda penutupnya belum ada.
export const DOUBLE = String.raw`"[^"\\\n]*(?:\\.[^"\\\n]*)*"?`;
export const SINGLE = String.raw`'[^'\\\n]*(?:\\.[^'\\\n]*)*'?`;
const CHAR = String.raw`'(?:\\[^'\n]{1,10}|[^'\\\n])'`;
const TRIPLE = String.raw`"""(?:\\[^]|(?!""")[^\\])*(?:""")?`;
const TRIPLE_SINGLE = String.raw`'''(?:\\[^]|(?!''')[^\\])*(?:''')?`;
// `(?![^])` berarti akhir teks; `$` di sini berarti akhir baris.
export const BLOCK_COMMENT = String.raw`/\*[^]*?(?:\*/|(?![^]))`;
const SLASH_COMMENT = String.raw`//.*`;
const HASH_COMMENT = String.raw`#.*`;
const SPACED_HASH = String.raw`(?<![^\s;(])#.*`;
export const NUMBER = String.raw`(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\w*`;
const WORD = String.raw`[\p{L}_$][\p{L}\p{N}_$]*`;

const C_COMMENTS = [
  ["comment", SLASH_COMMENT],
  ["comment", BLOCK_COMMENT],
];
const NESTED_COMMENTS = [
  ["comment", SLASH_COMMENT],
  ["nested", String.raw`/\*`],
];
const C_STRINGS = [
  ["string", DOUBLE],
  ["string", CHAR],
];

/** Susun aturan umum: komentar, string, tambahan khusus, lalu angka dan kata. */
function code(comments, strings, keywords, options = {}) {
  const extra = options.extra ?? [];
  const rules = [...comments, ...strings, ...extra, ["number", NUMBER], ["word", WORD]];
  return {
    rules,
    keywords: words(keywords),
    constants: words(options.constants ?? "true false null"),
    types: words(options.types ?? ""),
    capitals: options.capitals ?? true,
    caseless: options.caseless ?? false,
    keys: options.keys ?? false,
  };
}

const JS_KEYWORDS =
  "as async await break case catch class const continue debugger default delete do else export " +
  "extends finally for from function get if import in instanceof let new of return set static " +
  "super switch this throw try typeof var void while with yield";
const JS_OPTIONS = {
  constants: "true false null undefined NaN Infinity",
  extra: [
    ["template", "`"],
    ["regex", "/"],
  ],
  keys: true,
};
const JS_STRINGS = [
  ["string", DOUBLE],
  ["string", SINGLE],
];

const javascript = code(C_COMMENTS, JS_STRINGS, JS_KEYWORDS, JS_OPTIONS);

const typescript = code(
  C_COMMENTS,
  JS_STRINGS,
  `${JS_KEYWORDS} abstract declare enum implements interface is keyof namespace private ` +
    "protected public readonly satisfies type override",
  { ...JS_OPTIONS, types: "string number boolean object symbol bigint any unknown never" },
);

const python = code(
  [["comment", HASH_COMMENT]],
  [
    ["string", `(?:\\b[rRbBfFuU]{1,2})?(?:${TRIPLE}|${TRIPLE_SINGLE}|${DOUBLE}|${SINGLE})`],
    ["function", String.raw`@[\w.]+`],
  ],
  "and as assert async await break case class continue def del elif else except finally for " +
    "from global if import in is lambda match nonlocal not or pass raise return try while with yield",
  { constants: "True False None self", types: "int float str bool list dict set tuple bytes" },
);

const java = code(
  C_COMMENTS,
  [["string", TRIPLE], ...C_STRINGS, ["function", String.raw`@\w+`]],
  "abstract assert break case catch class continue default do else enum extends final finally " +
    "for if implements import instanceof interface native new package private protected public " +
    "record return static super switch synchronized this throw throws transient try var " +
    "volatile while yield",
  { types: "boolean byte char double float int long short void" },
);

const kotlin = code(
  NESTED_COMMENTS,
  [["string", TRIPLE], ...C_STRINGS, ["function", String.raw`@\w+`]],
  "abstract as break by catch class companion const continue data do else enum final finally for " +
    "fun if import in init inline interface internal is lateinit object open operator out " +
    "override package private protected public return sealed super suspend this throw try " +
    "typealias val var when where while",
);

const C_KEYWORDS =
  "auto break case const continue default do else enum extern for goto if inline register " +
  "restrict return sizeof static struct switch typedef union volatile while";
const C_TYPES = "bool char double float int long short signed unsigned void size_t";
const DIRECTIVE = ["keyword", String.raw`(?<![^\n \t])#[ \t]*[a-z]+`];

const c = code(C_COMMENTS, C_STRINGS, C_KEYWORDS, {
  types: C_TYPES,
  constants: "true false NULL",
  extra: [DIRECTIVE],
});

const cpp = code(
  C_COMMENTS,
  C_STRINGS,
  `${C_KEYWORDS} alignas catch class concept constexpr consteval co_await co_return co_yield ` +
    "decltype delete explicit final friend mutable namespace new noexcept operator override " +
    "private protected public requires static_cast template this throw try typename using virtual",
  { types: C_TYPES, constants: "true false NULL nullptr", extra: [DIRECTIVE] },
);

const csharp = code(
  C_COMMENTS,
  [["string", String.raw`[$]?@[$]?"(?:[^"]|"")*"?`], ["string", TRIPLE], ...C_STRINGS],
  "abstract as async await base break case catch class const continue default delegate do else " +
    "enum event explicit extern finally fixed for foreach get if implicit in interface internal " +
    "is lock namespace new operator out override params private protected public readonly record " +
    "ref return sealed set sizeof static struct switch this throw try typeof using var virtual " +
    "volatile while yield",
  { types: "bool byte char decimal double float int long object short string uint void" },
);

const php = code(
  [...C_COMMENTS, ["comment", HASH_COMMENT]],
  [
    ["string", DOUBLE],
    ["string", SINGLE],
    ["property", String.raw`\$\w+`],
    ["keyword", String.raw`<\?php|<\?=|\?>`],
  ],
  "abstract and array as break case catch class clone const continue declare default do echo " +
    "else elseif enum extends final finally fn for foreach function global if implements " +
    "include instanceof interface match namespace new or print private protected public " +
    "readonly require require_once return static switch throw trait try use while yield",
  { caseless: true, types: "bool float int string void mixed" },
);

const go = code(
  C_COMMENTS,
  [...C_STRINGS, ["string", "`[^`]*`?"]],
  "break case chan const continue default defer else fallthrough for func go goto if import " +
    "interface map package range return select struct switch type var",
  {
    constants: "true false nil iota",
    types: "bool byte error float32 float64 int int32 int64 rune string uint uint8 any",
  },
);

const rust = code(
  NESTED_COMMENTS,
  [
    ["string", String.raw`\bb?r#"[^]*?(?:"#|(?![^]))|\bb?r"[^"]*"?`],
    ["string", DOUBLE],
    ["string", CHAR],
  ],
  "as async await break const continue crate dyn else enum extern fn for if impl in let loop " +
    "match mod move mut pub ref return self static struct super trait type unsafe use where while",
  { types: "bool char f32 f64 i8 i16 i32 i64 isize str u8 u16 u32 u64 usize" },
);

const swift = code(
  NESTED_COMMENTS,
  [
    ["string", TRIPLE],
    ["string", DOUBLE],
  ],
  "actor as async await break case catch class continue default defer do else enum extension " +
    "fileprivate final for func guard if import in init inout internal is let mutating open " +
    "override private protocol public repeat return self static struct subscript super switch " +
    "throw throws try typealias var where while",
  { constants: "true false nil" },
);

const dart = code(
  NESTED_COMMENTS,
  [["string", TRIPLE], ["string", TRIPLE_SINGLE], ...JS_STRINGS, ["function", String.raw`@\w+`]],
  "abstract as assert async await break case catch class const continue covariant default " +
    "deferred do else enum export extends extension external factory final finally for get if " +
    "implements import in is late library mixin new operator part required rethrow return set " +
    "static super switch sync this throw try typedef var while with yield",
  { types: "bool double dynamic int num void" },
);

const gdscript = code(
  [["comment", HASH_COMMENT]],
  [["string", TRIPLE], ...JS_STRINGS, ["function", String.raw`@\w+`]],
  "and as assert await break breakpoint class class_name const continue elif else enum extends " +
    "for func if in is match not or pass return signal static super var void while yield",
  { constants: "true false null self PI TAU INF NAN", types: "bool float int" },
);

const sql = code(
  [
    ["comment", "--.*"],
    ["comment", BLOCK_COMMENT],
  ],
  [
    ["string", "'[^'\\n]*(?:''[^'\\n]*)*'?"],
    ["property", '"[^"\\n]*"?'],
  ],
  "add all alter and as asc begin between by case check column commit constraint create cross " +
    "database default delete desc distinct drop else end exists foreign from full function " +
    "group having if in index inner insert into is join key left like limit not offset on or " +
    "order outer primary procedure references returning right rollback select set table then " +
    "trigger union unique update values view when where with",
  {
    caseless: true,
    capitals: false,
    types:
      "bigint boolean char date decimal float int integer numeric real serial text time " +
      "timestamp uuid varchar",
  },
);

const bash = code(
  [["comment", SPACED_HASH]],
  [
    ["string", DOUBLE],
    ["string", "'[^'\\n]*'?"],
    ["property", String.raw`\$(?:\{[^}\n]*\}?|[\w@#?*!$-])`],
  ],
  "case cd do done elif else esac exit export fi for function if in local read return select " +
    "set shift source then trap until while echo",
  { constants: "true false", capitals: false },
);

const powershell = code(
  [
    ["comment", String.raw`<#[^]*?(?:#>|(?![^]))`],
    ["comment", HASH_COMMENT],
  ],
  [
    ["string", '"[^"`\\n]*(?:`.[^"`\\n]*)*"?'],
    ["string", "'[^'\\n]*'?"],
    ["property", String.raw`\$[\w:]+`],
    ["function", String.raw`\b[A-Za-z]+-[A-Za-z]+\b`],
  ],
  "begin break catch class continue do else elseif end enum filter finally for foreach " +
    "function if in param process return switch throw trap try until using while",
  { caseless: true, capitals: false, constants: "true false null" },
);

const json = code(C_COMMENTS, [["key", DOUBLE]], "", { capitals: false });

const yaml = {
  rules: [
    ["comment", SPACED_HASH],
    ["property", String.raw`^[ \t]*(?:- )?[\w$][\w .$/-]*(?=:(?:\s|$))`],
    ["string", DOUBLE],
    ["string", String.raw`(?<![\w])${SINGLE}`],
    ["constant", String.raw`\b(?:true|false|null|yes|no|on|off)\b(?=[ \t]*(?:#|$))`],
    ["number", String.raw`(?<![\w.-])-?\d+(?:\.\d+)?(?![\w.-])`],
    ["keyword", String.raw`^(?:---|\.\.\.)$|(?<=[:-] )[&*][\w-]+`],
  ],
};

const toml = {
  rules: [
    ["comment", String.raw`(?<![^\s])[#;].*`],
    ["type", String.raw`^[ \t]*\[\[?[^\]\n]*\]?\]`],
    ["property", String.raw`^[ \t]*[\w."'-]+(?=[ \t]*=)`],
    ["string", `${TRIPLE}|${TRIPLE_SINGLE}|${DOUBLE}|${SINGLE}`],
    ["constant", String.raw`\b(?:true|false)\b`],
    ["number", String.raw`(?<![\w.])[+-]?\d[\d_.:TZ+-]*`],
  ],
};

const markdown = {
  rules: [
    ["string", String.raw`^(?:\x60{3}|~~~)[^]*?(?:^(?:\x60{3}|~~~)|(?![^]))`],
    ["keyword", String.raw`^#{1,6}(?:[ \t].*)?$`],
    ["comment", String.raw`^>.*`],
    ["constant", String.raw`^[ \t]*(?:[-+*]|\d+\.)(?=[ \t])`],
    ["string", "`[^`\\n]*`"],
    ["type", String.raw`\*\*[^*\n]+\*\*|(?<!\w)_[^_\n]+_(?!\w)|\*[^*\n]+\*`],
    ["function", String.raw`!?\[[^[\]\n]*\]\([^()\n]*\)`],
  ],
};

const diff = {
  rules: [
    ["comment", String.raw`^(?:diff |index |\+\+\+|---).*`],
    ["keyword", String.raw`^@@.*`],
    ["inserted", String.raw`^\+.*`],
    ["deleted", String.raw`^-.*`],
  ],
};

const css = {
  rules: [
    ["comment", BLOCK_COMMENT],
    ["comment", String.raw`(?<![:\w("'])//.*`],
    ["string", DOUBLE],
    ["string", SINGLE],
    ["keyword", String.raw`@[\w-]+|!important\b`],
    ["property", String.raw`(?:^|(?<=[{;]))[ \t]*[\w-]+(?=[ \t]*:[^{}\n]*?(?:;|\}|$))`],
    ["number", String.raw`#[\da-fA-F]{3,8}\b|(?<![\w.-])-?(?:\d*\.)?\d+(?:%|[a-z]+\b)?`],
    ["function", String.raw`(?<![\w-])[\w-]+(?=\()`],
    ["tag", String.raw`(?<![\w-])[.#]?-?[A-Za-z_][\w-]*(?=[^{};\n]*\{)`],
  ],
};

const html = { markup: true };

const entry = (id, label, table, aliases = "") => ({
  id,
  label,
  aliases: aliases ? aliases.split(" ") : [],
  table,
});

export const DEFINITIONS = [
  entry("bash", "Bash", bash, "sh shell zsh"),
  entry("c", "C", c, "h"),
  entry("cpp", "C++", cpp, "c++ cc hpp"),
  entry("csharp", "C#", csharp, "c# cs"),
  entry("css", "CSS", css, "scss"),
  entry("dart", "Dart", dart),
  entry("diff", "Diff", diff, "patch"),
  entry("gdscript", "GDScript", gdscript, "gd"),
  entry("go", "Go", go, "golang"),
  entry("html", "HTML", html, "xml svg vue htm"),
  entry("java", "Java", java),
  entry("javascript", "JavaScript", javascript, "js jsx mjs cjs node"),
  entry("json", "JSON", json, "jsonc"),
  entry("kotlin", "Kotlin", kotlin, "kt"),
  entry("markdown", "Markdown", markdown, "md"),
  entry("php", "PHP", php),
  entry("powershell", "PowerShell", powershell, "ps1 pwsh"),
  entry("python", "Python", python, "py"),
  entry("rust", "Rust", rust, "rs"),
  entry("sql", "SQL", sql, "mysql postgresql postgres sqlite"),
  entry("swift", "Swift", swift),
  entry("toml", "TOML", toml, "ini"),
  entry("typescript", "TypeScript", typescript, "ts tsx"),
  entry("yaml", "YAML", yaml, "yml"),
];
