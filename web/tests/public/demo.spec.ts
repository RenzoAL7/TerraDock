import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { publishedPolicy } from "./policy";
import { isVisitCounter } from "./visits";

/** The diagram shows what the code says now. */
/** The parser has arrived, and the diagram is the one of the text. */
const ready = async (page: Page) => {
  await expect(page.locator('[data-parser="ready"]')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText("Diagrama al día con el código")).toBeVisible();
};
const codeOf = (page: Page) =>
  page.getByRole("textbox", { name: "Código Terraform del ejemplo" });
const node = (page: Page, id: string) => page.getByTestId(`node-${id}`);
const view = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Vista del proyecto" })
    .getByRole("button", { name })
    .click();
async function openExample(page: Page, name: RegExp) {
  await page.getByRole("button", { name: "Más opciones" }).click();
  await page.getByRole("button", { name: "Ejemplos" }).click();
  await page
    .getByRole("dialog", { name: "Explorar un ejemplo" })
    .getByRole("button", { name })
    .click();
}

test("real HCL and property edits update the diagram without sending code to a server", async ({
  page,
  context,
  baseURL,
}) => {
  const errors: string[] = [];
  const requests: { url: string; method: string }[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const counted: string[] = [];
  context.on("request", (request) => {
    if (isVisitCounter(request.url())) counted.push(request.postData() ?? "");
    else requests.push({ url: request.url(), method: request.method() });
  });
  await page.goto("/demo/");
  await ready(page);
  const editor = codeOf(page);
  const original = await editor.inputValue();
  await editor.fill(original.replace("t3.micro", "t3.small"));
  await expect(node(page, "aws_instance.api")).toContainText("t3.small");

  await view(page, "Arquitectura");
  await node(page, "aws_subnet.app").locator(".scope-heading").click();
  await page.getByLabel("cidr_block", { exact: true }).fill("10.0.3.0/24");
  await expect(node(page, "aws_subnet.app")).toContainText("10.0.3.0/24");
  await node(page, "aws_vpc.main").locator(".scope-heading").click();
  await page
    .getByLabel("enable_dns_support", { exact: true })
    .selectOption("false");
  await expect(
    page.getByRole("button", { name: "Deshacer", exact: true }),
  ).toHaveAttribute("title", /cambiar enable_dns_support/);
  await view(page, "Código");
  await expect(editor).toHaveValue(
    original
      .replace("t3.micro", "t3.small")
      .replace("10.0.1.0/24", "10.0.3.0/24")
      .replace("enable_dns_support = true", "enable_dns_support = false"),
  );
  expect(
    requests.some((request) => /\/parser[^/]*\.bin/.test(request.url)),
  ).toBe(true);
  expect(
    requests.every(
      (request) =>
        new URL(request.url).origin === new URL(baseURL!).origin &&
        request.method === "GET" &&
        !new URL(request.url).pathname.startsWith("/api"),
    ),
  ).toBe(true);
  expect(counted.join()).not.toMatch(/aws_|cidr_block|t3\./);
  expect(errors).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(
    await page.evaluate(() => [localStorage.length, sessionStorage.length]),
  ).toEqual([0, 0]);
});

test("the inspector explains the chosen block without any request", async ({
  page,
  context,
}) => {
  await page.goto("/demo/");
  await ready(page);
  await openExample(page, /^Aplicación web/);
  await view(page, "Arquitectura");
  await expect(node(page, "aws_lb.web")).toBeVisible();
  const requests: string[] = [];
  context.on("request", (request) => requests.push(request.url()));
  await node(page, "aws_lb.web").click();
  const explanation = page.getByRole("region", { name: "Qué es este bloque" });
  await expect(explanation).toContainText("Un balanceador de carga");
  await explanation.getByText("Saber más").click();
  await expect(explanation).toContainText(
    "Conecta con aws_subnet.public_a, aws_subnet.public_b.",
  );
  // The official pages open apart, and only if asked.
  for (const link of await explanation.getByRole("link").all()) {
    await expect(link).toHaveAttribute("href", /^https:\/\//);
    await expect(link).toHaveAttribute("target", "_blank");
  }
  expect(requests).toEqual([]);
});

test("everything works under the policy the site is published with", async ({
  page,
}) => {
  test.skip(
    Boolean(process.env.PUBLIC_BASE_URL),
    "The published site sends its own policy",
  );
  const policy = await publishedPolicy();
  await page.route("**/demo/", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "content-security-policy": policy,
      },
    });
  });
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/demo/");
  await ready(page);
  await openExample(page, /^Aplicación web/);
  await expect(node(page, "aws_lb.web")).toBeVisible();
  // The official icons are files here, not data: addresses.
  await expect
    .poll(() =>
      page
        .locator(".service-icon")
        .evaluateAll((icons) =>
          icons.every(
            (icon) =>
              (icon as HTMLImageElement).naturalWidth > 0 &&
              !(icon as HTMLImageElement).src.startsWith("data:"),
          ),
        ),
    )
    .toBe(true);
  await view(page, "Arquitectura");
  await node(page, "aws_instance.app_a").click();
  await page.getByRole("button", { name: "Crear recurso" }).click();
  await expect(
    page.getByRole("dialog", { name: "Crear recurso" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("it is the app's window: same views, diagram and tools", async ({
  page,
}) => {
  await page.goto("/demo/");
  await ready(page);
  await expect(
    page
      .getByRole("navigation", { name: "Vista del proyecto" })
      .getByRole("button"),
  ).toHaveText([
    "Arquitectura",
    "Código",
    "Dividir vista",
    "Análisis",
    "Emulador",
  ]);
  // Code on the left, diagram on the right, and they can be swapped.
  const left = async (selector: string) =>
    (await page.locator(selector).boundingBox())!.x;
  expect(await left(".editor-pane")).toBeLessThan(await left(".graph-surface"));
  await page
    .getByRole("button", { name: "Intercambiar código y diagrama" })
    .click();
  expect(await left(".graph-surface")).toBeLessThan(await left(".editor-pane"));
  await expect(page.getByRole("button", { name: "Ordenar" })).toBeVisible();
  // What it cannot do is not offered, and it says what needs the app.
  await expect(page.getByRole("button", { name: "Exportar" })).toHaveCount(0);
  await view(page, "Emulador");
  await expect(page.getByText(/no ejecuta Terraform/)).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: "Descargar la app" }),
  ).toHaveAttribute("href", "../#descargar");
  await openExample(page, /^Aplicación web/);
  await expect(node(page, "aws_lb.web")).toBeVisible();
  await view(page, "Análisis");
  await expect(
    page.getByText("Cumples 5 de 11 buenas prácticas"),
  ).toBeVisible();
  await page.getByText("Cierra SSH a internet").click();
  await expect(
    page.getByText(/cualquier persona puede intentar/),
  ).toBeVisible();
});

