import { expect, test } from "@playwright/test";
import { publishedPolicy } from "./policy";
import { publicDevPort } from "../../ports";

test("development entry resolves the public components and fonts", async ({
  page,
}) => {
  test.skip(
    Boolean(process.env.PUBLIC_BASE_URL),
    "Only checks the local dev entry",
  );
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) errors.push(response.url());
  });
  await page.goto(`http://127.0.0.1:${publicDevPort}/`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Entiende tu código Terraform",
  );
  await page.evaluate(() => document.fonts.ready);
  await expect(
    page.getByText("Ejemplo estático", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("serves only public assets without APIs, remote dependencies or browser errors", async ({
  page,
  request,
  baseURL,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  const failedResponses: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (entry) => requests.push(entry.url()));
  page.on("requestfailed", (entry) => errors.push(entry.url()));
  page.on("response", (entry) => {
    if (entry.status() >= 400) failedResponses.push(entry.url());
  });

  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Entiende tu código Terraform",
  );
  await page.locator("#ejemplo").scrollIntoViewIfNeeded();
  await expect(page.locator("#ejemplo")).toBeInViewport();
  expect(requests.every((url) => url.startsWith(`${baseURL}/`))).toBe(true);
  expect(requests.some((url) => new URL(url).pathname.startsWith("/api"))).toBe(
    false,
  );
  expect(failedResponses).toEqual([]);
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(() => ({
      local: localStorage.length,
      session: sessionStorage.length,
    })),
  ).toEqual({ local: 0, session: 0 });
  expect(await page.context().cookies()).toEqual([]);

  for (const path of [
    "/api/session",
    "/api/project",
    "/api/directories",
    "/src/main.tsx",
    "/ruta-inexistente",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
  }
});

test("explains availability and gives every link a real destination", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "Código abierto Licencia MIT" }),
  ).toHaveAttribute("href", "https://github.com/RenzoAL7/TerraDock");
  await expect(
    page.getByText("Ejemplo estático", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Disponible en la app local", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Despliegue local con Floci o AWS Emulator", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByText("En el roadmap", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "Funciones previstas para la app local; todavía no están disponibles.",
    ),
  ).toBeVisible();
  // The roadmap column lists exactly the planned local features.
  expect(
    await page
      .locator(".planned-features li h3")
      .evaluateAll((items) => items.map((item) => item.textContent)),
  ).toEqual(["Módulos locales", "Importar planes", "Gestión de archivos"]);
  // TerraDock is a local tool: the site must not promise accounts,
  // hosted workspaces or cloud execution.
  const text = (await page.locator("body").innerText()).toLowerCase();
  for (const phrase of [
    "Iniciar sesión",
    "Crear cuenta",
    "Cuentas y proyectos",
    "Integración con GitHub",
    "Plan y apply en la nube",
    "Próximamente",
  ])
    expect(text, phrase).not.toContain(phrase.toLowerCase());
  // The only button of the header switches the theme.
  await expect(page.locator("header").getByRole("button")).toHaveAccessibleName(
    "Usar tema oscuro",
  );
  await expect(
    page.locator("form, input, textarea, [contenteditable=true]"),
  ).toHaveCount(0);

  const targets = await page
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  for (const href of targets) {
    expect(href).toBeTruthy();
    if (href!.startsWith("#")) {
      expect(href).not.toBe("#");
      await expect(page.locator(href!)).toHaveCount(1);
    } else if (href!.includes("font-licenses-")) {
      const response = await request.get(new URL(href!, page.url()).href);
      expect(response.ok()).toBe(true);
      expect(await response.text()).toContain("SIL OPEN FONT LICENSE");
    } else if (href!.includes("aws-icons-license-")) {
      const response = await request.get(new URL(href!, page.url()).href);
      expect(response.ok()).toBe(true);
      expect(await response.text()).toContain("CC BY-ND 2.0");
    } else if (/(?:oci-icons|os-logos)-license-/.test(href!)) {
      const response = await request.get(new URL(href!, page.url()).href);
      expect(response.ok()).toBe(true);
      expect(await response.text()).toContain("TerraDock is an independent");
    } else if (href === "./en/") {
      const response = await request.get(new URL(href, page.url()).href);
      expect(response.ok()).toBe(true);
      expect(await response.text()).toContain('<html lang="en">');
    } else if (/^\.\/demo\/(?:#web-app)?$/.test(href!)) {
      const response = await request.get(new URL(href!, page.url()).href);
      expect(response.ok()).toBe(true);
      expect(await response.text()).toContain("Demo interactiva");
    } else {
      expect(href).toMatch(
        /^https:\/\/github\.com\/RenzoAL7\/TerraDock(?:$|#readme$|\/blob\/main\/docs\/(?:limitations|roadmap)\.md$|\/releases\/latest(?:\/download\/terradock_(?:darwin|linux|windows)_(?:amd64|arm64)\.(?:tar\.gz|zip))?$)|^https:\/\/floci\.io$|^https:\/\/github\.com\/aws\/aws-emulator$/,
      );
    }
  }
  for (const [label, hash] of [
    ["Descargar", "#descargar"],
    ["Cómo funciona", "#como-funciona"],
    ["Arquitecturas", "#arquitecturas"],
    ["Funciones", "#funciones"],
  ]) {
    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: label, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`${hash}$`));
    await expect(page.locator(hash)).toBeInViewport();
  }
});

