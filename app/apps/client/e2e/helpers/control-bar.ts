import { expect, type Page } from '@playwright/test'

/** Every button and tab of the page's bar and of the mixer's own row is whole inside it, and none is over another. */
export async function expectBarsWhole(page: Page): Promise<void> {
  for (const id of ['mixing-control-bar', 'mixer-bar']) {
    const bar = page.getByTestId(id)
    await expect(async () => {
      const edge = await bar.boundingBox()
      if (!edge) throw new Error(`${id} is not visible`)
      const boxes: { x: number; y: number; width: number }[] = []
      for (const button of await bar
        .locator('button:visible, [role=tab]:visible')
        .all()) {
        const box = await button.boundingBox()
        if (box) boxes.push(box)
      }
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