test("invalid HCL preserves the last valid diagram and computed values stay in the code", async ({
  page,
}) => {
  await page.goto("/demo/");
  await ready(page);
  const editor = codeOf(page);
  const original = await editor.inputValue();
  await editor.fill(original + '\nresource "aws_instance" "broken" {');
  await expect(page.getByText(/Hay errores de HCL/)).toBeVisible();
  await expect(page.locator(".demo-line.is-error")).not.toHaveCount(0);
  await expect(page.locator(".resource-node, .scope-node")).toHaveCount(4);
  await view(page, "Arquitectura");
  await node(page, "aws_instance.api").click();
  await expect(
    page.getByLabel("instance_type", { exact: true }),
  ).toBeDisabled();
  await page.getByText(/Hay errores de HCL/).click();
  await expect(page.getByText("ERROR DE HCL").first()).toBeVisible();

  await view(page, "Dividir vista");
  await editor.fill(original.replace('"t3.micro"', "var.instance_type"));
  await ready(page);
  await view(page, "Arquitectura");
  await expect(page.getByLabel("instance_type", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.locator(".code-property").filter({ hasText: "instance_type" }),
  ).toContainText("var.instance_type");
  await view(page, "Dividir vista");
  await editor.fill("");
  await expect(page.getByText(/no declara recursos todavía/)).toBeVisible();
  await page.getByRole("button", { name: "Reiniciar ejemplo" }).click();
  await expect(node(page, "aws_instance.api")).toBeVisible();
  await expect(editor).toHaveValue(original);
});

test("creating a resource appends it to main.tf, and it can be undone", async ({
  page,
}) => {
  await page.goto("/demo/");
  await ready(page);
  const editor = codeOf(page);
  const original = await editor.inputValue();
  await node(page, "aws_vpc.main").locator(".scope-heading").click();
  await page.getByRole("button", { name: "Crear recurso" }).click();
  const dialog = page.getByRole("dialog", { name: "Crear recurso" });
  await dialog.getByRole("button", { name: /^Subred/ }).click();
  const name = dialog.getByLabel("Nombre", { exact: true });
  await expect(name).toHaveValue("app_2");
  await name.fill("app");
  await expect(dialog.getByText("Ya existe aws_subnet.app.")).toBeVisible();
  await name.fill("db");
  await dialog.getByRole("button", { name: "Crear recurso" }).click();
  const created =
    original +
    '\nresource "aws_subnet" "db" {\n  vpc_id     = aws_vpc.main.id\n  cidr_block = "10.0.2.0/24"\n}\n';
  await expect(editor).toHaveValue(created);
  await expect(node(page, "aws_subnet.db")).toBeVisible();
  await expect(
    page.getByText("Se añadió aws_subnet.db al final de main.tf."),
  ).toBeVisible();
  // Its block is on screen and marked in the code.
  await expect(
    page.locator(".demo-line.linked-resource-line").first(),
  ).toBeInViewport();

  const canvas = page.getByTestId("architecture-canvas");
  await canvas.focus();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(editor).toHaveValue(original);
  await expect(node(page, "aws_subnet.db")).toHaveCount(0);
  await page.getByRole("button", { name: "Rehacer", exact: true }).click();
  await expect(editor).toHaveValue(created);
  await expect(node(page, "aws_subnet.db")).toBeVisible();
});

test("a new resource starts from the selected one, and a subnet is private or public", async ({
  page,
}) => {
  await page.goto("/demo/");
  await ready(page);
  const editor = codeOf(page);
  await editor.fill(
    [
      'resource "oci_core_vcn" "red" {\n  cidr_blocks = ["10.5.0.0/16"]\n}\n',
      'resource "aws_vpc" "one" {\n  cidr_block = "10.0.0.0/16"\n}\n',
      'resource "aws_vpc" "two" {\n  cidr_block = "10.1.0.0/16"\n}\n',
      'resource "aws_subnet" "app" {\n  vpc_id     = aws_vpc.two.id\n  cidr_block = "10.1.1.0/24"\n}\n',
    ].join("\n"),
  );
  await ready(page);
  await view(page, "Arquitectura");
  const create = page.getByRole("button", { name: "Crear recurso" });
  const dialog = page.getByRole("dialog", { name: "Crear recurso" });
  const code = dialog.locator("pre");

  // The VPC of the selected subnet, for what goes in a VPC.
  await node(page, "aws_subnet.app").locator(".scope-heading").click();
  await create.click();
  await dialog.getByRole("button", { name: /^Grupo de seguridad/ }).click();
  await expect(dialog.getByLabel("VPC (vpc_id)")).toHaveValue("aws_vpc.two.id");
  // Private is the default; the range is free in that VPC.
  await dialog.getByRole("button", { name: /^Subred/ }).click();
  const access = dialog.getByLabel("Acceso", { exact: true });
  await expect(access).toHaveValue("private");
  await expect(access).toHaveAccessibleDescription(/no reciben IP pública/);
  await expect(code).toContainText('"10.1.2.0/24"');
  await expect(code).not.toContainText("map_public_ip_on_launch");
  await access.selectOption("Pública");
  await expect(access).toHaveAccessibleDescription(/internet gateway/);
  await expect(code).toContainText("map_public_ip_on_launch = true");
  await page.keyboard.press("Escape");

  // The cloud of the selected resource, although there is another.
  await node(page, "oci_core_vcn.red").locator(".scope-heading").click();
  await create.click();
  await expect(
    dialog.getByRole("button", { name: "Oracle Cloud (OCI)" }),
  ).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: /^Subred/ }).click();
  await expect(code).toContainText("prohibit_public_ip_on_vnic = true");
  await expect(code).toContainText('"10.5.1.0/24"');
});

