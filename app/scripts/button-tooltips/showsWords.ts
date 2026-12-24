import ts from 'typescript'

import { findAttribute, stringValues } from './jsx'

/** As the tooltip sees it (ui/tooltip/visibleWords.ts): "A+" or "×" is a symbol. */
const WORD = /\p{L}{2}|\p{N}/u
/** Read by screen readers only, or gone at some window width. */
const UNSEEN_CLASS = /(^|[\s:])(hidden|sr-only)(\s|$)/
/** `{icon}`, `{leadingIcon}`, `{<Icon />}`: names that hold a picture. */
const PICTURE_NAME = /icon|glyph|spinner|avatar|logo|image|thumbnail/i

function isUnseen(tag: ts.JsxOpeningLikeElement): boolean {
  const className = findAttribute(tag, 'className')
  return (
    !!className && stringValues(className).some((v) => UNSEEN_CLASS.test(v))
  )
}

/**
 * Whether this part of a button's content always puts words on screen. A
 * component drawn without children counts as a picture, as an icon is.
 */
export function showsWords(node: ts.Node): boolean {
  if (ts.isJsxText(node) || ts.isStringLiteralLike(node))
    return WORD.test(node.text)
  if (ts.isJsxElement(node))
    return !isUnseen(node.openingElement) && node.children.some(showsWords)
  if (ts.isJsxSelfClosingElement(node)) return false
  if (ts.isJsxFragment(node)) return node.children.some(showsWords)
  if (ts.isJsxExpression(node))
    return !!node.expression && showsWords(node.expression)
  if (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node))
    return showsWords(node.expression)
  if (ts.isConditionalExpression(node))
    return showsWords(node.whenTrue) && showsWords(node.whenFalse)
  if (ts.isBinaryExpression(node)) {
    if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
      return false
    return showsWords(node.right) || showsWords(node.left)
  }
  if (node.kind === ts.SyntaxKind.NullKeyword) return false
  // `t('fields.useCustomIcon')` is words: a call goes by what it calls.
  const named = ts.isCallExpression(node) ? node.expression : node
  return !PICTURE_NAME.test(named.getText())
}
