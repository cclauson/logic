/**
 * Signed Formulas for Tableaux
 *
 * A signed formula is a formula with a truth sign: T (true) or F (false).
 * The tableaux method works by assuming the negation of what we want to prove
 * and deriving a contradiction.
 */

import { Formula, print } from '@ceclauson/logic-core';

export type Sign = 'T' | 'F';

export interface SignedFormula {
  sign: Sign;
  formula: Formula;
}

/**
 * Create a signed formula
 */
export function signed(sign: Sign, formula: Formula): SignedFormula {
  return { sign, formula };
}

/**
 * Create a T-signed formula (asserting the formula is true)
 */
export function T(formula: Formula): SignedFormula {
  return signed('T', formula);
}

/**
 * Create an F-signed formula (asserting the formula is false)
 */
export function F(formula: Formula): SignedFormula {
  return signed('F', formula);
}

/**
 * Negate a sign
 */
export function negateSign(sign: Sign): Sign {
  return sign === 'T' ? 'F' : 'T';
}

/**
 * Check if two signed formulas are contradictory
 * (same formula with opposite signs)
 */
export function contradicts(a: SignedFormula, b: SignedFormula): boolean {
  return a.sign !== b.sign && formulasEqual(a.formula, b.formula);
}

/**
 * Print a signed formula
 */
export function printSigned(sf: SignedFormula, style: 'unicode' | 'ascii' = 'unicode'): string {
  return `${sf.sign}(${print(sf.formula, style)})`;
}

// Simple structural equality for formulas
function formulasEqual(a: Formula, b: Formula): boolean {
  return print(a) === print(b);
}