test("the diagram and the code follow each other", async ({ page }) => {
  await page.goto("/demo/");
  await ready(page);
  await openExample(page, /^Dos subredes/);
  await expect(node(page, "aws_instance.worker")).toBeVisible();
  const editor = codeOf(page);
  // Moving the reference moves the instance to the other subnet.
  await editor.fill(
    (await editor.inputValue()).replace(
      "subnet_id     = aws_subnet.app.id",
      "subnet_id     = aws_subnet.workers.id",
    ),
  );
  await expect(node(page, "aws_subnet.workers")).toContainText("2 recursos");

  // Diagram → code: the block is marked and scrolled into view.
  await node(page, "aws_subnet.workers").locator(".scope-heading").click();
  const linked = page.locator(".demo-line.linked-resource-line");
  await expect(linked.first()).toHaveText('resource "aws_subnet" "workers" {');
  await expect(linked.first()).toBeInViewport();
  // Code → diagram: the caret chooses the resource it is in.
  await page
    .locator(".demo-line")
    .filter({ hasText: "enable_dns_support" })
    .click({ force: true });
  await expect(linked.first()).toHaveText('resource "aws_vpc" "main" {');

  // From the inspector, the caret goes to the declaration.
  await view(page, "Arquitectura");
  await page.getByTitle("Abrir en el código").click();
  await expect(editor).toBeFocused();
  expect(
    await editor.evaluate((field: HTMLTextAreaElement) =>
      field.value.slice(field.selectionStart).split("\n", 1),
    ),
  ).toEqual(['resource "aws_vpc" "main" {']);
});

