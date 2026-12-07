import type { PublicProgram } from '../service/churchPage'

/** The programs the church made public: each with its items in order. */
export function ChurchPrograms({ programs }: { programs: PublicProgram[] }) {
  return (
    <div className="space-y-3" data-testid="church-programs">
      {programs.map((program, index) => (
        <section
          key={index}
          className="rounded-xl border border-line bg-panel p-4"
          data-testid="church-program"
        >
          <h2 className="text-base font-semibold text-fg">{program.title}</h2>
          <ol className="mt-3 space-y-2">
            {program.items.map((item, position) => (
              <li key={position} className="flex gap-3 text-sm text-fg-body">
                <span className="w-5 shrink-0 text-right tabular-nums text-fg-hint">
                  {position + 1}
                </span>
                <span>{item.title}</span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}
