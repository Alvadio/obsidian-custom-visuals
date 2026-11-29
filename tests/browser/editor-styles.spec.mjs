import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/editor");
  await expect(page.locator("#quote")).toHaveClass(/cv-quote-content/);
});

test("basic text indentation and quote offsets override host inline styles", async ({ page }) => {
  const values = await page.evaluate(() => {
    const quote = document.getElementById("quote");
    const style = getComputedStyle(quote);
    return { paragraph: getComputedStyle(document.getElementById("paragraph")).textIndent,
      inset: parseFloat(quote.style.getPropertyValue("--cv-quote-marker-inset")),
      padding: parseFloat(style.paddingInlineStart), indent: parseFloat(style.textIndent),
      markerMargin: parseFloat(getComputedStyle(quote.firstElementChild).marginInlineEnd),
    };
  });
  expect(values.paragraph).toBe("20px");
  expect(values.inset).toBeGreaterThan(0);
  expect(values.padding).toBeCloseTo(values.inset, 2);
  expect(values.indent).toBeCloseTo(-values.inset, 2);
  expect(values.markerMargin).toBe(20);
});

test("quote flags distinguish content, borders, and empty markers and react to edits", async ({ page }) => {
  await expect(page.locator("#quote")).toHaveClass(/cv-quote-text/);
  await expect(page.locator("#empty-quote")).not.toHaveClass(/cv-quote-(?:content|text)/);
  await expect(page.locator("#border-quote")).toHaveClass(/cv-quote-text/);
  await expect(page.locator("#border-quote")).not.toHaveClass(/cv-quote-content/);
  await page.locator("#quote > span:not(.cm-formatting-quote)").evaluate((element) => element.remove());
  await expect(page.locator("#quote")).not.toHaveClass(/cv-quote-(?:content|text)/);
  expect(await page.locator("#quote").evaluate((element) => getComputedStyle(element).textIndent)).toBe("-40px");
});

test("heading code flags preserve spacing and update after code is removed", async ({ page }) => {
  for (const id of ["reading-code", "editor-code"]) {
    await expect(page.locator(`#${id}`)).toHaveClass(/cv-heading-code/);
    expect(await page.locator(`#${id}`).evaluate((element) => {
      const style = getComputedStyle(element);
      return parseFloat(style.lineHeight) / parseFloat(style.fontSize);
    })).toBeCloseTo(1.35, 2);
  }
  await expect(page.locator("#reading-plain")).not.toHaveClass(/cv-heading-code/);
  expect(await page.locator("#editor-code .cm-inline-code").evaluate((element) => parseFloat(getComputedStyle(element).fontSize))).toBeCloseTo(12.8, 1);
  await page.evaluate(() => {
    document.querySelector("#editor-code .cm-inline-code").remove();
    document.querySelector("#reading-code code").remove();
    window.editorFixture.processReading();
  });
  await expect(page.locator("#editor-code")).not.toHaveClass(/cv-heading-code/);
  await expect(page.locator("#reading-code")).not.toHaveClass(/cv-heading-code/);
});

test("disposal removes markers and queued measurements cannot restore them", async ({ page }) => {
  await page.evaluate(async () => {
    document.querySelector("#quote .cm-quote:not(.cm-formatting-quote)").textContent = "Updated";
    await Promise.resolve(); // Let the mutation observer queue a measurement.
    window.editorFixture.destroy();
    window.editorFixture.clearReading();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(page.locator(".cv-heading-code, .cv-quote-content, .cv-quote-text")).toHaveCount(0);
  expect(await page.locator("#quote").evaluate((element) => element.style.getPropertyValue("--cv-quote-marker-inset"))).toBe("");
  expect(await page.locator("#quote").evaluate((element) => element.style.textIndent)).toBe("-40px");
});
