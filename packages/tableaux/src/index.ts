/**
 * @ceclauson/logic-tableaux
 * Propositional tableaux prover
 */

// Signed formulas
export {
  type Sign,
  type SignedFormula,
  signed,
  T,
  F,
  negateSign,
  contradicts,
  printSigned,
} from './signed';

// Tableaux rules
export {
  type RuleType,
  type AlphaResult,
  type BetaResult,
  type GammaResult,
  type DeltaResult,
  type LiteralResult,
  type RuleResult,
  applyRule,
  isLiteral,
  getRuleName,
  instantiateQuantifier,
} from './rules';

// Tableau structure
export {
  type NodeSource,
  type TableauNode,
  type ClosureInfo,
  type Branch,
  Tableau,
} from './tableau';

// Prover
export {
  type ProofResult,
  type SatisfiabilityResult,
  type ProverConfig,
  prove,
  satisfiable,
} from './prover';

// Printer
export {
  type PrintOptions,
  printTableau,
  printTableauTree,
  printTableauAsciiTree,
  printResult,
} from './printer';

// Natural Deduction
export {
  type Sequent,
  type NDRule,
  type NDProofNode,
  type NDProof,
  sequent,
  assumptionNode,
  axiomNode,
  formulaIn,
  removeAssumption,
  mergeAssumptions,
} from './natural-deduction';

// ND Translation
export { translateTableau } from './nd-translate';
export { translateTableauV2, type TranslationOptions } from './nd-translate-v2';
export { translateTableauV3, type TranslationOptionsV3 } from './nd-translate-v3';
export { translateTableauGuided, type GuidedTranslationOptions } from './nd-translate-guided';

// ND Printer
export {
  type NDPrintOptions,
  printSequent,
  printNDProof,
  printNDTree,
  printNDLinear,
  printNDFitch,
} from './nd-printer';

// Gentzen-style rendering
export {
  type GentzenOptions,
  renderGentzen,
  renderGentzenWithMarkers,
} from './gentzen-render';
