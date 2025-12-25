# @ceclauson/logic-tableaux

First-order logic tableaux prover with natural deduction translation.

## Installation

```bash
npm install @ceclauson/logic-tableaux @ceclauson/logic-core
```

## Usage

### Proving Formulas

```typescript
import { parse } from '@ceclauson/logic-core';
import { prove } from '@ceclauson/logic-tableaux';

const formula = parse('(P → Q) → (¬Q → ¬P)');
const result = prove(formula);

console.log(`Proved: ${result.proved}`);
// Proved: true
```

### Checking Satisfiability

```typescript
import { parse } from '@ceclauson/logic-core';
import { satisfiable } from '@ceclauson/logic-tableaux';

const formula = parse('P ∧ ¬P');
const result = satisfiable(formula);

console.log(`Satisfiable: ${result.satisfiable}`);
// Satisfiable: false
```

### First-Order Logic

The prover supports universal and existential quantifiers:

```typescript
import { parse } from '@ceclauson/logic-core';
import { prove, printTableau } from '@ceclauson/logic-tableaux';

// Universal instantiation
const f1 = parse('(∀x. P(x)) → P(a)');
console.log(prove(f1).proved); // true

// Existential generalization
const f2 = parse('P(a) → (∃x. P(x))');
console.log(prove(f2).proved); // true

// Invalid: existence doesn't imply universality
const f3 = parse('(∃x. P(x)) → (∀x. P(x))');
console.log(prove(f3).proved); // false

// Multiple instantiations
const f4 = parse('(∀x. P(x)) → (P(a) ∧ P(b))');
console.log(prove(f4).proved); // true
```

Example tableau for `(∀x. P(x)) → P(a)`:
```
0. F(∀x.P(x) → P(a)) [assumption]
1. T(∀x.P(x)) [F→: 0]
2. F(P(a)) [F→: 0]
3. T(P(a)) [T∀: 1]

Branch 1: CLOSED (2 ✗ 3)
```

### Printing Tableaux

Three output formats are available:

```typescript
import { printTableau, printTableauTree, printTableauAsciiTree } from '@ceclauson/logic-tableaux';

// List format
console.log(printTableau(result.tableau));

// Indented tree
console.log(printTableauTree(result.tableau));

// Centered ASCII tree with box-drawing
console.log(printTableauAsciiTree(result.tableau));
```

**List format:**
```
1. F P ∨ ¬P  [assumption]
2. F P  [F∨ from 1]
3. F ¬P  [F∨ from 1]
4. T P  [F¬ from 3]
× Branch closes: 2, 4
```

**ASCII tree:**
```
       F P ∨ ¬P
          │
       ┌──┴──┐
      F P   F ¬P
             │
            T P
             ×
```

## Natural Deduction Translation

Translate closed tableaux to natural deduction proofs.

> **Note:** ND translation currently supports propositional logic only. FOL support (∀I, ∀E, ∃I, ∃E rules) is planned.

```typescript
import { parse } from '@ceclauson/logic-core';
import { prove, translateTableauGuided, printNDFitch } from '@ceclauson/logic-tableaux';

const formula = parse('P ∨ ¬P');
const result = prove(formula);

if (result.proved) {
  const ndProof = translateTableauGuided(result.tableau);
  if (ndProof) {
    console.log(`Constructive: ${ndProof.constructive}`);
    console.log(printNDFitch(ndProof));
  }
}
```

### Translators

| Translator | Description |
|------------|-------------|
| `translateTableauGuided` | **Recommended.** Uses LEM for classical proofs. Handles all closed tableaux. |
| `translateTableauV3` | Goal-directed with LEM pattern recognition |
| `translateTableauV2` | Theory-aware translation |
| `translateTableau` | Basic translation |

The guided translator handles classical formulas that require the Law of Excluded Middle:

```typescript
// All of these translate successfully:
prove(parse('P ∨ ¬P'))                    // LEM
prove(parse('¬¬P → P'))                   // Double negation elimination
prove(parse('((A → B) → A) → A'))         // Peirce's law
prove(parse('¬(A ∧ B) → (¬A ∨ ¬B)'))      // De Morgan
```

### ND Print Formats

```typescript
import {
  printNDFitch,    // Fitch-style boxes
  printNDLinear,   // Linear numbered format
  printNDTree,     // Tree structure
  renderGentzen,   // Gentzen inference rules
} from '@ceclauson/logic-tableaux';

// Fitch-style
console.log(printNDFitch(ndProof));

// Gentzen-style with discharge markers
console.log(renderGentzen(ndProof.tree, { showDischargeMarkers: true }));
```

