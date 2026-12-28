# stringify-clank

Serialize JavaScript values as compact Clank notation for prompts and tool output.

```ts
import stringifyClank from 'stringify-clank'

stringifyClank({name: 'Clank', age: 5, pets: ['Rex', 'Mr. Whiskers']})
// name Clank age 5 pets [ Rex 'Mr. Whiskers']

stringifyClank([{id: '123'}, {id: 123}])
// [{ id '123'}{ id 123}]
```

The exported `Clankable` type accepts strings, numbers, booleans, `null`, `undefined`, arrays, plain objects and maps with string keys. Inputs must be acyclic.

Top-level objects and maps omit their outer braces, so an empty one produces an empty string. Objects follow `Object.entries` order. Use a `Map` to preserve insertion order for integer-like keys.

## Strings

`needsQuoting(text)` checks whether a key or value would be ambiguous as a bare token. For example, `true` is a boolean, while `'true'` is a string. `quoteString(text)` always adds quotes. Single-quoted strings are literal. Strings that contain an apostrophe use JSON escaping when quoted.

## Embedded runtime

`stringifyClankRuntimeSource` is a JavaScript snippet that declares `stringifyClank` without imports. Include it once in a generated script that runs where the package isn’t installed.

```ts
import {stringifyClankRuntimeSource} from 'stringify-clank'

const script = `${stringifyClankRuntimeSource}
console.log(stringifyClank({platform: process.platform}))`
```
