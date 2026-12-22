// Lists named functions under src/ whose JSDoc does not meet the "Code rules" of AGENTS.md
// (T-046). Exits with 1 when any is found. Inline callbacks and message table entries are exempt.
// Usage: npm run jsdoc:check
import ts from 'typescript'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url)).replaceAll('\\', '/')

const VOID_RETURNS = new Set(['void', 'never', 'undefined', 'Promise<void>'])
const WRAPPERS = new Set(['useCallback', 'memo', 'forwardRef'])

/**
 * Whether a property is an inline callback: in an object passed to a call or `new`, or spread.
 * @param node Any syntax node.
 * @returns True when the rule exempts it.
 */
function isInlineCallback(node) {
  if (!ts.isPropertyAssignment(node)) return false
  let holder = node.parent.parent
  while (ts.isParenthesizedExpression(holder) || ts.isConditionalExpression(holder)) holder = holder.parent
  return ts.isCallExpression(holder) || ts.isNewExpression(holder) || ts.isSpreadAssignment(holder)
}

/**
 * Whether a property is a sentence in a message table; `messages.ts` types its shape.
 * @param node Any syntax node.
 * @returns True when the rule exempts it.
 */
function isMessageEntry(node) {
  return ts.isPropertyAssignment(node) && /\/src\/ui\/i18n\/(th|en)\.ts$/.test(node.getSourceFile().fileName)
}

/**
 * The function behind parentheses, type assertions, `!` and the React wrappers.
 * @param value An initializer.
 * @returns The arrow or function expression, or null.
 */
function functionIn(value) {
  if (!value) return null
  if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) return value
  if (ts.isCallExpression(value)) {
    return WRAPPERS.has(value.expression.getText()) ? functionIn(value.arguments[0]) : null
  }
  const wraps =
    ts.isParenthesizedExpression(value) ||
    ts.isAsExpression(value) ||
    ts.isSatisfiesExpression(value) ||
    ts.isNonNullExpression(value)
  return wraps ? functionIn(value.expression) : null
}

/**
 * The named function a node declares, if any.
 * @param node Any syntax node.
 * @returns The function, its name and the node that carries its JSDoc, or null.
 */
function namedFunction(node) {
  if (
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isConstructorDeclaration(node) ||
    ts.isGetAccessor(node) ||
    ts.isSetAccessor(node)
  ) {
    return node.body ? { fn: node, name: node.name?.getText() ?? 'constructor or default', host: node } : null
  }
  const holds =
    ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node) || ts.isPropertyAssignment(node)
  if (!holds) return namedExpression(node)
  const fn = functionIn(node.initializer)
  return fn && !isInlineCallback(node) && !isMessageEntry(node) ? { fn, name: node.name.getText(), host: node } : null
}

/**
 * A function expression with its own name that no declaration holds, as in `f(function g() {})`.
 * @param node Any syntax node.
 * @returns The function, its name and itself as the JSDoc carrier, or null.
 */
function namedExpression(node) {
  if (!ts.isFunctionExpression(node) || !node.name) return null
  // One that initializes a declaration is reported there.
  if (node.parent.initializer === node) return null
  return { fn: node, name: node.name.getText(), host: node }
}

/**
 * Whether a function body has a `throw` of its own, outside nested functions.
 * @param body The function body.
 * @returns True when it throws explicitly.
 */
function throwsExplicitly(body) {
  if (ts.isThrowStatement(body)) return true
  // A `throw` in a `try` with a `catch` does not leave the function.
  if (ts.isTryStatement(body) && body.catchClause) {
    return throwsExplicitly(body.catchClause) || (!!body.finallyBlock && throwsExplicitly(body.finallyBlock))
  }
  return ts.forEachChild(body, (child) => !ts.isFunctionLike(child) && throwsExplicitly(child)) === true
}

/**
 * Whether the function gives a value that `@returns` must describe.
 * @param checker The program's type checker.
 * @param fn The function.
 * @returns False for constructors, accessors and functions that give nothing back.
 */
function needsReturns(checker, fn) {
  if (ts.isConstructorDeclaration(fn) || ts.isAccessor(fn)) return false
  const type = checker.getReturnTypeOfSignature(checker.getSignatureFromDeclaration(fn))
  return !VOID_RETURNS.has(checker.typeToString(type))
}

/**
 * Whether the `@param` tags do not match the parameters.
 * @param fn The function.
 * @param tags Its JSDoc tags.
 * @returns True when a parameter has no tag, or a tag names no parameter.
 */
function paramsMismatch(fn, tags) {
  const names = tags.filter(ts.isJSDocParameterTag).map((tag) => tag.name.getText())
  const params = fn.parameters.filter((param) => param.name.getText() !== 'this')
  const plain = params.filter((param) => ts.isIdentifier(param.name)).map((param) => param.name.text)
  if (plain.some((name) => !names.includes(name))) return true
  // A destructured parameter may be tagged under any name, so only the count can be checked.
  if (plain.length < params.length) return names.filter((name) => !name.includes('.')).length < params.length
  return names.some((name) => !name.includes('.') && !plain.includes(name))
}

/**
 * What one function's JSDoc lacks.
 * @param checker The program's type checker.
 * @param found The function and the node that carries its JSDoc.
 * @returns The missing parts; empty when the JSDoc is complete.
 */
function missingParts(checker, { fn, host }) {
  const docs = ts.getJSDocCommentsAndTags(host).filter(ts.isJSDoc)
  if (docs.length === 0) return ['doc']
  const tags = ts.getJSDocTags(host)
  const has = (name) => tags.some((tag) => tag.tagName.text === name)
  const missing = []
  if (!docs.some((doc) => ts.getTextOfJSDocComment(doc.comment)?.trim())) missing.push('description')
  if (paramsMismatch(fn, tags)) missing.push('@param')
  if (needsReturns(checker, fn) && !has('returns')) missing.push('@returns')
  if (throwsExplicitly(fn.body) && !has('throws')) missing.push('@throws')
  if (tags.some((tag) => tag.typeExpression)) missing.push('no types in tags')
  return missing
}

const config = ts.getParsedCommandLineOfConfigFile(`${root}tsconfig.json`, {}, {
  ...ts.sys,
  onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
    throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
  },
})
const program = ts.createProgram(config.fileNames, config.options)
const checker = program.getTypeChecker()
const sources = program.getSourceFiles().filter((file) => file.fileName.startsWith(`${root}src/`))
const problems = []
let count = 0

/**
 * Checks every named function at or below `node`.
 * @param file The source file, for line numbers.
 * @param node Where to start.
 */
function visit(file, node) {
  const found = namedFunction(node)
  if (found) {
    count++
    const missing = missingParts(checker, found)
    if (missing.length > 0) {
      const line = file.getLineAndCharacterOfPosition(found.host.getStart()).line + 1
      problems.push(`${file.fileName.slice(root.length)}:${line} ${found.name}: ${missing.join(', ')}`)
    }
  }
  ts.forEachChild(node, (child) => visit(file, child))
}

for (const file of sources) visit(file, file)
if (problems.length > 0) console.log(problems.join('\n'))
console.log(`${sources.length} files, ${count} named functions, ${problems.length} with incomplete JSDoc`)
process.exitCode = problems.length > 0 ? 1 : 0
