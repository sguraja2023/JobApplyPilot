import { expect, test } from "@playwright/test";

test("dashboard loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "JobApplyPilot" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Import/i })).toBeVisible();
});

test("dashboard avoids horizontal overflow on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const hasHorizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );

  expect(hasHorizontalOverflow).toBe(false);
});
