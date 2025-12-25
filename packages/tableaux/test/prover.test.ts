import { describe, it, expect } from 'vitest';
import { parse } from '@ceclauson/logic-core';
import { prove, satisfiable } from '../src/prover';
import { printTableau } from '../src/printer';

describe('Tableaux Prover - Basic Tautologies', () => {
  it('proves law of excluded middle: P ∨ ¬P', () => {
    const formula = parse('P ∨ ¬P');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves double negation elimination: ¬¬P → P', () => {
    const formula = parse('¬¬P → P');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves modus ponens pattern: (P ∧ (P → Q)) → Q', () => {
    const formula = parse('(P ∧ (P → Q)) → Q');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves law of non-contradiction: ¬(P ∧ ¬P)', () => {
    const formula = parse('¬(P ∧ ¬P)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves contraposition: (P → Q) → (¬Q → ¬P)', () => {
    const formula = parse('(P → Q) → (¬Q → ¬P)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves De Morgan: ¬(P ∧ Q) ↔ (¬P ∨ ¬Q)', () => {
    const formula = parse('¬(P ∧ Q) ↔ (¬P ∨ ¬Q)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves De Morgan 2: ¬(P ∨ Q) ↔ (¬P ∧ ¬Q)', () => {
    const formula = parse('¬(P ∨ Q) ↔ (¬P ∧ ¬Q)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves distribution: P ∧ (Q ∨ R) ↔ (P ∧ Q) ∨ (P ∧ R)', () => {
    const formula = parse('P ∧ (Q ∨ R) ↔ (P ∧ Q) ∨ (P ∧ R)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves implication equivalence: (P → Q) ↔ (¬P ∨ Q)', () => {
    const formula = parse('(P → Q) ↔ (¬P ∨ Q)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves syllogism: ((P → Q) ∧ (Q → R)) → (P → R)', () => {
    const formula = parse('((P → Q) ∧ (Q → R)) → (P → R)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });
});

describe('Tableaux Prover - Non-Tautologies', () => {
  it('does not prove P', () => {
    const formula = parse('P');
    const result = prove(formula);
    expect(result.proved).toBe(false);
  });

  it('does not prove P → Q', () => {
    const formula = parse('P → Q');
    const result = prove(formula);
    expect(result.proved).toBe(false);
  });

  it('does not prove P ∧ Q', () => {
    const formula = parse('P ∧ Q');
    const result = prove(formula);
    expect(result.proved).toBe(false);
  });

  it('does not prove affirming the consequent: (P → Q) → (Q → P)', () => {
    const formula = parse('(P → Q) → (Q → P)');
    const result = prove(formula);
    expect(result.proved).toBe(false);
  });

  it('does not prove P ∨ Q when starting from scratch', () => {
    const formula = parse('P ∨ Q');
    const result = prove(formula);
    expect(result.proved).toBe(false);
  });
});

describe('Tableaux Prover - Satisfiability', () => {
  it('P is satisfiable', () => {
    const formula = parse('P');
    const result = satisfiable(formula);
    expect(result.satisfiable).toBe(true);
  });

  it('P ∧ Q is satisfiable', () => {
    const formula = parse('P ∧ Q');
    const result = satisfiable(formula);
    expect(result.satisfiable).toBe(true);
  });

  it('P ∧ ¬P is not satisfiable', () => {
    const formula = parse('P ∧ ¬P');
    const result = satisfiable(formula);
    expect(result.satisfiable).toBe(false);
  });

  it('(P → Q) ∧ P ∧ ¬Q is not satisfiable', () => {
    const formula = parse('(P → Q) ∧ P ∧ ¬Q');
    const result = satisfiable(formula);
    expect(result.satisfiable).toBe(false);
  });

  it('(P ∨ Q) ∧ ¬P ∧ ¬Q is not satisfiable', () => {
    const formula = parse('(P ∨ Q) ∧ ¬P ∧ ¬Q');
    const result = satisfiable(formula);
    expect(result.satisfiable).toBe(false);
  });

  it('P ↔ ¬P is not satisfiable', () => {
    const formula = parse('P ↔ ¬P');
    const result = satisfiable(formula);
    expect(result.satisfiable).toBe(false);
  });
});

describe('Tableaux Prover - Complex Formulas', () => {
  it('proves Peirce\'s law: ((P → Q) → P) → P', () => {
    const formula = parse('((P → Q) → P) → P');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves triple negation: ¬¬¬P ↔ ¬P', () => {
    const formula = parse('¬¬¬P ↔ ¬P');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves absorption: P → (P ∨ Q)', () => {
    const formula = parse('P → (P ∨ Q)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves conjunction elimination: (P ∧ Q) → P', () => {
    const formula = parse('(P ∧ Q) → P');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('proves exportation: ((P ∧ Q) → R) ↔ (P → (Q → R))', () => {
    const formula = parse('((P ∧ Q) → R) ↔ (P → (Q → R))');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });
});

describe('Tableaux Prover - ASCII Syntax', () => {
  it('works with ASCII keywords', () => {
    const formula = parse('P and Q implies P');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });

  it('works with arrow syntax', () => {
    const formula = parse('(P -> Q) <-> (not P or Q)');
    const result = prove(formula);
    expect(result.proved).toBe(true);
  });
});

describe('Tableau Structure', () => {
  it('builds correct tree for simple proof', () => {
    const formula = parse('P ∨ ¬P');
    const result = prove(formula);

    // Should have at least the root node
    expect(result.tableau.getAllNodes().length).toBeGreaterThan(0);

    // All branches should be closed
    expect(result.tableau.isClosed()).toBe(true);
  });

  it('can print tableau', () => {
    const formula = parse('P → P');
    const result = prove(formula);

    const printed = printTableau(result.tableau);
    expect(printed).toContain('F(P → P)');
    expect(printed).toContain('CLOSED');
  });
});
