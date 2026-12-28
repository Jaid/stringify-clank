export type Clankable = ReadonlyArray<Clankable> | ReadonlyMap<string, Clankable> | {readonly [key: string]: Clankable} | boolean | number | string | null | undefined

// The embedded runtime gets only this function’s source, not its enclosing scope.
function makeClankStringifier() {
  const specialWords = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity', '-Infinity'])
  const numberPattern = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/iu
  const delimiterPattern = /^["'[\]{}]|[\]}]$|\s/u
  function needsQuoting(value: string) {
    return value === '' || specialWords.has(value) || numberPattern.test(value) || delimiterPattern.test(value)
  }
  function formatString(value: string, quote = needsQuoting(value)) {
    if (!quote) {
      return value
    }
    return value.includes("'") ? JSON.stringify(value) : `'${value}'`
  }
  function stringifyArray(values: ReadonlyArray<Clankable>) {
    let items = ''
    for (const item of values) {
      if (item === null || typeof item !== 'object') {
        items += ' '
      }
      items += stringify(item)
    }
    return `[${items || ' '}]`
  }
  function stringifyPairs(entries: Iterable<[string, Clankable]>) {
    const pairs: Array<string> = []
    for (const [key, item] of entries) {
      pairs.push(`${formatString(key)} ${stringify(item)}`)
    }
    return pairs.join(' ')
  }
  function stringify(value: Clankable, topLevel = false): string {
    if (typeof value === 'string') {
      return formatString(value)
    }
    if (value === null || typeof value !== 'object') {
      return String(value)
    }
    if (Array.isArray(value)) {
      return stringifyArray(value)
    }
    const content = stringifyPairs(value instanceof Map ? value : Object.entries(value))
    return topLevel ? content : `{ ${content}}`
  }
  return {
    needsQuoting,
    quoteString: (value: string) => formatString(value, true),
    stringifyClank: (value: Clankable) => stringify(value, true),
  }
}
const {needsQuoting, quoteString, stringifyClank} = makeClankStringifier()

export {needsQuoting, quoteString}

export const stringifyClankRuntimeSource = `const {stringifyClank} = (${String(makeClankStringifier)})();`

export default stringifyClank
