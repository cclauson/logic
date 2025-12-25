import { parse, print } from './packages/core/src/index';
import { prove, printTableau, printTableauAsciiTree } from './packages/tableaux/src/index';

console.log('Testing First-Order Logic Tableaux\n');
console.log('='.repeat(60));

const testCases: { formula: string; shouldProve: boolean; description: string }[] = [
  // Basic quantifier tests (note: need parens because ∀x. binds entire expression)
  { formula: '(∀x. P(x)) → P(a)', shouldProve: true, description: 'Universal instantiation' },
  { formula: '(∀x. P(x)) → (∀y. P(y))', shouldProve: true, description: 'Alpha renaming (trivial)' },
  { formula: 'P(a) → (∃x. P(x))', shouldProve: true, description: 'Existential generalization' },

  // Should NOT prove (invalid)
  { formula: '(∃x. P(x)) → (∀x. P(x))', shouldProve: false, description: 'Existence does not imply universality' },
  { formula: '(∀x. P(x)) → (P(a) ∧ P(b))', shouldProve: true, description: 'Universal gives two instances' },

  // Classic valid FOL formulas
  { formula: '(∀x. P(x)) → ¬(∃x. ¬P(x))', shouldProve: true, description: 'Universal implies no counterexample' },
  { formula: '¬(∃x. P(x)) → (∀x. ¬P(x))', shouldProve: true, description: 'No existence means all negated' },
  { formula: '(∃x. ¬P(x)) → ¬(∀x. P(x))', shouldProve: true, description: 'Counterexample breaks universal' },

  // Simpler tests first
  { formula: '(∀x. P(x)) → P(a)', shouldProve: true, description: 'Simple universal elim' },
  { formula: '(∃x. P(x)) → (∃y. P(y))', shouldProve: true, description: 'Existential rename' },
];

let passed = 0;
let failed = 0;

for (const { formula, shouldProve, description } of testCases) {
  try {
    const parsed = parse(formula);
    const result = prove(parsed, { maxGammaApplications: 5 });

    const success = result.proved === shouldProve;

    if (success) {
      console.log(`\n[PASS] ${description}`);
      console.log(`  Formula: ${formula}`);
      console.log(`  Expected: ${shouldProve ? 'PROVE' : 'NOT prove'}, Got: ${result.proved ? 'PROVED' : 'NOT proved'}`);
      passed++;
    } else {
      console.log(`\n[FAIL] ${description}`);
      console.log(`  Formula: ${formula}`);
      console.log(`  Expected: ${shouldProve ? 'PROVE' : 'NOT prove'}, Got: ${result.proved ? 'PROVED' : 'NOT proved'}`);
      failed++;
    }
  } catch (e) {
    console.log(`\n[ERROR] ${description}`);
    console.log(`  Formula: ${formula}`);
    console.log(`  Error: ${e}`);
    failed++;
  }
}

console.log('\n' + '='.repeat(60));
console.log(`Results: ${passed} passed, ${failed} failed`);

// Show detailed tableau for one example
console.log('\n\n' + '='.repeat(60));
console.log('Detailed tableau for: (∀x. P(x)) → P(a)');
console.log('='.repeat(60));

const example = parse('(∀x. P(x)) → P(a)');
const exampleResult = prove(example);
console.log('\nTableau:');
console.log(printTableau(exampleResult.tableau));
