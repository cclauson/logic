# @ceclauson/logic-core

First-order logic parser, printer, and AST manipulation.

## Installation

```bash
npm install @ceclauson/logic-core
```

## Usage

### Parsing

```typescript
import { parse, parseTerm } from '@ceclauson/logic-core';

// Parse formulas
const formula = parse('∀x. P(x) → Q(x)');
const simple = parse('P ∧ Q');

// Parse terms
const term = parseTerm('f(a, g(b))');
```

### Printing

```typescript
import { parse, print, printTerm } from '@ceclauson/logic-core';

const formula = parse('P -> Q');
console.log(print(formula)); // P → Q

// Custom print styles
import { Printer } from '@ceclauson/logic-core';
const asciiPrinter = new Printer('ascii');
console.log(asciiPrinter.print(formula)); // P -> Q
```

### Syntax

The parser accepts multiple notations for logical connectives:

| Connective | Unicode | ASCII | Keyword |
|------------|---------|-------|---------|
| Negation | `¬` | `~`, `!` | `not` |
| Conjunction | `∧` | `&`, `&&` | `and` |
| Disjunction | `∨` | `\|`, `\|\|` | `or` |
| Implication | `→` | `->`, `=>` | `implies` |
| Biconditional | `↔` | `<->`, `<=>` | `iff` |
| Universal | `∀x.` | | `forall x.` |
| Existential | `∃x.` | | `exists x.` |

### AST Types

```typescript
import {
  Formula, Term, Variable, FunctionApp,
  Predicate, Negation, Conjunction, Disjunction,
  Implication, Biconditional, Universal, Existential
} from '@ceclauson/logic-core';
```

### AST Constructors

Build formulas programmatically:

```typescript
import {
  variable, constant, functionApp,
  predicate, negation, conjunction, disjunction,
  implication, universal, existential
} from '@ceclauson/logic-core';

// P(x) ∧ Q(y)
const formula = conjunction(
  predicate('P', [variable('x')]),
  predicate('Q', [variable('y')])
);

// ∀x. P(x)
const universal_formula = universal('x', predicate('P', [variable('x')]));

// f(a, b)
const term = functionApp('f', [constant('a'), constant('b')]);
```

## Substitution

```typescript
import { substitute, makeSubstitution, freeVariables } from '@ceclauson/logic-core';

const formula = parse('P(x) ∧ Q(y)');

// Get free variables
const vars = freeVariables(formula); // Set {'x', 'y'}

// Substitute x with constant a
const subst = makeSubstitution({ x: constant('a') });
const result = substitute(formula, subst);
console.log(print(result)); // P(a) ∧ Q(y)
```

## Theories and Derived Forms

Define predicates and functions in terms of other expressions:

```typescript
import {
  Theory, definePredicate, defineFunction,
  expand, parse, print
} from '@ceclauson/logic-core';

// Define Even(x) := ∃y. x = Times(Two, y)
const theory = Theory.empty()
  .define(definePredicate('Even', ['x'], parse('∃y. x = Times(Two, y)')))
  .define(definePredicate('Odd', ['x'], parse('¬Even(x)')));

// Expand a formula using the theory
const formula = parse('Even(a) ∧ Odd(b)');
const expanded = expand(formula, theory);
console.log(print(expanded));
// (∃y. a = Times(Two, y)) ∧ ¬(∃y. b = Times(Two, y))
```

### Theory Methods

```typescript
const theory = Theory.empty()
  .define(definition1)
  .define(definition2);

// Lookup a definition
const def = theory.lookup('Even'); // PredicateDefinition | FunctionDefinition | undefined

// Check if a name is defined
const hasDef = theory.has('Even'); // boolean
```

## API Reference

### Parser

| Function | Description |
|----------|-------------|
| `parse(input: string)` | Parse a formula string |
| `parseTerm(input: string)` | Parse a term string |
| `new Parser(input: string)` | Create a parser for advanced usage |

### Printer

| Function | Description |
|----------|-------------|
| `print(formula: Formula)` | Print formula with Unicode symbols |
| `printTerm(term: Term)` | Print a term |
| `new Printer(style: PrintStyle)` | Create printer with style: `'unicode'` or `'ascii'` |

### Substitution

| Function | Description |
|----------|-------------|
| `substitute(formula, subst)` | Apply substitution to formula |
| `substituteTerm(term, subst)` | Apply substitution to term |
| `makeSubstitution(bindings)` | Create a substitution from bindings |
| `freeVariables(formula)` | Get set of free variable names |
| `termVariables(term)` | Get set of variable names in term |

### Expansion

| Function | Description |
|----------|-------------|
| `expand(formula, theory)` | Fully expand all derived forms |
| `expandOnce(formula, theory)` | Expand one level of derived forms |
| `expandTerm(term, theory)` | Fully expand derived functions in term |
| `expandTermOnce(term, theory)` | Expand one level in term |

### Lexer (Advanced)

| Function | Description |
|----------|-------------|
| `tokenize(input: string)` | Tokenize input string |
| `new Lexer(input: string)` | Create a lexer for custom parsing |

## License

MIT
