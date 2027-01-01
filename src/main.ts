import getFence from 'safe-fence'

export type Clankable = ReadonlyArray<Clankable> | Row | boolean | number | string | null | undefined
export type Options = {
  /**
   * Wrap top-level objects and maps in braces. In 'auto' mode, wrap only empty ones.
   * @default 'auto'
   */
  explicit?: 'auto' | boolean
  /**
   * Align records by column, require identical ordered keys with 'cautious' or disable tables with false.
   * @default true
   */
  tables?: 'cautious' | boolean
  /**
   * Minimum row count, or 'bytes' to use a table only when it saves UTF-8 bytes.
   * @default 'bytes'
   */
  tableThreshold?: 'bytes' | number
}

type RenderedRow = ReadonlyMap<string, string>
type Row = ReadonlyMap<string, Clankable> | {readonly [key: string]: Clankable}

// The embedded runtime includes only this factory and the fence picker, not their module scopes.
function makeClankStringifier(pickFence: typeof getFence) {
  const fenceOptions = {
    // Pass this explicitly because safe-fence’s default list lives at module scope.
    fallbacks: ['~'],
    maximum: Number.MAX_SAFE_INTEGER,
  }
  const specialWords = new Set(['true', 'false', 'null', 'undefined'])
  const numberPattern = /^(?:NaN|-?Infinity|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?)$/u
  // Digits and opening brackets can directly follow a closing bracket, so text like a]2 or a}{b would be ambiguous.
  const delimiterPattern = /^["'[\]{}]|[\]}](?:[\d[{]|$)|\s/u
  // Bare text can end with a quote but never start with one, so the start tells whether a delimiter closes the text.
  const delimitedPattern = /^["'[{]/u
  const touchingPattern = /^[\d[{]/u
  function needsQuoting(value: string) {
    return value === '' || specialWords.has(value) || numberPattern.test(value) || delimiterPattern.test(value)
  }
  function quoteString(value: string) {
    if (!value.includes('"')) {
      return `"${value}"`
    }
    if (!value.includes("'")) {
      return `'${value}'`
    }
    const fence = pickFence(value, fenceOptions)
    return `${fence}\n${value}\n${fence}`
  }
  function formatString(value: string) {
    return needsQuoting(value) ? quoteString(value) : value
  }
  function openingSpace(text: string) {
    return text === '' || /^[\d"']/u.test(text) || numberPattern.test(text) ? '' : ' '
  }
  // Modern tokenizers merge adjacent delimiters like ][ but never a space into a following digit, so a space would usually cost an extra token.
  function separatingSpace(previous: string, next: string) {
    return delimitedPattern.test(previous) && touchingPattern.test(next) ? '' : ' '
  }
  function joinTexts(texts: ReadonlyArray<string>) {
    return texts.map((text, index) => (index ? separatingSpace(texts[index - 1]!, text) + text : text)).join('')
  }
  const isArray: (value: Clankable) => value is ReadonlyArray<Clankable> = Array.isArray
  function *stringifyEntries(value: Row, options: Options): Generator<[string, string]> {
    const entries: Iterable<[string, Clankable]> = value instanceof Map ? value : Object.entries(value)
    for (const [key, item] of entries) {
      yield [key, stringify(item, options)]
    }
  }
  function formatObject(entries: Iterable<[string, string]>, explicit: Options['explicit'] = true) {
    const texts: Array<string> = []
    for (const [key, text] of entries) {
      texts.push(formatString(key), text)
    }
    const content = joinTexts(texts)
    const wrap = explicit === 'auto' ? texts.length === 0 : explicit
    return wrap ? `{${openingSpace(content)}${content}}` : content
  }
  function formatObjects(rows: ReadonlyArray<RenderedRow>) {
    return rows.map(row => formatObject(row)).join('')
  }
  function formatTable(rows: ReadonlyArray<RenderedRow>, columns: ReadonlyArray<string>) {
    const header = joinTexts(columns.map(key => (key === ':' ? quoteString(key) : formatString(key))))
    const cells = rows.flatMap(row => columns.map(key => row.get(key) ?? 'undefined'))
    return `{{${openingSpace(header)}${header} : ${joinTexts(cells)}}}`
  }
  const encoder = new TextEncoder
  function formatRows(rows: ReadonlyArray<RenderedRow>, cautious: boolean, compareBytes: boolean) {
    const keys = new Set<string>
    let cellCount = 0
    for (const row of rows) {
      cellCount += row.size
      for (const key of row.keys()) {
        keys.add(key)
      }
    }
    const columns = [...keys]
    const matchesColumns = (row: RenderedRow) => row.size === columns.length && row.keys().every((key, index) => key === columns[index])
    if (!columns.length || cautious && !rows.every(matchesColumns)) {
      return `[${formatObjects(rows)}]`
    }
    if (!compareBytes) {
      return formatTable(rows, columns)
    }
    const array = `[${formatObjects(rows)}]`
    const arrayBytes = encoder.encode(array).byteLength
    // Missing cells alone can make a sparse table larger than the array.
    const missing = rows.length * columns.length - cellCount
    if (missing * ' undefined'.length >= arrayBytes) {
      return array
    }
    const table = formatTable(rows, columns)
    return encoder.encode(table).byteLength < arrayBytes ? table : array
  }
  function stringifyArray(values: ReadonlyArray<Clankable>, options: Options): string {
    const {tables = true, tableThreshold = 'bytes'} = options
    const compareBytes = tableThreshold === 'bytes'
    const tryTable = tables && values.length > 0 && (compareBytes || values.length >= tableThreshold)
    let rows: Array<RenderedRow> | undefined = tryTable ? [] : undefined
    let items = ''
    let previous = ''
    for (const item of values) {
      if (rows) {
        if (item !== null && typeof item === 'object' && !isArray(item)) {
          // Both representations share the same serialized cells, including nested tables.
          rows.push(new Map(stringifyEntries(item, options)))
          continue
        }
        items = formatObjects(rows)
        previous = items
        rows = undefined
      }
      const text = stringify(item, options)
      if (item === null || typeof item !== 'object') {
        items += previous ? separatingSpace(previous, text) : openingSpace(text)
      }
      items += text
      previous = text
    }
    return rows ? formatRows(rows, tables === 'cautious', compareBytes) : `[${items}]`
  }
  function stringify(value: Clankable, options: Options, topLevel = false): string {
    if (typeof value === 'string') {
      return formatString(value)
    }
    if (value === null || typeof value !== 'object') {
      return String(value)
    }
    if (isArray(value)) {
      return stringifyArray(value, options)
    }
    const explicit = topLevel ? options.explicit ?? 'auto' : true
    return formatObject(stringifyEntries(value, options), explicit)
  }
  return {
    needsQuoting,
    quoteString,
    stringifyClank: (value: Clankable, options: Options = {}) => stringify(value, options, true),
  }
}
const {needsQuoting, quoteString, stringifyClank} = makeClankStringifier(getFence)

export {needsQuoting, quoteString}

export const stringifyClankRuntimeSource = `const {stringifyClank} = (${String(makeClankStringifier)})(${String(getFence)});`

export default stringifyClank