test("keyboard navigation reaches the content and opens the interactive demo", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Saltar al contenido" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Probar demo", exact: true }),
  ).toBeFocused();
  expect(
    await page
      .getByRole("link", { name: "Probar demo", exact: true })
      .evaluate((element) => getComputedStyle(element).outlineStyle),
  ).toBe("solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/demo\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "payments-api",
  );
});

for (const width of [320, 390, 601, 768, 1024, 1440]) {
  test(`responsive layout and accessible example at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await expect(
      page.getByRole("navigation", { name: "Navegación principal" }),
    ).toBeVisible();
    const code = await page.locator(".example-code").boundingBox();
    const graph = await page.locator(".example-architecture").boundingBox();
    expect(code).not.toBeNull();
    expect(graph!.x).toBeGreaterThan(code!.x);
    expect(Math.abs(graph!.y - code!.y)).toBeLessThan(1);
    if (width >= 768) {
      expect(
        await page
          .locator(".example-scroll")
          .evaluate((element) => element.scrollWidth <= element.clientWidth),
      ).toBe(true);
    }
    await page.screenshot({
      path: testInfo.outputPath(`landing-${width}.png`),
      fullPage: true,
    });
    if (width === 1440) {
      await page.screenshot({ path: testInfo.outputPath("landing-hero.png") });
    }

    if (width < 600) {
      const example = page.getByRole("region", { name: /^Muestra del editor/ });
      await example.focus();
      await page.keyboard.press("ArrowRight");
      await expect
        .poll(() => example.evaluate((element) => element.scrollLeft))
        .toBeGreaterThan(0);
      // Touch users can pan; keyboard users can focus and scroll the same region.
      await example.evaluate((element) => {
        element.scrollLeft = element.scrollWidth;
      });
      await expect(
        page.getByRole("img", { name: /^Arquitectura de ejemplo/ }),
      ).toBeInViewport();
      await page.locator("#ejemplo").screenshot({
        path: testInfo.outputPath(`example-architecture-${width}.png`),
      });
    }
  });
}

test("offers a download for every operating system and architecture", async ({
  page,
}) => {
  await page.goto("/");
  const section = page.locator("#descargar");
  const links = await section
    .locator("a.download-link")
    .evaluateAll((items) => items.map((item) => item.getAttribute("href")));
  const files = links.map((href) => href!.split("/").pop());
  expect(files.sort()).toEqual(
    [
      "terradock_darwin_amd64.tar.gz",
      "terradock_darwin_arm64.tar.gz",
      "terradock_linux_amd64.tar.gz",
      "terradock_linux_arm64.tar.gz",
      "terradock_windows_amd64.zip",
      "terradock_windows_arm64.zip",
    ].sort(),
  );
  for (const name of ["macOS", "Windows", "Linux"])
    await expect(
      section.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  await expect(section.getByText("Después de descargar")).toBeVisible();
  await expect(section.getByText("¿Qué necesitas?")).toBeVisible();
});

test("opens in light, and the chosen theme follows to the demo", async ({
  page,
}) => {
  // Whatever the system prefers: the site is light until the visitor asks.
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const root = page.locator("html");
  const background = () =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await expect(root).toHaveAttribute("data-theme", "light");
  expect(await background()).toBe("rgb(255, 255, 255)");
  await page.getByRole("button", { name: "Usar tema oscuro" }).click();
  await expect(root).toHaveAttribute("data-theme", "dark");
  const dark = await background();
  expect(dark).not.toBe("rgb(255, 255, 255)");
  await page.getByRole("link", { name: "Probar demo", exact: true }).click();
  await expect(page).toHaveURL(/\/demo\/$/);
  await expect(root).toHaveAttribute("data-theme", "dark");
  expect(await background()).toBe(dark);
  await page.getByRole("button", { name: "Usar tema claro" }).click();
  await page.getByRole("button", { name: "Más opciones" }).click();
  await page.getByRole("link", { name: "Volver a la portada" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("the policy lets Cloudflare count visits, and nothing else go out", async ({
  page,
  baseURL,
}) => {
  const site = "https://terradock.renzoaguilar.dev";
  const beacon = "https://static.cloudflareinsights.com/beacon.min.js/v1";
  const sent: string[] = [];
  // Everything is answered here: what does not arrive, the policy stopped.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*" };
    if (url.href === beacon)
      return route.fulfill({
        headers,
        contentType: "text/javascript",
        body: 'navigator.sendBeacon("/cdn-cgi/rum", "{}");',
      });
    if (url.href !== `${site}/`) {
      sent.push(url.href);
      return route.fulfill({ headers, body: "" });
    }
    const response = await route.fetch({ url: `${baseURL}/` });
    return route.fulfill({
      response,
      headers: {
        "content-type": "text/html",
        "content-security-policy":
          response.headers()["content-security-policy"] ??
          (await publishedPolicy()),
      },
      body: (await response.text()).replace(
        "</body>",
        `<script type="module" crossorigin src="${beacon}"></script></body>`,
      ),
    });
  });
  await page.goto(`${site}/`);
  await expect.poll(() => sent).toContain(`${site}/cdn-cgi/rum`);
  const outcomes = await page.evaluate(() =>
    Promise.all(
      ["/release.json", "https://example.com/"].map((url) =>
        fetch(url).then(
          () => "sent",
          () => "blocked",
        ),
      ),
    ),
  );
  expect(outcomes).toEqual(["blocked", "blocked"]);
});

for (const path of ["/", "/en/", "/demo/"]) {
  test(`${path} has a title, a description and an image for shared links`, async ({
    page,
    request,
  }) => {
    await page.goto(path);
    const meta = (name: string) =>
      page.locator(`meta[property="${name}"]`).getAttribute("content");
    expect(await meta("og:title")).toContain("TerraDock");
    expect(await meta("og:description")).toBeTruthy();
    expect(new URL((await meta("og:url"))!).pathname).toBe(path);
    const image = new URL((await meta("og:image"))!);
    const response = await request.get(image.pathname);
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toBe("image/png");
    // Width and height, from the PNG header.
    const bytes = await response.body();
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([
      1200, 630,
    ]);
  });
}

test("the page is also in English, and each version leads to the other", async ({
  page,
  request,
}) => {
  const failed: string[] = [];
  page.on("pageerror", (error) => failed.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) failed.push(response.url());
  });
  const root = page.locator("html");
  const title = page.getByRole("heading", { level: 1 });
  await page.goto("/");
  await expect(root).toHaveAttribute("lang", "es");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(root).toHaveAttribute("lang", "en");
  await expect(title).toHaveText("Understand your Terraform code");
  await expect(page).toHaveTitle("TerraDock: understand your Terraform code");
  // The demo is not translated: the page says so before anyone opens it.
  await expect(page.getByText(/are in Spanish for now/)).toBeVisible();
  for (const [language, path] of [
    ["es", "/"],
    ["en", "/en/"],
    ["x-default", "/en/"],
  ])
    await expect(
      page.locator(`link[rel="alternate"][hreflang="${language}"]`),
    ).toHaveAttribute("href", `https://terradock.renzoaguilar.dev${path}`);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://terradock.renzoaguilar.dev/en/",
  );

  // Its own links work from its own folder.
  const targets = await page
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  for (const href of new Set(targets)) {
    if (href.startsWith("#")) await expect(page.locator(href)).toHaveCount(1);
    else if (!href.startsWith("https:"))
      expect(
        (await request.get(new URL(href, page.url()).href)).status(),
        href,
      ).toBe(200);
  }
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Architectures" })
    .click();
  await expect(page.locator("#architectures")).toBeInViewport();
  await page.getByRole("link", { name: "Español" }).click();
  await expect(title).toHaveText("Entiende tu código Terraform");
  expect(failed).toEqual([]);
});

