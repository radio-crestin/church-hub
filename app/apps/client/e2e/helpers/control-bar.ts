import { expect, type Page } from '@playwright/test'

/** Every button and tab the Mixer's control bar shows is whole inside it, and none is over another. */
export async function expectBarWhole(page: Page): Promise<void> {
  const bar = page.getByTestId('mixing-control-bar')
  await expect(async () => {
    const edge = await bar.boundingBox()
    if (!edge) throw new Error('the control bar is not visible')
    const boxes: { x: number; y: number; width: number }[] = []
    for (const button of await bar
      .locator('button:visible, [role=tab]:visible')
      .all()) {
      const box = await button.boundingBox()
      if (box) boxes.push(box)
    }
    expect(boxes.length).toBeGreaterThanOrEqual(8)
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(edge.x)
      expect(box.x + box.width).toBeLessThanOrEqual(edge.x + edge.width)
      const covered = boxes.filter(
        (other) =>
          other !== box &&
          Math.abs(other.y - box.y) < 4 &&
          other.x < box.x + box.width - 1 &&
          box.x < other.x + other.width - 1,
      )
      expect(covered).toEqual([])
    }
  }).toPass({ timeout: 15_000 })
}
