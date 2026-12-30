import { existsSync, readFileSync } from 'node:fs'

import {
  AFFECTED_RULES,
  NO_TESTS_NEEDED,
  type UnitSuite,
} from './affectedRules'
import { featureKeyOf } from './featureKeysOf'
import { importedFiles } from './importedFiles'
import { E2E_PREFIX, REPO_ROOT } from './repoPaths'
import { specsNamedAfter } from './specsNamedAfter'

export interface AffectedSelection {
  /** Spec file (repo-relative) → why it runs. */
  specs: Map<string, string[]>
  /** The @smoke set runs too: a changed file maps to no spec, or runs every screen. */
  smoke: string[]
  unit: Set<UnitSuite>
  /** Changed files that need no tests (docs, agent settings). */
  skipped: string[]
}

/** An API path a server file serves, up to its first segment: `/api/schedules`. */
const API_PATH = /\/api\/[a-z][a-z-]+/g
/** An API more specs call than this says nothing about which ones a change touches. */
const MAX_API_CALLERS = 15
/**
 * A file more specs import than this is the suite's own plumbing (the config,
 * the server fixtures): every spec depends on it, so a task runs @smoke for
 * it and the release's full run covers the rest.
 */
const MAX_IMPORTERS = 40

/** A file's own name as a feature: `src/ui/select/Select.tsx` → `select`. */
const fileStem = (path: string) =>
  (path.split('/').pop() ?? '')
    .replace(/\..*$/, '')
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()

/**
 * The specs and kept unit tests that cover `changed` (repo-relative paths),
 * by, in turn: the spec itself, the specs importing the file, the rules of
 * affectedRules.ts, specs naming the file's path, and specs named after its
 * feature (folder) or its own name. A file none of these claim brings in the
 * @smoke set, unless it needs no tests at all.
 */
export function selectAffected(
  changed: string[],
  specFiles: string[],
): AffectedSelection {
  const selection: AffectedSelection = {
    specs: new Map(),
    smoke: [],
    unit: new Set(),
    skipped: [],
  }
  const add = (spec: string, why: string) => {
    const reasons = selection.specs.get(spec) ?? []
    if (!reasons.includes(why)) reasons.push(why)
    selection.specs.set(spec, reasons)
  }

  const known = new Map<string, string[]>()
  const importers = new Map<string, string[]>()
  const sources = new Map<string, string>()
  for (const spec of specFiles) {
    for (const file of importedFiles(`${REPO_ROOT}${spec}`, known)) {
      const path = file.slice(REPO_ROOT.length)
      importers.set(path, [...(importers.get(path) ?? []), spec])
    }
    sources.set(spec, readFileSync(`${REPO_ROOT}${spec}`, 'utf8'))
  }

  for (const file of changed) {
    let claimed = false
    const claim = (specs: string[], why: string) => {
      for (const spec of specs) add(spec, why)
      if (specs.length > 0) claimed = true
    }

    if (specFiles.includes(file)) claim([file], 'changed')
    const importing = (importers.get(file) ?? []).filter((s) => s !== file)
    const toSmoke = () => {
      if (!selection.smoke.includes(file)) selection.smoke.push(file)
    }
    if (importing.length > MAX_IMPORTERS) toSmoke()
    else claim(importing, `imports ${file}`)
    // A rule knows the file, and the suite's own files are found by their
    // importers: names alone would only add noise.
    let ruled = file.startsWith(E2E_PREFIX)
    for (const rule of AFFECTED_RULES) {
      if (!rule.files.test(file)) continue
      const specs = specFiles.filter(
        (spec) =>
          rule.specs?.test(spec.split('/').pop() ?? '') ||
          rule.using?.test(sources.get(spec) ?? ''),
      )
      const why = `rule ${rule.files.source.slice(0, 40)}… for ${file}`
      if (rule.addsToNames) {
        for (const spec of specs) add(spec, why)
        continue
      }
      ruled = true
      claim(specs, why)
      if (rule.unit) {
        selection.unit.add(rule.unit)
        claimed = true
      }
      if (rule.smoke) toSmoke()
    }
    // A spec that reads the file by its path (a fixture, a script it runs);
    // a doc's path in a spec is only text.
    const tail = file.split('/').slice(-2).join('/')
    if (
      tail.includes('/') &&
      !/\.(ts|tsx)$/.test(file) &&
      !NO_TESTS_NEEDED.test(file)
    ) {
      claim(
        specFiles.filter((spec) => sources.get(spec)?.includes(tail)),
        `names ${tail}`,
      )
    }
    const feature = ruled ? undefined : featureKeyOf(file)
    if (feature) {
      claim(specsNamedAfter(feature, specFiles, true), `feature ${feature}`)
    }
    // A doc's name, like its path, is only text (docs/screenshots/bible.png).
    const stem = fileStem(file)
    if (
      !ruled &&
      !NO_TESTS_NEEDED.test(file) &&
      stem.length > 3 &&
      !/^(index|types?|utils?|constants?)$/.test(stem)
    ) {
      claim(specsNamedAfter(stem, specFiles, false), `named ${stem}`)
    }

    // Else a spec calling an API the changed server file serves, unless
    // most of the suite calls it (`/api/songs`).
    if (
      !claimed &&
      file.startsWith('app/apps/server/src/') &&
      existsSync(`${REPO_ROOT}${file}`)
    ) {
      const paths = new Set(
        readFileSync(`${REPO_ROOT}${file}`, 'utf8').match(API_PATH) ?? [],
      )
      for (const path of paths) {
        const callers = specFiles.filter((spec) =>
          sources.get(spec)?.includes(path),
        )
        if (callers.length <= MAX_API_CALLERS) claim(callers, `calls ${path}`)
      }
    }

    if (!claimed && !selection.smoke.includes(file)) {
      if (NO_TESTS_NEEDED.test(file)) selection.skipped.push(file)
      else toSmoke()
    }
  }
  return selection
}
