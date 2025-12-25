/**
 * @ceclauson/logic-core
 * First-order logic parser and printer
 */

// AST types and constructors
export {
  // Types
  type Term,
  type Variable,
  type FunctionApp,
  type Formula,
  type Predicate,
  type Equality,
  type Negation,
  type Conjunction,
  type Disjunction,
  type Implication,
  type Biconditional,
  type Universal,
  type Existential,
  // Constructors
  variable,
  functionApp,
  constant,
  predicate,
  equality,
  negation,
  conjunction,
  disjunction,
  implication,
  biconditional,
  universal,
  existential,
  // Helpers
  isConstant,
} from './ast';

// Parser
export { parse, parseTerm, Parser } from './parser';

// Printer
export { print, printTerm, Printer, type PrintStyle } from './printer';

// Lexer (for advanced usage)
export { tokenize, Lexer, TokenType, type Token } from './lexer';

// Errors
export { ParseError, type SourceLocation } from './errors';

// Substitution
export {
  substitute,
  substituteTerm,
  makeSubstitution,
  freeVariables,
  termVariables,
  type Substitution,
} from './substitute';

// Definitions and Theories
export {
  Theory,
  definePredicate,
  defineFunction,
  type Definition,
  type PredicateDefinition,
  type FunctionDefinition,
} from './definition';

// Expansion
export { expand, expandOnce, expandTerm, expandTermOnce } from './expand';
