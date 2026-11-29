import { test, expect } from "@playwright/test";

const state = (page) => page.getByTestId("state").textContent().then(JSON.parse);
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("combobox", { name: "Preset" })).toBeVisible();
});

test("Tab order, reverse traversal, and visible keyboard focus", async ({ page }) => {
  const controls = [page.getByRole("combobox", { name: "Preset" }), page.getByRole("switch", { name: "Controlled switch" }),
    page.getByRole("button", { name: "Reset Body Font Size to 14px" }), page.getByRole("slider"),
    page.getByRole("button", { name: "Select First" })];
  for (const control of controls) {
    await page.keyboard.press("Tab");
    await expect(control).toBeFocused();
    expect(await control.evaluate((element) => element.matches(":focus-visible")
      && getComputedStyle(element).outlineStyle !== "none"
      && parseFloat(getComputedStyle(element).outlineWidth) > 0)).toBe(true);
  }
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("slider")).toBeFocused();
});

test("select supports arrows, Enter, Escape, and focus restoration", async ({ page }) => {
  const trigger = page.getByRole("combobox", { name: "Preset" });
  await trigger.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText(/Third/);
  await expect(trigger).toBeFocused();
  await expect.poll(() => state(page)).toMatchObject({ selected: "third", changes: 1 });
  await trigger.press("Enter");
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await state(page)).toMatchObject({ selected: "third", changes: 1 });
});

test("select responds to pointer selection and external controlled updates", async ({ page }) => {
  const trigger = page.getByRole("combobox", { name: "Preset" });
  await trigger.click();
  await page.getByRole("option", { name: "Second", exact: true }).click();
  await expect(trigger).toHaveText("Second");
  await page.getByRole("button", { name: "Select First" }).click();
  await expect(trigger).toHaveText("First");
  expect(await state(page)).toMatchObject({ selected: "first", changes: 1 });
});

test("Space toggles the switch without moving focus", async ({ page }) => {
  const toggle = page.getByRole("switch", { name: "Controlled switch" });
  await toggle.press("Space");
  await expect(toggle).toBeChecked();
  await expect(toggle).toBeFocused();
  await toggle.press("Space");
  await expect(toggle).not.toBeChecked();
  expect(await state(page)).toMatchObject({ enabled: false });
});

test("slider keyboard changes commit, clamp to bounds, and reset", async ({ page }) => {
  const slider = page.getByRole("slider");
  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "15");
  await expect.poll(() => state(page)).toMatchObject({ size: 15, commits: 1 });
  await slider.press("Home");
  await slider.press("ArrowLeft");
  await expect(slider).toHaveAttribute("aria-valuenow", "10");
  await slider.press("End");
  await slider.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "20");
  await page.getByRole("button", { name: "Reset Body Font Size to 14px" }).click();
  await expect(slider).toHaveAttribute("aria-valuenow", "14");
  expect(await state(page)).toMatchObject({ size: 14 });
});

test("dragging the slider updates continuously and commits on release", async ({ page }) => {
  const slider = page.getByRole("slider");
  const thumb = await slider.boundingBox();
  const track = await page.locator(".cv-ui-slider-control").boundingBox();
  await page.mouse.move(thumb.x + thumb.width / 2, thumb.y + thumb.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width * 0.8, track.y + track.height / 2, { steps: 8 });
  await expect.poll(async () => (await state(page)).size).toBeGreaterThan(14);
  expect((await state(page)).commits).toBe(0);
  await page.mouse.up();
  await expect.poll(async () => (await state(page)).commits).toBe(1);
});

test("uncontrolled Edit preset card keeps its state and keyboard focus through parent renders", async ({ page }) => {
  const card = page.getByRole("switch", { name: "Edit preset" });
  await expect(card).toBeChecked();
  await expect(card).toHaveClass(/cv-ui-switch-card/);
  await expect(card.locator('.cv-panel-label-icon[aria-hidden="true"]')).toHaveCount(1);
  await card.press("Space");
  await expect(card).not.toBeChecked();
  await expect(card).toBeFocused();
  expect(await card.evaluate((el) => el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"
    && parseFloat(getComputedStyle(el).outlineWidth) > 0)).toBe(true);
  await page.getByRole("slider").press("ArrowRight");
  await expect(card).not.toBeChecked();
  await card.press("Space");
  await expect(card).toBeChecked();
  expect(await state(page)).toMatchObject({ cardEnabled: true, cardChanges: 2 });
});

test("uncontrolled font select retains keyboard and pointer selections through parent renders", async ({ page }) => {
  const trigger = page.getByRole("combobox", { name: "Text Font" });
  await expect(trigger).toHaveText("Serif");
  await trigger.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText("Mono");
  await expect(trigger).toBeFocused();
  await page.getByRole("slider").press("ArrowRight");
  await expect(trigger).toHaveText("Mono");
  expect(await state(page)).toMatchObject({ font: "mono", fontChanges: 1 });
  await trigger.click();
  await page.getByRole("option", { name: "Serif", exact: true }).click();
  await expect(trigger).toHaveText("Serif");
  await trigger.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("End");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveText("Serif");
  expect(await state(page)).toMatchObject({ font: "serif", fontChanges: 2 });
});