test("the text and its colored copy never drift apart", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto("/demo/");
  await ready(page);
  const editor = codeOf(page);
  const long = `# ${"palabra ".repeat(40)}\n# ${"x".repeat(300)}\n`;
  await editor.fill(long + (await editor.inputValue()) + "\n\n");
  // The field has no scroll of its own: the copy gave it all the height.
  const sizes = await editor.evaluate((field: HTMLTextAreaElement) => {
    const copy = field.previousElementSibling as HTMLElement;
    return { field: field.scrollHeight, copy: copy.offsetHeight };
  });
  expect(Math.abs(sizes.field - sizes.copy)).toBeLessThanOrEqual(1);
});

test("download contains the actual edited source and a reload starts a fresh demo", async ({
  page,
}) => {
  await page.goto("/demo/");
  await ready(page);
  const editor = codeOf(page);
  const original = await editor.inputValue();
  const modified =
    "# Prueba con acentos: edición 🌱\n" +
    original.replace("t3.micro", "t3.nano");
  await editor.fill(modified);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descargar .tf" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("terradock-demo.tf");
  expect(await readFile((await download.path())!, "utf8")).toBe(modified);
  await page.reload();
  await ready(page);
  await expect(editor).toHaveValue(original);
});

test("a failed parser download can be retried without losing text", async ({
  page,
  context,
}) => {
  await context.route("**/parser*.bin*", (route) => route.abort());
  await page.goto("/demo/");
  await expect(page.getByRole("alert")).toContainText("No se pudo iniciar");
  const editor = codeOf(page);
  const code = (await editor.inputValue()).replace("t3.micro", "t3.medium");
  await editor.fill(code);
  await expect(page.getByRole("alert")).toBeVisible();
  await context.unroute("**/parser*.bin*");
  await page.getByRole("button", { name: "Reintentar" }).click();
  await ready(page);
  await expect(node(page, "aws_instance.api")).toContainText("t3.medium");
  await expect(editor).toHaveValue(code);
});

