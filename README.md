# Logic Monorepo

A TypeScript library for first-order logic: parsing, printing, tableaux proving, and natural deduction translation.

## Packages

| Package | Description |
|---------|-------------|
| [@ceclauson/logic-core](./packages/core) | Parser, printer, AST, derived forms |
| [@ceclauson/logic-tableaux](./packages/tableaux) | Tableaux prover & natural deduction translation |
| [@ceclauson/ascii-tree](./packages/ascii-tree) | ASCII tree rendering utility |

## Quick Start

```bash
npm install @ceclauson/logic-core @ceclauson/logic-tableaux
```

### Parse and Print Formulas

```typescript
import { parse, print } from '@ceclauson/logic-core';

const formula = parse('(P → Q) → (¬Q → ¬P)');
console.log(print(formula));
// (P → Q) → (¬Q → ¬P)
```

### Prove a Formula

```typescript
import { parse } from '@ceclauson/logic-core';
import { prove, printTableauAsciiTree } from '@ceclauson/logic-tableaux';

const formula = parse('P ∨ ¬P');
const result = prove(formula);

console.log(`Proved: ${result.proved}`);
console.log(printTableauAsciiTree(result.tableau));
```

Output:
```
           F P ∨ ¬P
              │
           ┌──┴──┐
          F P   F ¬P
                 │
                T P
                 ×
```

### First-Order Logic

The prover supports universal (∀) and existential (∃) quantifiers:

```typescript
import { parse } from '@ceclauson/logic-core';
import { prove, printTableau } from '@ceclauson/logic-tableaux';

// Universal instantiation
prove(parse('(∀x. P(x)) → P(a)')).proved           // true

// Existential generalization
prove(parse('P(a) → (∃x. P(x))')).proved           // true

// Invalid: existence doesn't imply universality
prove(parse('(∃x. P(x)) → (∀x. P(x))')).proved     // false

// Multiple instantiations
prove(parse('(∀x. P(x)) → (P(a) ∧ P(b))')).proved  // true
```

### Translate to Natural Deduction

```typescript
import { parse } from '@ceclauson/logic-core';
import { prove, translateTableauGuided, printNDFitch } from '@ceclauson/logic-tableaux';

const formula = parse('(P ∧ Q) → P');
const result = prove(formula);

if (result.proved) {
  const ndProof = translateTableauGuided(result.tableau);
  if (ndProof) {
    console.log(printNDFitch(ndProof));
  }
}
```

Output:
```
Natural Deduction Proof (Fitch Style)
═════════════════════════════════════════════
Goal: P ∧ Q → P
Constructive: Yes
─────────────────────────────────────────────
┌─ assume: P ∧ Q
│ 1. P ∧ Q  [assumption]
│ 2. P  [∧E₁ 1]
└─
3. P ∧ Q → P  [→I]
─────────────────────────────────────────────
∴ P ∧ Q → P
```

### Gentzen-Style Rendering

```typescript
import { renderGentzen } from '@ceclauson/logic-tableaux';

const ndProof = translateTableauGuided(result.tableau);
console.log(renderGentzen(ndProof.tree, { showDischargeMarkers: true }));
```

Output:
```
  [P ∧ Q]¹
  ──────── ∧E₁
     P
───────── →I¹
P ∧ Q → P
```

## Syntax

The parser accepts standard logical notation:

| Connective | Symbols |
|------------|---------|
| Negation | `¬`, `~`, `!`, `not` |
| Conjunction | `∧`, `&`, `&&`, `and` |
| Disjunction | `∨`, `\|`, `\|\|`, `or` |
| Implication | `→`, `->`, `=>`, `implies` |
| Biconditional | `↔`, `<->`, `<=>`, `iff` |
| Universal | `∀x.`, `forall x.` |
| Existential | `∃x.`, `exists x.` |
| Equality | `=` |

### Examples

```typescript
parse('P ∧ Q')              // Conjunction
parse('∀x. P(x) → Q(x)')    // Universal quantification
parse('∃y. Loves(x, y)')    // Existential quantification
parse('f(a, b) = c')        // Equality with function application
```

## Derived Forms (Theories)

Define predicates in terms of other formulas:

```typescript
import { parse, Theory, definePredicate } from '@ceclauson/logic-core';
import { prove } from '@ceclauson/logic-tableaux';

const theory = Theory.empty()
  .define(definePredicate('Even', ['x'], parse('∃y. x = Times(Two, y)')))
  .define(definePredicate('Odd', ['x'], parse('¬Even(x)')));

const formula = parse('Even(a) ∨ Odd(a)');
const result = prove(formula, { theory });
```

## Natural Deduction Translators

The library includes multiple translators with different capabilities.

> **Note:** ND translation currently supports propositional logic. FOL translation (∀I, ∀E, ∃I, ∃E) is planned.

| Translator | Description |
|------------|-------------|
| `translateTableauGuided` | Recommended. Uses LEM for classical proofs. Handles all provable formulas. |
| `translateTableauV3` | Goal-directed with LEM patterns |
| `translateTableauV2` | Theory-aware translation |
| `translateTableau` | Basic translation |

The guided translator correctly handles classical formulas like:
- Law of excluded middle: `P ∨ ¬P`
- Double negation elimination: `¬¬P → P`
- Peirce's law: `((A → B) → A) → A`
- De Morgan: `¬(A ∧ B) → (¬A ∨ ¬B)`

## Print Formats

### Tableau Formats

```typescript
printTableau(result.tableau)          // List format
printTableauTree(result.tableau)      // Indented tree
printTableauAsciiTree(result.tableau) // Centered ASCII tree
```

### Natural Deduction Formats

```typescript
printNDFitch(ndProof)                 // Fitch-style boxes
printNDLinear(ndProof)                // Linear format
printNDTree(ndProof)                  // Tree format
renderGentzen(ndProof.tree)           // Gentzen inference rules
```

## Development

```bash
# Install dependencies
npm install

# Build all packages
npm run build

# Run tests
npm test
```

## TODO

- [ ] **FOL Natural Deduction Translation**: Extend ND translation to handle first-order quantifiers (∀I, ∀E, ∃I, ∃E). The tableau's gamma/delta rule applications should guide the proof structure.

## License

MIT
