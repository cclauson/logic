import { describe, it, expect } from 'vitest';
import {
  substitute,
  substituteTerm,
  makeSubstitution,
  freeVariables,
  termVariables,
} from '../src/substitute';
import { parse, parseTerm } from '../src/parser';
import { print, printTerm } from '../src/printer';
import { variable, functionApp } from '../src/ast';

describe('termVariables', () => {
  it('returns variable name for a variable', () => {
    expect(termVariables(parseTerm('x'))).toEqual(new Set(['x']));
  });

  it('returns all variables in a function application', () => {
    expect(termVariables(parseTerm('f(x, g(y, z))'))).toEqual(
      new Set(['x', 'y', 'z'])
    );
  });

  it('returns empty set for constants', () => {
    expect(termVariables(parseTerm('c()'))).toEqual(new Set());
  });
});

describe('freeVariables', () => {
  it('returns free variables in a predicate', () => {
    expect(freeVariables(parse('P(x, y)'))).toEqual(new Set(['x', 'y']));
  });

  it('excludes bound variables', () => {
    expect(freeVariables(parse('∀x. P(x, y)'))).toEqual(new Set(['y']));
  });

  it('handles nested quantifiers', () => {
    expect(freeVariables(parse('∀x. ∃y. R(x, y, z)'))).toEqual(new Set(['z']));
  });

  it('returns empty set when all variables are bound', () => {
    expect(freeVariables(parse('∀x. P(x)'))).toEqual(new Set());
  });
});

describe('substituteTerm', () => {
  it('substitutes a variable', () => {
    const term = parseTerm('x');
    const subst = makeSubstitution(['x'], [parseTerm('f(a)')]);
    expect(printTerm(substituteTerm(term, subst))).toBe('f(a)');
  });

  it('leaves unsubstituted variables alone', () => {
    const term = parseTerm('y');
    const subst = makeSubstitution(['x'], [parseTerm('a')]);
    expect(printTerm(substituteTerm(term, subst))).toBe('y');
  });

  it('substitutes inside function applications', () => {
    const term = parseTerm('f(x, g(y))');
    const subst = makeSubstitution(['x', 'y'], [parseTerm('a'), parseTerm('b')]);
    expect(printTerm(substituteTerm(term, subst))).toBe('f(a, g(b))');
  });
});

describe('substitute (formulas)', () => {
  it('substitutes in a predicate', () => {
    const formula = parse('P(x, y)');
    const subst = makeSubstitution(['x'], [parseTerm('a')]);
    expect(print(substitute(formula, subst))).toBe('P(a, y)');
  });

  it('substitutes in equality', () => {
    const formula = parse('x = y');
    const subst = makeSubstitution(['x', 'y'], [parseTerm('a'), parseTerm('b')]);
    expect(print(substitute(formula, subst))).toBe('a = b');
  });

  it('substitutes through connectives', () => {
    const formula = parse('P(x) ∧ Q(x)');
    const subst = makeSubstitution(['x'], [parseTerm('a')]);
    expect(print(substitute(formula, subst))).toBe('P(a) ∧ Q(a)');
  });

  it('does not substitute bound variables', () => {
    const formula = parse('∀x. P(x)');
    const subst = makeSubstitution(['x'], [parseTerm('a')]);
    expect(print(substitute(formula, subst))).toBe('∀x.P(x)');
  });

  it('substitutes free occurrences but not bound', () => {
    const formula = parse('P(x) ∧ ∀x. Q(x)');
    const subst = makeSubstitution(['x'], [parseTerm('a')]);
    expect(print(substitute(formula, subst))).toBe('P(a) ∧ ∀x.Q(x)');
  });

  it('avoids variable capture by renaming', () => {
    // Substituting [y/x] in ∀y.P(x,y) should rename bound y
    const formula = parse('∀y. P(x, y)');
    const subst = makeSubstitution(['x'], [variable('y')]);
    const result = substitute(formula, subst);
    const printed = print(result);

    // The bound variable should be renamed to avoid capture
    expect(printed).not.toBe('∀y.P(y, y)');
    // Should be something like ∀y1.P(y, y1)
    expect(printed).toMatch(/∀y\d\.P\(y, y\d\)/);
  });
});

describe('makeSubstitution', () => {
  it('creates a substitution from parallel arrays', () => {
    const subst = makeSubstitution(['x', 'y'], [parseTerm('a'), parseTerm('b')]);
    expect(subst.get('x')).toEqual(parseTerm('a'));
    expect(subst.get('y')).toEqual(parseTerm('b'));
  });

  it('throws on length mismatch', () => {
    expect(() => makeSubstitution(['x', 'y'], [parseTerm('a')])).toThrow();
  });
});
