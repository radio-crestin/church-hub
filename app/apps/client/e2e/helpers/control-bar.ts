import { expect, type Page } from '@playwright/test'

/** Every button and tab of the page's bar and of the mixer's own row is whole inside it, and none is over another. */
export async function expectBarsWhole(page: Page): Promise<void> {
  for (const id of ['mixing-control-bar', 'mixer-bar']) {
    const bar = page.getByTestId(id)
    await expect(async () => {
      const edge = await bar.boundingBox()
      if (!edge) throw new Error(`${id} is not visible`)
      // All in one moment: measured one by one, one that goes in More
      // meanwhile would be waited for until the time is up.
      const boxes = await bar
        .locator('button:visible, [role=tab]:visible')
        .evaluateAll((all) =>
          all.map((button) => {
            const { x, y, width } = button.getBoundingClientRect()
            return { x, y, width }
          }),
        )
      // A virtual mixer's own row has the fewest: its switch, Mix, Backup and the profile.
      expect(boxes.length, id).toBeGreaterThanOrEqual(4)
      for (const box of boxes) {
        expect(box.x, id).toBeGreaterThanOrEqual(edge.x)
        expect(box.x + box.width, id).toBeLessThanOrEqual(edge.x + edge.width)
        const covered = boxes.filter(
          (other) =>
            other !== box &&
            Math.abs(other.y - box.y) < 4 &&
            other.x < box.x + box.width - 1 &&
            box.x < other.x + other.width - 1,
        )
        expect(covered, id).toEqual([])
      }
    }).toPass({ timeout: 15_000 })
  }
}