test("shows several architectures, and opens each one in the demo", async ({
  page,
}) => {
  await page.goto("/");
  const section = page.locator("#arquitecturas");
  const drawing = section.getByRole("img");
  await expect(drawing).toHaveAccessibleName(/^Aplicación web\./);
  const choose = (list: string, name: string) =>
    section
      .getByRole("list", { name: list })
      .getByRole("button", { name, exact: true })
      .click();
  for (const [list, name, clouds] of [
    ["En una sola nube", "API sin servidores", "AWS"],
    ["En una sola nube", "Red en Oracle Cloud", "Oracle Cloud"],
    ["Multicloud", "Copia en otra nube", "AWS + Oracle Cloud"],
    ["Multicloud", "La misma web en dos nubes", "AWS + Oracle Cloud"],
    [
      "Multicloud",
      "Aplicación y datos en nubes distintas",
      "AWS + Oracle Cloud",
    ],
  ]) {
    await choose(list, name);
    await expect(drawing).toHaveAccessibleName(new RegExp(`^${name}\\.`));
    await expect(section.getByRole("button", { pressed: true })).toHaveText(
      name,
    );
    await expect(section.locator(".architecture-heading span")).toHaveText(
      clouds,
    );
    // No name is cut by the edge of its card.
    expect(
      await drawing.evaluate((svg) =>
        [...svg.querySelectorAll(".diagram-piece, .diagram-person")]
          .filter((piece) => {
            const card = piece.querySelector("rect")!.getBoundingClientRect();
            return [...piece.querySelectorAll("text")].some(
              (text) => text.getBoundingClientRect().right > card.right - 4,
            );
          })
          .map((piece) => piece.textContent),
      ),
    ).toEqual([]);
  }
  await section.getByRole("link", { name: "Abrir en la demo" }).click();
  await expect(page).toHaveURL(/\/demo\/#multicloud-database$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "multicloud-database",
  );
});

for (const path of ["/", "/en/"]) {
  test(`the header of ${path} fits at every width`, async ({ page }) => {
    await page.goto(path);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 521, 860, 1150, 1151, 1240, 1241]) {
      await page.setViewportSize({ width, height: 800 });
      expect(
        await page.evaluate(() => {
          const header = document.querySelector(".header-inner")!;
          return [
            document.documentElement.scrollWidth - window.innerWidth,
            header.scrollWidth - header.clientWidth,
          ];
        }),
        `${width}px`,
      ).toEqual([0, 0]);
    }
  });
}
