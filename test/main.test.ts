import type {Clankable, Options} from '../src/main.ts'

import {expect, onTestFinished, test} from 'bun:test'

import stringifyClank, {needsQuoting, quoteString, stringifyClankRuntimeSource} from '../src/main.ts'

test('omits outer braces and preserves map order even for numeric keys', () => {
  const data = new Map<string, Clankable>([
    ['10', {name: 'Rex'}],
    ['2', new Map([['pet name', 'Fluffy Jr.']])],
  ])
  expect(stringifyClank(data)).toBe('"10"{ name Rex} "2"{"pet name" "Fluffy Jr."}')
})
test('explicit wraps only top-level objects and maps', () => {
  const data = {pet: {name: 'Rex'}}
  const options = {explicit: true}
  expect(stringifyClank(data, {explicit: 'auto'})).toBe('pet { name Rex}')
  expect(stringifyClank(data, {explicit: false})).toBe('pet { name Rex}')
  expect(stringifyClank(data, options)).toBe('{ pet { name Rex}}')
  expect(stringifyClank(new Map(Object.entries(data)), options)).toBe('{ pet { name Rex}}')
  expect(stringifyClank([{id: 1}, {id: 2}], options)).toBe('{{ id : 1 2}}')
  expect(stringifyClank([1, 2], options)).toBe('[1 2]')
  expect(stringifyClank('hello', options)).toBe('hello')
})
test('packs adjacent containers and separates scalar array items', () => {
  const pets = [{name: 'Rex'}, {name: 'Whiskers'}, ['dog', 'cat'], null, 2] as const
  expect(stringifyClank({pets})).toBe('pets [{ name Rex}{ name Whiskers}[ dog cat] null 2]')
})
test('keeps empty objects and maps visible unless root braces are explicitly disabled', () => {
  for (const empty of [{}, new Map<string, Clankable>]) {
    expect(stringifyClank(empty)).toBe('{}')
    expect(stringifyClank(empty, {explicit: 'auto'})).toBe('{}')
    expect(stringifyClank(empty, {explicit: true})).toBe('{}')
    expect(stringifyClank(empty, {explicit: false})).toBe('')
    expect(stringifyClank({nested: empty}, {explicit: false})).toBe('nested {}')
  }
  expect(stringifyClank({
    data: [],
    nested: {},
  })).toBe('data [] nested {}')
  expect(stringifyClank([{}, new Map, []])).toBe('[{}{}[]]')
})
test('packs opening delimiters against numbers and quotes but not bare words', () => {
  expect(stringifyClank({points: [[1, 2], [-3.5, 4]]})).toBe('points [[1 2][-3.5 4]]')
  expect(stringifyClank(['Rex', 'Fluffy'])).toBe('[ Rex Fluffy]')
  expect(stringifyClank(['Bob Doe', 'Alice Doe'])).toBe('["Bob Doe" "Alice Doe"]')
  expect(stringifyClank(['say "hi"', 2])).toBe('[\'say "hi"\'2]')
  expect(stringifyClank({'first name': 'Alice'}, {explicit: true})).toBe('{"first name" Alice}')
  expect(stringifyClank([{'first name': 'Alice'}, {'first name': 'Bob'}])).toBe('{{"first name" : Alice Bob}}')
})
test('separates table rows with spaces regardless of the first column', () => {
  const users = [{
    id: 1,
    name: 'Alice',
  }, {
    id: 2,
    name: 'Bob',
  }]
  expect(stringifyClank({users})).toBe('users {{ id name : 1 Alice 2 Bob}}')
  expect(stringifyClank([{x: -0.5}, {x: 1e+21}], {tables: 'cautious'})).toBe('{{ x : -0.5 1e+21}}')
  expect(stringifyClank([{id: '123'}, {id: 456}])).toBe('{{ id : "123"456}}')
  expect(stringifyClank([{id: 1}, {}], {tableThreshold: 1})).toBe('{{ id : 1 undefined}}')
})
test('packs leading digits against closing brackets in arrays, objects and tables', () => {
  expect(stringifyClank([['dog', 'cat'], 2, 3, {name: 'Rex'}, 4.5])).toBe('[[ dog cat]2 3{ name Rex}4.5]')
  expect(stringifyClank([{}, 1, [], '007', [], '2026-12-29'])).toBe('[{}1[]007[]2026-12-29]')
  expect(stringifyClank({
    tags: ['a'],
    '2nd': {},
    '3rd': 3,
  })).toBe('tags [ a]2nd {}3rd 3')
  expect(stringifyClank([{
    id: 1,
    tags: ['red', 'green'],
  }, {
    id: 2,
    tags: ['blue'],
  }])).toBe('{{ id tags : 1 [ red green]2 [ blue]}}')
  expect(stringifyClank([{
    tags: ['red'],
    count: 1,
  }, {
    tags: ['blue'],
    count: 2,
  }])).toBe('{{ tags count : [ red]1 [ blue]2}}')
})
test('packs leading digits against closing quotes in arrays, objects and tables', () => {
  expect(stringifyClank(['two words', 2, 'say "hi"', '007'])).toBe('["two words"2 \'say "hi"\'007]')
  expect(stringifyClank({
    'user id': 5,
    name: 'Alice Doe',
    '2nd': '',
  })).toBe('"user id"5 name "Alice Doe"2nd ""')
  expect(stringifyClank([{
    id: 1,
    name: 'Alice Doe',
  }, {
    id: 2,
    name: 'Bob Doe',
  }])).toBe('{{ id name : 1 "Alice Doe"2 "Bob Doe"}}')
  expect(stringifyClank([{
    'user id': 1,
    '2nd': 2,
  }], {tableThreshold: 1})).toBe('{{"user id"2nd : 1 2}}')
})
test('packs containers against closing brackets and quotes in objects and tables', () => {
  expect(stringifyClank({
    'pet names': ['Rex'],
    '[owner]': {name: 'Alice'},
    tags: [],
  })).toBe('"pet names"[ Rex] "[owner]"{ name Alice} tags []')
  expect(stringifyClank([{
    from: [1, 2],
    to: [3, 4],
  }, {
    from: [5, 6],
    to: [7, 8],
  }])).toBe('{{ from to : [1 2][3 4][5 6][7 8]}}')
  expect(stringifyClank([{
    name: 'Alice Doe',
    tags: ['red'],
  }, {
    name: 'Bob',
    tags: ['blue'],
  }])).toBe('{{ name tags : "Alice Doe"[ red] Bob [ blue]}}')
})
test('packs strings with a leading digit against opening delimiters', () => {
  expect(stringifyClank(['007', 'v2'])).toBe('[007 v2]')
  expect(stringifyClank([['2026-12-29'], 'Rex', ['2nd']])).toBe('[[2026-12-29] Rex[2nd]]')
  expect(stringifyClank({'2nd': 'Rex'}, {explicit: true})).toBe('{2nd Rex}')
  expect(stringifyClank([{'2nd': 'Rex'}], {tableThreshold: 1})).toBe('{{2nd : Rex}}')
})
test('keeps the space after bare strings that end with a quote and after fences', () => {
  expect(stringifyClank(["dogs'", 2, '5"', 3])).toBe('[ dogs\' 2 5" 3]')
  expect(stringifyClank({"dogs'": 2})).toBe("dogs' 2")
  expect(stringifyClank({"dogs'": ['Rex']})).toBe("dogs' [ Rex]")
  const fenced = quoteString('it\'s "here"')
  expect(stringifyClank(['it\'s "here"', 2])).toBe(`[ ${fenced} 2]`)
})
test('keeps the space between closing delimiters and negative numbers, words and quotes', () => {
  expect(stringifyClank([[1], -2, [], Infinity, [], Number.NaN, [], 'Rex', [], '5', [], null])).toBe('[[1] -2[] Infinity[] NaN[] Rex[] "5"[] null]')
  expect(stringifyClank(['two words', -2, 'two words', 'Rex', 'two words', 'two words'])).toBe('["two words" -2 "two words" Rex "two words" "two words"]')
})
test('quotes strings that would look like a closing bracket followed by a digit or opening bracket', () => {
  for (const token of ['a]2', 'a}2', 'a]]2b', 'user[0]1', '${id}1', 'a}{b', 'grid[0][1].x', 'a]{b', 'a}[b']) {
    expect(needsQuoting(token)).toBe(true)
    expect(stringifyClank([token])).toBe(`["${token}"]`)
  }
  for (const token of ['user[0].name', 'a]b', 'a[2', 'a2']) {
    expect(needsQuoting(token)).toBe(false)
  }
  expect(stringifyClank([['a'], 2])).toBe('[[ a]2]')
  expect(stringifyClank([['a]2']])).toBe('[["a]2"]]')
  expect(stringifyClank([{a: 'Rex'}, {b: 'c'}], {tables: false})).toBe('[{ a Rex}{ b c}]')
  expect(stringifyClank([{
    a: 'Rex}{',
    b: 'c',
  }], {tables: false})).toBe('[{ a "Rex}{" b c}]')
})
test('distinguishes scalar values from strings with the same spelling', () => {
  const values = [true, false, null, undefined, Number.NaN, Infinity, -Infinity, -12.5]
  for (const value of values) {
    const text = String(value)
    expect(stringifyClank(value)).toBe(text)
    expect(stringifyClank(text)).toBe(`"${text}"`)
  }
})
test('quotes numeric syntax, not identifiers that merely contain digits', () => {
  expect(stringifyClank(['-1.5E+3', '1e-8', '007', 'v2'])).toBe('["-1.5E+3" "1e-8"007 v2]')
})
test('protects token boundaries in both keys and values', () => {
  for (const token of ['', "'key'", '"value"', '[start', '{start', ']start', '}start', 'end]', 'end}', 'two\u{A0}words']) {
    const quoted = quoteString(token)
    expect(stringifyClank({[token]: token})).toBe(`${quoted} ${quoted}`)
  }
})
test('keeps bare tokens first and adds literal quotes without escaping', () => {
  const bare = 'a\'b"c'
  expect(needsQuoting(bare)).toBe(false)
  expect(stringifyClank(bare)).toBe(bare)
  expect(quoteString(bare)).toBe(['```', bare, '```'].join('\n'))
  expect(quoteString('bare')).toBe('"bare"')
  expect(stringifyClank('')).toBe('""')
  expect(stringifyClank("it's me")).toBe('"it\'s me"')
  expect(stringifyClank('say "hello"')).toBe('\'say "hello"\'')
  for (const text of ['C:\\Program Files\\', 'a\tb\r\nc\f']) {
    expect(stringifyClank(text)).toBe(`"${text}"`)
    expect(stringifyClank(`"${text}"`)).toBe(`'"${text}"'`)
  }
})
test('fences conflicting quotes without moving adjacent keys or trimming the content', () => {
  const text = '\nit\'s "here"\tC:\\temp\r\n'
  const fenced = ['```', text, '```'].join('\n')
  expect(quoteString(text)).toBe(fenced)
  expect(stringifyClank({
    before: 1,
    key: text,
    after: 2,
  })).toBe(`before 1 key ${fenced} after 2`)
  expect(stringifyClank({[text]: [text]})).toBe(`${fenced} [ ${fenced}]`)
})
test('switches or extends fences around conflicting delimiters', () => {
  const cases = [
    ['  ```ts', '~~~'],
    ['```\n~~~', '````'],
    ['`````````\n~~~~~~~~~', '`'.repeat(10)],
  ] as const
  for (const [content, fence] of cases) {
    const text = `both ' and "\n${content}`
    expect(stringifyClank(text)).toBe(`${fence}\n${text}\n${fence}`)
  }
})
test('writes columns once and aligns reordered rows without changing the input', () => {
  const users = [{
    name: 'Alice',
    age: 25,
  }, {
    age: 30,
    name: 'Bob',
  }] as const
  expect(stringifyClank({users})).toBe('users {{ name age : Alice 25 Bob 30}}')
  const array = '[{ name Alice age 25}{ age 30 name Bob}]'
  expect(stringifyClank(users, {tables: 'cautious'})).toBe(array)
  expect(stringifyClank(users, {
    tables: false,
    tableThreshold: 1,
  })).toBe(array)
  expect(stringifyClank([{
    name: 'Alice',
    age: 25,
  }, {
    name: 'Bob',
    age: 30,
  }], {tables: 'cautious'})).toBe('{{ name age : Alice 25 Bob 30}}')
})
test('requires identical keys in cautious mode and fills missing columns in first-seen order otherwise', () => {
  const rows = [{
    a: 1,
    b: 2,
  }, {
    b: 3,
    c: 4,
  }, {}]
  expect(stringifyClank(rows, {tableThreshold: 2})).toBe('{{ a b c : 1 2 undefined undefined 3 4 undefined undefined undefined}}')
  expect(stringifyClank(rows, {
    tables: 'cautious',
    tableThreshold: 1,
  })).toBe('[{ a 1 b 2}{ b 3 c 4}{}]')
  expect(stringifyClank([{a: 1}, {b: 2}], {
    tables: 'cautious',
    tableThreshold: 1,
  })).toBe('[{ a 1}{ b 2}]')
})
test('numeric thresholds use the row count instead of comparing bytes', () => {
  const rows = [{name: 'Alice'}] as const
  expect(stringifyClank(rows)).toBe('[{ name Alice}]')
  expect(stringifyClank(rows, {tableThreshold: 1})).toBe('{{ name : Alice}}')
  expect(stringifyClank(rows, {
    tables: 'cautious',
    tableThreshold: 1,
  })).toBe('{{ name : Alice}}')
  expect(stringifyClank([rows[0], rows[0]], {tableThreshold: 3})).toBe('[{ name Alice}{ name Alice}]')
})
test('compares UTF-8 bytes and keeps the ordinary array on ties', () => {
  expect(stringifyClank([{
    a: 1,
    b: 2,
  }, {a: 3}])).toBe('[{ a 1 b 2}{ a 3}]')
  expect(stringifyClank([{
    itemCount: 1,
    b: 2,
  }, {itemCount: 3}], {tableThreshold: 'bytes'})).toBe('[{ itemCount 1 b 2}{ itemCount 3}]')
  expect(stringifyClank([{
    stückzahl: 1,
    b: 2,
  }, {stückzahl: 3}])).toBe('{{ stückzahl b : 1 2 3 undefined}}')
})
test('retains arrays without columns, sparse arrays and mixed items even with a zero threshold', () => {
  const options = {tableThreshold: 0}
  expect(stringifyClank([], options)).toBe('[]')
  expect(stringifyClank([{}, new Map], options)).toBe('[{}{}]')
  expect(stringifyClank([{a: 1}, {b: 2}, {c: 3}])).toBe('[{ a 1}{ b 2}{ c 3}]')
  expect(stringifyClank([{a: 1}, null, ['x']], options)).toBe('[{ a 1} null[ x]]')
  const sparse: Array<Clankable> = [{a: 1}]
  sparse.length = 2
  expect(stringifyClank(sparse, options)).toBe('[{ a 1} undefined]')
})
test('quotes table headers and cells and respects map order and own keys', () => {
  const rows = [new Map([['10', 'true'], ['2', 'two words'], [':', 'x'], ['toString', 'own']]), {'first name': 'Alice'}]
  expect(stringifyClank(rows, {tableThreshold: 1})).toBe('{{"10" "2" ":" toString "first name" : "true" "two words" x own undefined undefined undefined undefined undefined Alice}}')
})
test('applies table options recursively and evaluates each cell only once', () => {
  let reads = 0
  const rows = [{get users() {
    reads++
    return [{id: 1}, {id: 2}]
  }}, {users: [{id: 3}]}]
  expect(stringifyClank(rows)).toBe('{{ users : {{ id : 1 2}}[{ id 3}]}}')
  expect(reads).toBe(1)
  expect(stringifyClank(rows, {tableThreshold: 1})).toBe('{{ users : {{ id : 1 2}}{{ id : 3}}}}')
  expect(stringifyClank(rows, {tables: false})).toBe('[{ users [{ id 1}{ id 2}]}{ users [{ id 3}]}]')
})
test('the embedded runtime works in isolation before and after minification', async () => {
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
  const minified = await import(url) as typeof import('../src/main.ts')
  const data = {
    empty: [{}, []],
    points: [[1, 2], [3, 4]],
    ids: [{id: 1}, {id: 2}],
    tagged: [{
      id: 1,
      tags: ['red', 'a]2'],
    }, {
      id: 2,
      tags: ['blue'],
    }],
    labels: ['two words', 'single'],
    pets: [new Map([['first name', "it's Clank"]]), 'false', 3, 'say "hello"', 'it\'s "Clank"\n```'],
    users: [{
      name: 'Alice',
      age: 25,
    }, {
      age: 30,
      name: 'Bob',
    }],
    notes: [{text: 'it\'s "Clank"'}, {text: 'true'}],
  } as const
  const runtimes = [stringifyClankRuntimeSource, minified.stringifyClankRuntimeSource].map(source => new Function('data', 'options', `${source}\nreturn stringifyClank(data, options)`) as typeof stringifyClank)
  const modes: Array<Options> = [{}, {explicit: 'auto'}, {explicit: false}, {explicit: true}, {tables: 'cautious'}, {tables: false}, {tableThreshold: 3}]
  for (const options of modes) {
    const expected = stringifyClank(data, options)
    expect(minified.default(data, options)).toBe(expected)
    for (const run of runtimes) {
      expect(run(data, options)).toBe(expected)
      expect(run({}, options)).toBe(stringifyClank({}, options))
    }
  }
})
