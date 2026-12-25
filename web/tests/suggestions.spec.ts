import { expect, test, type Page } from "@playwright/test";

const suggestions = (page: Page) => page.locator(".suggest-widget.visible");
const row = (page: Page, name: string) =>
  suggestions(page).locator(".monaco-list-row", { hasText: name }).first();

test("the editor suggests values, arguments and references as they are typed", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage["terradock.autosave"] = "off";
    localStorage["terradock.view"] = "architecture";
  });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Vista del proyecto" })
    .getByRole("button", { name: "Código" })
    .click();
  const editor = page.getByRole("textbox", { name: /^Código Terraform/ });
  await editor.focus();
  await editor.press("ControlOrMeta+A");
  await editor.press("Delete");

  // The type of the resource, without its closing quote.
  await page.keyboard.type('resource "aws_ins');
  await expect(row(page, "aws_instance")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type(' "web" {\n  instance_t');
  await expect(row(page, "instance_type")).toBeVisible();
  await page.keyboard.press("Enter");
  // The sizes come right after the argument, and "t3." leaves its family.
  await expect(row(page, "t3.micro")).toBeVisible();
  await page.keyboard.type('"t3.');
  await expect(row(page, "t3.micro")).toContainText("2 vCPU · 1 GiB");
  await expect(row(page, "t4g.micro")).toHaveCount(0);
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/app-t3.png` });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(suggestions(page)).toHaveCount(0);
  await expect(page.locator(".view-lines")).toContainText(
    'instance_type = "t3.micro"',
  );

  // Another block: the rest of the word is faded, and Tab writes it.
  const faded = page.locator('.view-lines [class*="ghost-text"]');
  await page.keyboard.type("\n}\nreso");
  await expect(faded.filter({ hasText: "urce" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(suggestions(page)).toBeVisible();
  await page.keyboard.type("aws_vp");
  await expect(faded.filter({ hasText: /^c$/ })).toBeVisible();
  await page.keyboard.press("Tab");
  // Its name is selected: writing replaces it.
  await page.keyboard.type("main");
  await expect(page.locator(".view-lines")).toContainText(
    'resource "aws_vpc" "main" {',
  );
  expect(errors).toEqual([]);
});

test("typing on a busy computer loses no letter", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage["terradock.autosave"] = "off";
    localStorage["terradock.view"] = "split";
  });
  await page.goto("/");
  const editor = page.getByRole("textbox", { name: /^Código Terraform/ });
  await editor.focus();
  await editor.press("ControlOrMeta+A");
  await editor.press("Delete");
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 12 });
  const text = `#${"uno-dos-tres-cuatro-cinco-seis-".repeat(5)}fin`;
  await page.keyboard.type(text);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await expect(page.locator(".view-lines")).toHaveText(text);
});
