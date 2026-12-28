import type {Clankable} from '../src/main.ts'

import {expect, onTestFinished, test} from 'bun:test'

import stringifyClank, {needsQuoting, quoteString} from '../src/main.ts'

test('omits outer braces and preserves map order even for numeric keys', () => {
  const data = new Map<string, Clankable>([
    ['10', {name: 'Rex'}],
    ['2', new Map([['pet name', 'Fluffy Jr.']])],
  ])
  expect(stringifyClank(data)).toBe("'10' { name Rex} '2' { 'pet name' 'Fluffy Jr.'}")
})
test('packs adjacent containers and separates scalar array items', () => {
  const pets = [{name: 'Rex'}, {name: 'Whiskers'}, ['dog', 'cat'], null, 2] as const
  expect(stringifyClank({pets})).toBe('pets [{ name Rex}{ name Whiskers}[ dog cat] null 2]')
})
test('keeps empty containers visible below the root', () => {
  expect(stringifyClank({})).toBe('')
  expect(stringifyClank([{}, new Map, []])).toBe('[{ }{ }[ ]]')
})
test('distinguishes scalar values from strings with the same spelling', () => {
  const values = [true, false, null, undefined, Number.NaN, Infinity, -Infinity, -12.5]
  for (const value of values) {
    const text = String(value)
    expect(stringifyClank(value)).toBe(text)
    expect(stringifyClank(text)).toBe(`'${text}'`)
  }
})
test('quotes numeric syntax, not identifiers that merely contain digits', () => {
  expect(stringifyClank(['-1.5E+3', '1e-8', '007', 'v2'])).toBe("[ '-1.5E+3' '1e-8' 007 v2]")
})
test('protects token boundaries in both keys and values', () => {
  for (const token of ['', "'key'", '"value"', '[start', '{start', ']start', '}start', 'end]', 'end}', 'two\u{A0}words']) {
    const quoted = quoteString(token)
    expect(stringifyClank({[token]: token})).toBe(`${quoted} ${quoted}`)
  }
})
test('uses literal single quotes when possible and escapes double-quoted text', () => {
  expect(needsQuoting("it's")).toBe(false)
  expect(quoteString('C:\\temp')).toBe("'C:\\temp'")
  const text = 'it\'s "here"\tC:\\temp\r\n\f'
  expect(JSON.parse(quoteString(text))).toBe(text)
})
test('the embedded runtime works in isolation after minification', async () => {
  const {outputs: [bundle]} = await Bun.build({
    entrypoints: [`${import.meta.dir}/../src/main.ts`],
    minify: true,
    target: 'bun',
  })
  if (!bundle) {
    throw new Error('Bun produced no bundle.')
  }
  const url = URL.createObjectURL(bundle)
  onTestFinished(() => URL.revokeObjectURL(url))
  const {stringifyClankRuntimeSource} = await import(url) as typeof import('../src/main.ts')
  const run = new Function('data', `${stringifyClankRuntimeSource}\nreturn stringifyClank(data)`) as typeof stringifyClank
  const data = {pets: [new Map([['first name', "it's Clank"]]), 'false', 3]}
  expect(run(data)).toBe(stringifyClank(data))
})
