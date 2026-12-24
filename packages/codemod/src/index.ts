import {NewLineKind, Project, type SourceFile} from 'ts-morph';
import {DEFAULT_SOURCES, DEFAULT_TARGET} from './config.js';
import {type SdkImport, sdkImports} from './report.js';
import {Context, type Todo} from './transforms/context.js';
import {transformErrors} from './transforms/errors.js';
import {finishImports, transformImports} from './transforms/imports.js';
import {transformModels} from './transforms/model.js';
import {planSchemas} from './transforms/schema.js';

export type {SdkImport} from './report.js';
export type {Todo} from './transforms/context.js';

export interface MigrateOptions {
  tsconfig: string;
  /** Modules that re-export dynamoose. `dynamoose` and any scoped dynamoose package (`@<scope>/dynamoose`) always count. */
  sources?: readonly string[];
  /** The module to import dynotable-orm names from. Default `dynotable-orm`. */
  target?: string;
  /**
   * The module the converted schemas read Zod from, as `import * as z from '<zod>'`.
   * Default: `import {z} from 'zod'`.
   */
  zod?: string;
  /** Compute the changes without writing them. */
  dryRun?: boolean;
}

export interface MigrateResult {
  changed: {file: string; text: string}[];
  /** Shapes the codemod cannot convert, each marked in the code. The CLI exits 1 when there is one. */
  todos: Todo[];
  sdkImports: SdkImport[];
}

/** Migrates every source file of the tsconfig's project (not its dependencies) from dynamoose to dynotable-orm. */
export async function migrate(options: MigrateOptions): Promise<MigrateResult> {
  const project = new Project({
    tsConfigFilePath: options.tsconfig,
    skipFileDependencyResolution: true
  });
  const sources = [...new Set([...DEFAULT_SOURCES, ...(options.sources ?? [])])];
  const target = options.target ?? DEFAULT_TARGET;
  const result: MigrateResult = {changed: [], todos: [], sdkImports: []};
  const contexts: Context[] = [];
  const files = project
    .getSourceFiles()
    .filter((f) => !f.isDeclarationFile() && !f.isInNodeModules());
  // The transforms read and write LF. Every file is changed to LF before the first of them asks for a type.
  const crlf = new Set(files.filter(hasMostlyCrlf));
  for (const file of files) {
    const text = file.getFullText();
    if (text.includes('\r\n')) file.replaceWithText(text.replaceAll('\r\n', '\n'));
  }
  for (const file of files) {
    const ctx = new Context(file, {sources, target, zod: options.zod});
    const applySchemas = planSchemas(ctx);
    transformModels(ctx);
    applySchemas();
    transformErrors(ctx);
    transformImports(ctx);
    finishImports(ctx);
    contexts.push(ctx);
  }
  // Rendered after every file was transformed: the type checker reads the unchanged project throughout.
  for (const ctx of contexts) {
    const text = ctx.render();
    result.todos.push(...ctx.todos);
    result.sdkImports.push(...sdkImports(ctx.file, ctx.drops));
    if (text !== ctx.file.getFullText())
      result.changed.push({
        file: ctx.file.getFilePath(),
        text: crlf.has(ctx.file) ? text.replaceAll('\n', '\r\n') : text
      });
  }
  if (!options.dryRun) {
    for (const {file: path, text} of result.changed) {
      const file = project.getSourceFileOrThrow(path);
      // ts-morph changes each line ending of a new text to this kind.
      project.manipulationSettings.set({
        newLineKind: crlf.has(file) ? NewLineKind.CarriageReturnLineFeed : NewLineKind.LineFeed
      });
      file.replaceWithText(text);
      // Not project.save(): it would also write the files that only changed to LF in memory.
      await file.save();
    }
  }
  return result;
}

/** A file with both line endings gets the more frequent one, and LF when they are equal. */
function hasMostlyCrlf(file: SourceFile): boolean {
  const text = file.getFullText();
  const crlf = text.split('\r\n').length - 1;
  return crlf > text.split('\n').length - 1 - crlf;
}
