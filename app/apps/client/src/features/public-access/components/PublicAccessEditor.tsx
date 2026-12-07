import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSchedules } from '~/features/schedules/hooks/useSchedules'
import { useCategories } from '~/features/songs/hooks/useCategories'
import { Button } from '~/ui/button'
import { Checkbox } from '~/ui/checkbox'
import { useSavePublicAccess } from '../hooks/usePublicPage'
import type { PublicAccess } from '../service/publicAccess'

/** Programs a page shows at most (the service keeps ten). */
const MAX_PROGRAMS = 10

interface PublicAccessEditorProps {
  access: PublicAccess
  onDone: () => void
}

const toggle = (ids: number[], id: number, on: boolean) =>
  on ? [...ids, id] : ids.filter((other) => other !== id)

/**
 * The Public user's permissions, as what anyone may see: the songs (all,
 * or chosen categories) and the chosen programs. Nothing is public until
 * it is ticked here.
 */
export function PublicAccessEditor({
  access,
  onDone,
}: PublicAccessEditorProps) {
  const { t } = useTranslation('settings')
  const categories = useCategories().data ?? []
  const programs = useSchedules().data ?? []
  const save = useSavePublicAccess()
  const [draft, setDraft] = useState<PublicAccess>(access)
  const songsOn = draft.songs !== null
  const chosen = draft.songs?.categoryIds ?? null

  const setCategories = (categoryIds: number[] | null) =>
    setDraft({ ...draft, songs: { categoryIds } })

  return (
    <div
      className="space-y-4 border-t border-line pt-4"
      data-testid="public-access-editor"
    >
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-fg">
          {t('sections.publicAccess.songs')}
        </legend>
        <Checkbox
          id="public-songs"
          checked={songsOn}
          onCheckedChange={(on) =>
            setDraft({ ...draft, songs: on ? { categoryIds: null } : null })
          }
          label={t('sections.publicAccess.songsOn')}
        />
        {songsOn && (
          <div className="space-y-2 pl-6">
            <label className="flex min-h-11 items-center gap-2 text-sm text-fg-body md:min-h-8">
              <input
                type="radio"
                name="public-songs-scope"
                checked={chosen === null}
                onChange={() => setCategories(null)}
                className="accent-primary"
                data-testid="public-songs-all"
              />
              {t('sections.publicAccess.allSongs')}
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm text-fg-body md:min-h-8">
              <input
                type="radio"
                name="public-songs-scope"
                checked={chosen !== null}
                onChange={() => setCategories([])}
                className="accent-primary"
                data-testid="public-songs-categories"
              />
              {t('sections.publicAccess.chosenCategories')}
            </label>
            {chosen !== null && (
              <div className="grid gap-1 pl-6 sm:grid-cols-2">
                {categories.map((category) => (
                  <Checkbox
                    key={category.id}
                    id={`public-category-${category.id}`}
                    checked={chosen.includes(category.id)}
                    onCheckedChange={(on) =>
                      setCategories(toggle(chosen, category.id, on))
                    }
                    label={category.name}
                    className="min-h-11 md:min-h-8"
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-fg">
          {t('sections.publicAccess.programs')}
        </legend>
        <p className="text-xs text-fg-hint">
          {t('sections.publicAccess.programsHint')}
        </p>
        {programs.length === 0 ? (
          <p className="text-sm text-fg-hint">
            {t('sections.publicAccess.noPrograms')}
          </p>
        ) : (
          <div className="grid gap-1 sm:grid-cols-2">
            {programs.map((program) => {
              const checked = draft.programIds.includes(program.id)
              return (
                <Checkbox
                  key={program.id}
                  id={`public-program-${program.id}`}
                  checked={checked}
                  disabled={!checked && draft.programIds.length >= MAX_PROGRAMS}
                  onCheckedChange={(on) =>
                    setDraft({
                      ...draft,
                      programIds: toggle(draft.programIds, program.id, on),
                    })
                  }
                  label={program.title}
                  className="min-h-11 md:min-h-8"
                />
              )
            })}
          </div>
        )}
      </fieldset>

      {save.error && (
        <p role="alert" className="text-xs font-medium text-fg">
          {t('sections.publicAccess.failed')}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          size="sm"
          className="max-md:min-h-11"
          disabled={save.isPending}
          onClick={() => save.mutate(draft, { onSuccess: onDone })}
          data-testid="public-access-save"
        >
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          {t('sections.publicAccess.save')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="max-md:min-h-11"
          onClick={onDone}
        >
          {t('sections.churchProfile.cancel')}
        </Button>
      </div>
    </div>
  )
}
