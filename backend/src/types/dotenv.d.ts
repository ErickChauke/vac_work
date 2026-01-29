declare module 'dotenv' {
  export interface DotenvParseOptions {
    debug?: boolean;
  }

  export interface DotenvConfigOptions {
    path?: string;
    encoding?: string;
    debug?: boolean;
  }

  export interface DotenvConfigOutput {
    error?: Error;
    parsed?: { [name: string]: string };
  }

  export function config(options?: DotenvConfigOptions): DotenvConfigOutput;
  export function parse(src: string | Buffer, options?: DotenvParseOptions): { [name: string]: string };

  const dot: {
    config: typeof config;
    parse: typeof parse;
  };

  export default dot;
}