**Fitch-style output:**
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

**Gentzen-style output:**
```
  [P ∧ Q]¹
  ──────── ∧E₁
     P
───────── →I¹
P ∧ Q → P
```

## Using with Theories

Prove formulas involving derived predicates:

```typescript
import { parse, Theory, definePredicate } from '@ceclauson/logic-core';
import { prove, translateTableauGuided } from '@ceclauson/logic-tableaux';

const theory = Theory.empty()
  .define(definePredicate('Both', ['x'], parse('P(x) ∧ Q(x)')));

const formula = parse('Both(a) → P(a)');
const result = prove(formula, { theory });

if (result.proved) {
  const ndProof = translateTableauGuided(result.tableau, { theory });
}
```

## Tableaux Rules

The prover uses signed formulas (T for true, F for false) and applies:

**Alpha rules** (non-branching):
| Signed Formula | Produces |
|----------------|----------|
| T(A ∧ B) | T(A), T(B) |
| F(A ∨ B) | F(A), F(B) |
| F(A → B) | T(A), F(B) |
| T(¬A) | F(A) |
| F(¬A) | T(A) |

**Beta rules** (branching):
| Signed Formula | Left Branch | Right Branch |
|----------------|-------------|--------------|
| F(A ∧ B) | F(A) | F(B) |
| T(A ∨ B) | T(A) | T(B) |
| T(A → B) | F(A) | T(B) |

**Gamma rules** (universal, can apply multiple times):
| Signed Formula | Produces |
|----------------|----------|
| T(∀x.P(x)) | T(P(t)) for any ground term t |
| F(∃x.P(x)) | F(P(t)) for any ground term t |

**Delta rules** (existential, apply once with fresh constant):
| Signed Formula | Produces |
|----------------|----------|
| T(∃x.P(x)) | T(P(c)) where c is fresh |
| F(∀x.P(x)) | F(P(c)) where c is fresh |

## API Reference

### Prover

| Function | Description |
|----------|-------------|
| `prove(formula, config?)` | Prove formula is a tautology |
| `satisfiable(formula, config?)` | Check if formula is satisfiable |

### Tableau Printing

| Function | Description |
|----------|-------------|
| `printTableau(tableau)` | List format |
| `printTableauTree(tableau)` | Indented tree |
| `printTableauAsciiTree(tableau)` | Centered ASCII tree |
| `printResult(result)` | Print proof result summary |

### ND Translation

| Function | Description |
|----------|-------------|
| `translateTableauGuided(tableau, opts?)` | Recommended translator |
| `translateTableauV3(tableau, opts?)` | Goal-directed translator |
| `translateTableauV2(tableau, opts?)` | Theory-aware translator |
| `translateTableau(tableau)` | Basic translator |

### ND Printing

| Function | Description |
|----------|-------------|
| `printNDFitch(proof)` | Fitch-style boxes |
| `printNDLinear(proof)` | Linear numbered format |
| `printNDTree(proof)` | Tree structure |
| `renderGentzen(node, opts?)` | Gentzen inference rules |
| `printSequent(sequent)` | Print a sequent |

### Signed Formulas

| Function | Description |
|----------|-------------|
| `T(formula)` | Create T-signed formula |
| `F(formula)` | Create F-signed formula |
| `signed(sign, formula)` | Create signed formula |
| `negateSign(sign)` | Negate a sign |
| `contradicts(sf1, sf2)` | Check if two signed formulas contradict |
| `printSigned(sf)` | Print a signed formula |

### Rules

| Function | Description |
|----------|-------------|
| `applyRule(signedFormula)` | Apply tableaux rule |
| `isLiteral(signedFormula)` | Check if formula is a literal |
| `getRuleName(signedFormula)` | Get rule name (e.g., "T∧", "F→") |
| `instantiateQuantifier(result, term)` | Instantiate gamma/delta rule with a term |

## TODO

- [ ] **FOL Natural Deduction Translation**: Extend the ND translator to handle first-order logic. This requires mapping:
  - Gamma rules (T∀, F∃) → ∀E (universal elimination)
  - Delta rules (T∃, F∀) → ∃E (existential elimination) with eigenvariable conditions
  - The tableau structure should guide which terms to use and ensure proper variable freshness

## License

MIT
