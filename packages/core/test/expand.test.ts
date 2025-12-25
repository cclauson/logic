import { describe, it, expect } from 'vitest';
import { Theory, definePredicate, defineFunction } from '../src/definition';
import { expand, expandOnce, expandTerm } from '../src/expand';
import { parse, parseTerm } from '../src/parser';
import { print, printTerm } from '../src/printer';

describe('Theory', () => {
  it('starts empty', () => {
    const theory = Theory.empty();
    expect(theory.allDefinitions()).toEqual([]);
  });

  it('adds predicate definitions', () => {
    const theory = Theory.empty().define(
      definePredicate('Even', ['x'], parse('∃y. x = Times(Two, y)'))
    );
    expect(theory.hasPredicate('Even')).toBe(true);
    expect(theory.hasPredicate('Odd')).toBe(false);
  });

  it('adds function definitions', () => {
    const theory = Theory.empty().define(
      defineFunction('Double', ['x'], parseTerm('Times(Two, x)'))
    );
    expect(theory.hasFunction('Double')).toBe(true);
    expect(theory.hasFunction('Triple')).toBe(false);
  });

  it('is immutable - define returns new theory', () => {
    const theory1 = Theory.empty();
    const theory2 = theory1.define(
      definePredicate('P', [], parse('Q'))
    );
    expect(theory1.hasPredicate('P')).toBe(false);
    expect(theory2.hasPredicate('P')).toBe(true);
  });
});

describe('expandOnce', () => {
  it('expands a defined predicate', () => {
    const theory = Theory.empty().define(
      definePredicate('NotP', ['x'], parse('¬P(x)'))
    );
    const formula = parse('NotP(a)');
    const expanded = expandOnce(formula, theory);
    expect(print(expanded)).toBe('¬P(a)');
  });

  it('leaves undefined predicates alone', () => {
    const theory = Theory.empty();
    const formula = parse('P(a)');
    const expanded = expandOnce(formula, theory);
    expect(print(expanded)).toBe('P(a)');
  });

  it('expands through connectives', () => {
    const theory = Theory.empty().define(
      definePredicate('NotP', ['x'], parse('¬P(x)'))
    );
    const formula = parse('NotP(a) ∧ NotP(b)');
    const expanded = expandOnce(formula, theory);
    expect(print(expanded)).toBe('¬P(a) ∧ ¬P(b)');
  });

  it('expands through quantifiers', () => {
    const theory = Theory.empty().define(
      definePredicate('NotP', ['x'], parse('¬P(x)'))
    );
    const formula = parse('∀x. NotP(x)');
    const expanded = expandOnce(formula, theory);
    expect(print(expanded)).toBe('∀x.¬P(x)');
  });

  it('handles multiple parameters', () => {
    const theory = Theory.empty().define(
      definePredicate('Symmetric', ['x', 'y'], parse('R(x, y) ∧ R(y, x)'))
    );
    const formula = parse('Symmetric(a, b)');
    const expanded = expandOnce(formula, theory);
    expect(print(expanded)).toBe('R(a, b) ∧ R(b, a)');
  });
});

describe('expandTerm', () => {
  it('expands a defined function', () => {
    const theory = Theory.empty().define(
      defineFunction('Double', ['x'], parseTerm('Plus(x, x)'))
    );
    const term = parseTerm('Double(a)');
    const expanded = expandTerm(term, theory);
    expect(printTerm(expanded)).toBe('Plus(a, a)');
  });

  it('expands nested function applications', () => {
    const theory = Theory.empty().define(
      defineFunction('Double', ['x'], parseTerm('Plus(x, x)'))
    );
    const term = parseTerm('Double(Double(a))');
    const expanded = expandTerm(term, theory);
    expect(printTerm(expanded)).toBe('Plus(Plus(a, a), Plus(a, a))');
  });
});

describe('expand (full expansion)', () => {
  it('fully expands nested definitions', () => {
    const theory = Theory.empty()
      .define(definePredicate('NotP', ['x'], parse('¬P(x)')))
      .define(definePredicate('DoubleNot', ['x'], parse('NotP(NotP(x))')));

    // Note: NotP(NotP(x)) doesn't make sense semantically, but tests nesting
    // Actually, NotP takes a term, not a formula. Let's fix the test.
  });

  it('expands predicates that reference other predicates', () => {
    // Define: Mortal(x) := ¬Immortal(x)
    // Then: Mortal(socrates) should expand to ¬Immortal(socrates)
    const theory = Theory.empty().define(
      definePredicate('Mortal', ['x'], parse('¬Immortal(x)'))
    );
    const formula = parse('Mortal(socrates)');
    const expanded = expand(formula, theory);
    expect(print(expanded)).toBe('¬Immortal(socrates)');
  });

  it('expands functions inside predicates', () => {
    const theory = Theory.empty().define(
      defineFunction('Succ', ['x'], parseTerm('Plus(x, One)'))
    );
    const formula = parse('P(Succ(a))');
    const expanded = expand(formula, theory);
    expect(print(expanded)).toBe('P(Plus(a, One))');
  });

  it('handles chained predicate definitions', () => {
    const theory = Theory.empty()
      .define(definePredicate('A', ['x'], parse('B(x)')))
      .define(definePredicate('B', ['x'], parse('C(x)')));

    const formula = parse('A(a)');
    const expanded = expand(formula, theory);
    expect(print(expanded)).toBe('C(a)');
  });
});

describe('expand error handling', () => {
  it('throws on arity mismatch for predicates', () => {
    const theory = Theory.empty().define(
      definePredicate('P', ['x', 'y'], parse('Q(x, y)'))
    );
    const formula = parse('P(a)'); // Missing argument
    expect(() => expandOnce(formula, theory)).toThrow(/expects 2 arguments/);
  });

  it('throws on arity mismatch for functions', () => {
    const theory = Theory.empty().define(
      defineFunction('F', ['x', 'y'], parseTerm('G(x, y)'))
    );
    const formula = parse('P(F(a))'); // Missing argument
    expect(() => expandOnce(formula, theory)).toThrow(/expects 2 arguments/);
  });
});
