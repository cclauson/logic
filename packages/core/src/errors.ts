/**
 * Error types for parsing
 */

export interface SourceLocation {
  offset: number;
  line: number;
  column: number;
}

export class ParseError extends Error {
  constructor(
    message: string,
    public readonly location: SourceLocation,
    public readonly source: string
  ) {
    super(`${message} at line ${location.line}, column ${location.column}`);
    this.name = 'ParseError';
  }

  toString(): string {
    const lines = this.source.split('\n');
    const line = lines[this.location.line - 1] ?? '';
    const pointer = ' '.repeat(this.location.column - 1) + '^';
    return `${this.message}\n\n${line}\n${pointer}`;
  }
}