test("the examples have their diagram before the parser arrives", async ({
  page,
  context,
}) => {
  let arrive = () => {};
  const held = new Promise<void>((resolve) => (arrive = resolve));
  await context.route("**/parser*.bin*", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/demo/");
  await expect(node(page, "aws_instance.api")).toBeVisible();
  await expect(page.getByText("Diagrama al día con el código")).toBeVisible();
  await openExample(page, /API en Google Cloud/);
  await expect(node(page, "google_cloud_run_v2_service.api")).toBeVisible();
  // What is written meanwhile waits for it.
  const editor = codeOf(page);
  await editor.fill('resource "aws_vpc" "later" {\n}\n');
  await expect(page.getByText("Leyendo el código…")).toBeVisible();
  await expect(node(page, "aws_vpc.later")).toHaveCount(0);
  arrive();
  await expect(node(page, "aws_vpc.later")).toBeVisible({ timeout: 30_000 });
});

for (const width of [320, 390, 768, 1440]) {
  test(`the demo works with the keyboard and fits ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/demo/");
    await ready(page);
    await page.evaluate(() => document.fonts.ready);
    const fits = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      );
    expect(await fits()).toBe(true);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Saltar al editor" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(codeOf(page)).toBeFocused();
    expect(await fits()).toBe(true);
    await view(page, "Arquitectura");
    await node(page, "aws_instance.api").click();
    await page.getByLabel("instance_type", { exact: true }).fill("t3.small");
    await expect(node(page, "aws_instance.api")).toContainText("t3.small");
    expect(await fits()).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`demo-${width}.png`) });
  });
}

test("says what it is, with its licenses and the way to the app", async ({
  page,
  request,
}) => {
  await page.goto("/demo/");
  await page.getByRole("button", { name: "Más opciones" }).click();
  await page.getByRole("button", { name: "Sobre esta demo" }).click();
  const about = page.getByRole("dialog", { name: "Sobre esta demo" });
  // scripts/anchors.test.mjs checks that this anchor exists in README.md.
  await expect(
    about.getByRole("link", { name: "Abrir tus archivos con la app local" }),
  ).toHaveAttribute(
    "href",
    "https://github.com/RenzoAL7/TerraDock#opción-2-descargarlo-para-usar-tus-archivos",
  );
  for (const name of [
    "licencias del analizador",
    "licencias del ordenado del diagrama",
    "iconos oficiales de AWS",
    "iconos oficiales de OCI",
    "licencias de fuentes",
  ]) {
    const url = await about
      .getByRole("link", { name })
      .evaluate((link: HTMLAnchorElement) => link.href);
    expect((await request.get(url)).status(), name).toBe(200);
  }
});

test("the editor suggests what can be written, under the published policy", async ({
  page,
}) => {
  if (!process.env.PUBLIC_BASE_URL) {
    const policy = await publishedPolicy();
    await page.route("**/demo/", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          "content-security-policy": policy,
        },
      });
    });
  }
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/demo/");
  await ready(page);
  await view(page, "Código");
  const editor = codeOf(page);
  const list = page.getByRole("listbox", { name: "Sugerencias" });
  const option = (name: string) =>
    list.getByRole("option", {
      name: new RegExp(`^${name.replace(".", "\\.")}`),
    });
  const original = await editor.inputValue();
  /** Leaves the caret after a text, which must be there. */
  const caretAfter = (text: string) =>
    editor.evaluate((field: HTMLTextAreaElement, text) => {
      const at = field.value.indexOf(text) + text.length;
      if (at < text.length) throw new Error(`no ${text}`);
      field.focus();
      field.setSelectionRange(at, at);
    }, text);

  // What is in the image of the request: "t3." opens its sizes downwards.
  await caretAfter('instance_type = "t3.micro');
  for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
  await page.keyboard.type(".");
  await expect(list.getByRole("option")).toHaveCount(7);
  await expect(option("t3.micro")).toContainText("2 vCPU · 1 GiB");
  await expect(option("t3.nano")).toHaveAttribute("aria-selected", "true");
  const line = (await page.locator(".demo-line.is-current").boundingBox())!;
  const box = (await list.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/demo-t3.png` });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(list).toBeHidden();
  await expect(editor).toHaveValue(original.replace("t3.micro", "t3.small"));
  await expect(node(page, "aws_instance.api")).toHaveCount(0);

  // Escape closes it, and the mouse chooses too.
  await page.keyboard.press("Control+Space");
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(list).toBeHidden();
  await page.keyboard.type("l");
  await expect(option("t3.small")).toBeVisible();
  await option("t3.small").click();
  await expect(editor).toHaveValue(original.replace("t3.micro", "t3.small"));
  await expect(editor).toBeFocused();

  // A new block, whose arguments come one after the other.
  await caretAfter(await editor.inputValue());
  await page.keyboard.type('\nresource "aws_sub');
  await option("aws_subnet").first().click();
  await page.keyboard.type(' "otra" {\n  vpc');
  await page.keyboard.press("Tab");
  await expect(option("aws_vpc.main.id")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("\n}\n");
  await expect(editor).toHaveValue(
    /resource "aws_subnet" "otra" \{\n {2}vpc_id = aws_vpc\.main\.id\n\}\n$/,
  );
  expect(errors).toEqual([]);
});

