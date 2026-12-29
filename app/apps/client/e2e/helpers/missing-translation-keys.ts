import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const LANGUAGES = ['en', 'ro'] as const
const PLURAL_SUFFIXES = ['_zero', '_one', '_two', '_few', '_many', '_other']

type LocaleKeys = Record<string, Set<string>>

function flattenKeys(node: unknown, prefix: string, keys: Set<string>) {
  for (const [name, value] of Object.entries(node as object)) {
    const key = prefix ? `${prefix}.${name}` : name
    if (value && typeof value === 'object') flattenKeys(value, key, keys)
    else keys.add(key)
  }
  return keys
}

function readLocale(localesDir: string, language: string): LocaleKeys {
  const namespaces: LocaleKeys = {}
  for (const file of readdirSync(join(localesDir, language))) {
    if (!file.endsWith('.json')) continue
    const json = JSON.parse(
      readFileSync(join(localesDir, language, file), 'utf8'),
    )
    namespaces[file.replace(/\.json$/, '')] = flattenKeys(json, '', new Set())
  }
  return namespaces
}

/** A key, its plural forms, or an object of keys (`returnObjects`). */
function hasKey(keys: Set<string> | undefined, key: string) {
  if (!keys) return false
  if (keys.has(key)) return true
  if (PLURAL_SUFFIXES.some((suffix) => keys.has(key + suffix))) return true
  for (const existing of keys) if (existing.startsWith(`${key}.`)) return true
  return false
}

function sourceFiles(dir: string, files: string[] = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) sourceFiles(path, files)
    else if (/\.tsx?$/.test(entry) && !entry.includes('.test.'))
      files.push(path)
  }
  return files
}

/**
 * Every translator a file declares — `const { t } = useTranslation('ns')` or
 * `{ t: tCommon } = useTranslation(['common'])` — with its default namespace
 * and where it is declared, so a call resolves to the nearest one above it.
 */
function translatorsIn(code: string) {
  const declaration =
    /\{\s*(?:[^}]*?\b)?t(?:\s*:\s*(\w+))?\s*(?:,[^}]*)?\}\s*=\s*useTranslation\(\s*(\[[^\]]*\]|'[^']*'|"[^"]*")?/g
  return [...code.matchAll(declaration)].map((match) => ({
    name: match[1] ?? 't',
    namespace: match[2]?.match(/['"]([^'"]+)['"]/)?.[1] ?? 'common',
    at: match.index ?? 0,
  }))
}

/**
 * The static `t('…')` keys the client uses that a locale file lacks, as
 * `<language>/<namespace>.json: <key> (<file>)`. Dynamic keys (template
 * strings, variables) cannot be checked and are skipped.
 */
/** Keys written with their namespace, wherever they stand: the settings' lists hold theirs with no `t()` around. */
const NAMESPACED_KEY = /(['"])([a-zA-Z_]+):([\w-]+(?:\.[\w-]+)+)\1/g

export function missingTranslationKeys(clientSrcDir: string): string[] {
  const localesDir = join(clientSrcDir, 'i18n/locales')
  const locales = Object.fromEntries(
    LANGUAGES.map((language) => [language, readLocale(localesDir, language)]),
  ) as Record<(typeof LANGUAGES)[number], LocaleKeys>

  const missing = new Set<string>()
  for (const file of sourceFiles(clientSrcDir)) {
    const code = readFileSync(file, 'utf8')
    for (const [, , namespace, key] of code.matchAll(NAMESPACED_KEY)) {
      for (const language of LANGUAGES) {
        const keys = locales[language][namespace]
        if (keys && !hasKey(keys, key))
          missing.add(
            `${language}/${namespace}.json: ${key} (${relative(clientSrcDir, file)})`,
          )
      }
    }
    const translators = translatorsIn(code)
    if (translators.length === 0) continue
    const names = [...new Set(translators.map((tr) => tr.name))].join('|')
    const call = new RegExp(
      `(?<![\\w.])(${names})\\(\\s*(['"])([\\w.:-]+)\\2\\s*(?:,\\s*(\\{[^)]*?\\}))?`,
      'g',
    )
    for (const match of code.matchAll(call)) {
      const translator = translators
        .filter((tr) => tr.name === match[1] && tr.at < (match.index ?? 0))
        .at(-1)
      if (!translator) continue
      let namespace =
        match[4]?.match(/\bns:\s*['"]([^'"]+)['"]/)?.[1] ?? translator.namespace
      let key = match[3]
      const [prefix, ...rest] = key.split(':')
      if (rest.length > 0 && locales.en[prefix]) {
        namespace = prefix
        key = rest.join(':')
      }
      for (const language of LANGUAGES) {
        if (!hasKey(locales[language][namespace], key)) {
          missing.add(
            `${language}/${namespace}.json: ${key} (${relative(clientSrcDir, file)})`,
          )
        }
      }
    }
  }
  return [...missing].sort()
}
