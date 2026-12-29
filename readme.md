# stringify-clank

Serialize JavaScript values as compact Clank notation for prompts and tool output.

```ts
import stringifyClank from 'stringify-clank'

stringifyClank({name: 'Clank', age: 5, pets: ['Rex', 'Mr. Whiskers']})
// name Clank age 5 pets [ Rex "Mr. Whiskers"]

stringifyClank([{id: '123'}, {id: 123}])
// {{ id : "123" 123}}
```

The exported `Clankable` type accepts strings, numbers, booleans, `null`, `undefined`, arrays, plain objects and maps with string keys. Inputs must be acyclic.

By default (`explicit: 'auto'`), top-level objects and maps omit their braces unless they’re empty. This keeps empty ones visible as `{}`. Set `explicit` to `true` to always include the outer braces or `false` to always omit them. Nested objects and maps keep their braces in all three modes.

```ts
stringifyClank({}) // '{}'
stringifyClank({}, {explicit: false}) // ''
stringifyClank({name: 'Clank'}) // 'name Clank'
stringifyClank({name: 'Clank'}, {explicit: true}) // '{ name Clank}'
```

Objects follow `Object.entries` order. Use a `Map` to preserve insertion order for integer-like keys.

## Spacing

Empty containers use `[]` and `{}`. Numbers and quoted strings sit directly against the opening delimiter, including quoted object keys and table headers. Bare words keep their leading space.

```text
points [[1 2][3 4]]
names ["Bob Doe" "Alice Doe"]
pets [ Rex Fluffy]
contact {"first name" Alice}
```

## Tables

By default, arrays of objects or maps use a table when it saves UTF-8 bytes. The column names appear once before `:`, followed by each row’s values in column order.

```ts
const users = [{name: 'Alice', age: 25}, {age: 30, name: 'Bob'}]

stringifyClank({users})
// users {{ name age : Alice 25 Bob 30}}

stringifyClank({users}, {tables: 'cautious'})
// users [{ name Alice age 25}{ age 30 name Bob}]

stringifyClank([{a: 1}, {b: 2}], {tableThreshold: 2})
// {{ a b : 1 undefined undefined 2}}
```

If every value in the first column is a number, each row starts on a new line. A missing value or a string such as `"123"` keeps the rows space-separated. Other columns can contain any Clank value.

```text
users {{ id name :
1 Alice
2 Bob}}
```

Pass an optional `Options` object as the second argument. Each nested array is evaluated independently.

- `tables: true` (default) collects columns in first-seen order and aligns each row by key. Missing cells become `undefined`, indistinguishable from explicit `undefined` values.
- `tables: 'cautious'` requires exactly the same keys in exactly the same order in every row.
- `tables: false` always uses ordinary arrays.
- `tableThreshold: 'bytes'` (default) compares both representations and keeps the ordinary array on ties. A number instead sets the minimum row count, even if the table is larger. For example, `1` enables single-row tables.

Empty arrays, arrays without any columns and arrays containing non-row elements keep ordinary array syntax. A column named `:` is quoted to distinguish it from the separator.

## Strings

Keys and string values use the first form that works:

1. Bare when unambiguous: `hello`, `it's`, `007`.
2. Double quotes when the text contains no `"`: `"hello world"`, `"it's me"`, `"123"`.
3. Single quotes when the text contains `"` but no `'`: `'say "hello"'`.
4. A [safe-fence](https://www.npmjs.com/package/safe-fence) block when both quotes occur and the text can’t stay bare.

All forms are literal. Nothing is escaped or trimmed, including backslashes, tabs and line breaks. Fences add one newline on each side of the text. Adjacent pairs stay on the delimiter lines:

````text
id 1 message ```
it's "here"
``` active true
````

If the content already contains a fence at the start of a line, `safe-fence` can switch to tildes or choose a longer delimiter.

`needsQuoting(text)` returns `true` when the bare token would be ambiguous. `quoteString(text)` skips the bare form and always adds quotes or a fence.

## Embedded runtime

`stringifyClankRuntimeSource` is a JavaScript snippet that declares `stringifyClank` without imports. Include it once in a generated script that runs where the package isn’t installed.

```ts
import {stringifyClankRuntimeSource} from 'stringify-clank'

const script = `${stringifyClankRuntimeSource}
console.log(stringifyClank({platform: process.platform}))`
```