test("the address says which example is open", async ({ page }) => {
  const title = page.getByRole("heading", { level: 1 });
  await page.goto("/demo/#multicloud-backup");
  await ready(page);
  await expect(title).toHaveText("multicloud-backup");
  // Both clouds in the same diagram, joined by a reference.
  await view(page, "Arquitectura");
  await expect(node(page, "aws_lambda_function.copy")).toBeVisible();
  await expect(node(page, "oci_objectstorage_bucket.copies")).toBeVisible();

  await openExample(page, /^API sin servidores/);
  await expect(page).toHaveURL(/#serverless-api$/);
  await page.reload();
  await ready(page);
  await expect(title).toHaveText("serverless-api");

  await page.goto("/demo/#no-existe");
  await page.reload();
  await expect(title).toHaveText("payments-api");
});

for (const id of ["multicloud-web", "multicloud-database"]) {
  test(`the example ${id} has no errors`, async ({ page }) => {
    await page.goto(`/demo/#${id}`);
    await ready(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(id);
    await view(page, "Arquitectura");
    await expect(node(page, "aws_vpc.main")).toBeVisible();
    await expect(node(page, "oci_core_vcn.main")).toBeVisible();
    await expect(page.getByText("Hay errores de HCL.")).toHaveCount(0);
  });
}

test("the lesson checks each step while it is written", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: "Escribe tu primera red en cinco pasos" })
    .click();
  await expect(page).toHaveURL(/\/demo\/#primera-red$/);
  await ready(page);
  const lesson = page.getByRole("complementary", { name: "Lección" });
  const next = lesson.getByRole("button", { name: /^(Siguiente|Terminar)$/ });
  const title = (name: string) =>
    expect(lesson.getByRole("heading", { level: 2 })).toHaveText(name);
  await title("Crea la red");
  await expect(next).toBeDisabled();
  await expect(lesson.getByRole("button", { name: /^Paso 2/ })).toBeDisabled();

  // Written by hand, with a name of one's own and a mistake.
  const editor = codeOf(page);
  const typed = (range: string) =>
    `resource "aws_vpc" "mi_red" {\n  cidr_block = "${range}"\n}\n`;
  await editor.fill('resource "aws_vpc" "mi_red" {\n');
  await expect(lesson.getByRole("status")).toContainText("sin terminar");
  await editor.fill(typed("10.0.0.0/8"));
  await expect(lesson.getByRole("status")).toContainText("de /16 a /28");
  await expect(next).toBeDisabled();
  await editor.fill(typed("10.0.0.0/16"));
  await expect(node(page, "aws_vpc.mi_red")).toBeVisible();
  await next.click();

  // The rest, with the solution: it uses that name.
  for (const name of [
    "Haz sitio: una subred",
    "Abre una puerta a internet",
    "Indica el camino",
    "Pon un servidor",
  ]) {
    await title(name);
    await expect(next).toBeDisabled();
    await lesson.getByText("Ver la solución").click();
    await lesson.getByRole("button", { name: "Escribirlo por mí" }).click();
    await expect(next).toBeEnabled();
    await next.click();
  }
  await title("Tu red está completa");
  await expect(editor).toHaveValue(/vpc_id = aws_vpc\.mi_red\.id/);
  // All of it is in view, inside the outline of its cloud.
  await expect(page.getByTestId("cloud-aws")).toBeVisible();
  await expect(node(page, "aws_instance.web")).toBeInViewport({ ratio: 1 });

  // A finished step can be seen again, and breaking it shows.
  await editor.fill(
    (await editor.inputValue()).replace("10.0.1.0", "10.9.1.0"),
  );
  await lesson.getByRole("button", { name: /^Paso 2/ }).click();
  await expect(lesson.getByRole("status")).toContainText(
    "una parte del rango de la red",
  );
  await page.getByRole("button", { name: "Empezar de nuevo" }).click();
  await title("Crea la red");
  await expect(editor).toHaveValue(/^# Tu primera red/);

  // Any other example has the explorer in its place.
  await openExample(page, /^Dos subredes/);
  await expect(lesson).toHaveCount(0);
});

test("the rest of the word is shown faded, and Tab writes it", async ({
  page,
}) => {
  await page.goto("/demo/#primera-red");
  await ready(page);
  const editor = codeOf(page);
  const faded = page.locator(".demo-ghost");
  await editor.focus();
  await page.keyboard.press("ControlOrMeta+End");
  await editor.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(field.value.length, field.value.length),
  );
  await page.keyboard.type("reso");
  await expect(faded).toHaveText('urce "" "nombre" { … }');
  // Under the line, which nothing has moved.
  const line = (await page.locator(".demo-line.is-current").boundingBox())!;
  const list = (await page
    .getByRole("listbox", { name: "Sugerencias" })
    .boundingBox())!;
  expect(list.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
  await page.keyboard.press("Tab");
  await page.keyboard.type("aws_vp");
  await expect(faded).toHaveText("c");
  await page.keyboard.press("Tab");
  await expect(faded).toHaveCount(0);
  // The name is selected: writing replaces it.
  await page.keyboard.type("main");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.type("cid");
  await expect(faded).toHaveText("r_block =");
  await page.keyboard.press("Tab");
  await page.keyboard.type('"10.0.0.0/16"');
  await expect(editor).toHaveValue(
    /\nresource "aws_vpc" "main" \{\n {2}cidr_block = "10\.0\.0\.0\/16"\n\}$/,
  );
  await expect(
    page
      .getByRole("complementary", { name: "Lección" })
      .getByRole("button", { name: "Siguiente" }),
  ).toBeEnabled();
  // Where it does not fit, only the list: the line must not wrap.
  await page.setViewportSize({ width: 260, height: 800 });
  await editor.fill("# x\n");
  await editor.evaluate((field: HTMLTextAreaElement) =>
    field.setSelectionRange(field.value.length, field.value.length),
  );
  await page.keyboard.type("reso");
  await expect(page.getByRole("option", { name: "resource" })).toBeVisible();
  await expect(faded).toHaveCount(0);
});

for (const width of [320, 768]) {
  test(`the lesson fits ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/demo/#primera-red");
    await ready(page);
    const lesson = page.getByRole("complementary", { name: "Lección" });
    await lesson.getByRole("button", { name: "Escribirlo por mí" }).click();
    await expect(
      lesson.getByRole("button", { name: "Siguiente" }),
    ).toBeInViewport();
    await expect(codeOf(page)).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBe(0);
    await page.getByRole("button", { name: "Ocultar lección" }).click();
    await expect(lesson).toHaveCount(0);
  });
}
