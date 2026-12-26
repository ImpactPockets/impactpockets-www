import { expect, test } from "@playwright/test";
import { isCloudflareMonitoringNotice } from "./cloudflare-monitoring";

const routes = ["/", "/about-impact-pockets/", "/our-process/", "/our-services/", "/contact-us/"];
const heroImages = new Map([
  ["/", "/images/optimized/home-hero.avif"],
  ["/about-impact-pockets/", "/images/optimized/about-hero.avif"],
  ["/our-process/", "/images/optimized/process-hero.avif"],
  ["/our-services/", "/images/optimized/services-hero.avif"]
]);

test.beforeEach(async ({ page }) => {
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js*", async (route) => {
    await route.fulfill({
      contentType: "application/javascript",
      body: "window.turnstile = { reset() {} };"
    });
  });
});

for (const route of routes) {
  test(`${route} renders meaningful static content`, async ({ page }, testInfo) => {
    const errors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    const response = await page.goto(route, { waitUntil: "networkidle" });
    const reportOnlyPolicy = await response?.headerValue("content-security-policy-report-only") ?? "";
    await expect(page.locator("h1")).toHaveCount(1);
    // Visual heading exclusions must never conceal a visible heading regression.
    const invalidExclusions = await page.locator("h1.conversion-heading, h2.conversion-heading, h3.conversion-heading").evaluateAll((headings) =>
      headings.filter((heading) => {
        const style = getComputedStyle(heading);
        const rect = heading.getBoundingClientRect();
        return rect.width > 1 || rect.height > 1 || style.position !== "absolute" ||
          style.overflow !== "hidden" || style.clip !== "rect(0px, 0px, 0px, 0px)" ||
          heading.getAttribute("aria-hidden") === "true";
      }).map((heading) => heading.textContent)
    );
    expect(invalidExclusions).toEqual([]);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`${route.replaceAll("/", "\\/")}$`));
    await expect(page.locator("body")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    const monitoringNotices = consoleErrors.filter((message) => isCloudflareMonitoringNotice(message, reportOnlyPolicy));
    if (monitoringNotices.length) {
      await testInfo.attach("cloudflare-report-only-monitoring", {
        body: JSON.stringify({ reportOnlyPolicy, messages: monitoringNotices }, null, 2),
        contentType: "application/json"
      });
    }
    errors.push(...consoleErrors.filter((message) => !isCloudflareMonitoringNotice(message, reportOnlyPolicy)));
    expect(errors).toEqual([]);
  });
}

test("desktop navigation reaches every public route", async ({ page, isMobile }) => {
  test.skip(isMobile, "Desktop navigation test");
  await page.goto("/");
  const links = [
    ["ABOUT US", "/about-impact-pockets/"],
    ["OUR PROCESS", "/our-process/"],
    ["SERVICES", "/our-services/"],
    ["CONTACT US", "/contact-us/"]
  ] as const;
  const navigation = page.locator("header nav");

  for (const [label, path] of links) {
    await Promise.all([
      page.waitForURL((url) => url.pathname === path),
      navigation.getByRole("link", { name: label, exact: true }).click()
    ]);
  }
});

test("mobile navigation supports touch, Escape, and scroll restoration", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile navigation test");
  await page.goto("/our-process/");
  const button = page.locator(".hamburger");
  await expect(button).toHaveAccessibleName("Open navigation menu");
  await button.tap();
  await expect(button).toHaveClass(/active/);
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(button).toHaveAccessibleName("Close navigation menu");
  await expect(page.locator(".nav-menu")).toHaveClass(/active/);
  await page.keyboard.press("Escape");
  await expect(button).not.toHaveClass(/active/);
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toHaveAccessibleName("Open navigation menu");
  await expect(page.locator(".nav-menu")).not.toHaveClass(/active/);
  await expect(button).toBeFocused();
  await button.tap();
  await Promise.all([
    page.waitForURL((url) => url.pathname === "/contact-us/"),
    page.locator("header nav").getByRole("link", { name: "CONTACT US", exact: true }).tap()
  ]);
});

test("FAQ preserves the original disclosure behavior", async ({ page }) => {
  await page.goto("/about-impact-pockets/");
  const item = page.locator(".faq-item").filter({ hasText: "What is Impact Pockets?" });
  const question = item.locator(".faq-question");
  await question.click();
  await expect(item.locator(".faq-answer")).toBeVisible();
});

test("contact form has named, labeled required fields", async ({ page }) => {
  await page.goto("/contact-us/");
  await expect(page.locator("[data-contact-form]")).toHaveAttribute("action", "/api/contact/");
  await expect(page.getByLabel("First & Last Name")).toHaveAttribute("name", "name");
  await expect(page.getByLabel("Email")).toHaveAttribute("name", "email");
  await expect(page.getByLabel("Subject")).toHaveAttribute("name", "subject");
  await expect(page.getByLabel("Message")).toHaveAttribute("name", "message");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
});

for (const route of routes) {
  test(`${route} footer uses a high-density logo and omits placeholder social links`, async ({ page }) => {
    await page.goto(route);
    const footerLogo = page.locator(".footer-brand img");
    await expect(footerLogo).toHaveAttribute("src", "/images/Logo.png");
    await footerLogo.scrollIntoViewIfNeeded();
    await expect.poll(() => footerLogo.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    const logoDensity = await footerLogo.evaluate((image: HTMLImageElement) => image.naturalWidth / image.getBoundingClientRect().width);
    expect(logoDensity).toBeGreaterThanOrEqual(2);
    await expect(page.locator("footer .social-links")).toHaveCount(0);
  });
}

test("first-viewport hero requests and preloads match the measured LCP resource", async ({ page }) => {
  for (const [route, desktopImage] of heroImages) {
    const narrowProcess = route === "/our-process/" && await page.evaluate(() => matchMedia("(max-width: 600px)").matches);
    const mobileHero = "/images/optimized/process-hero-mobile.avif";
    const expectedImage = narrowProcess ? mobileHero : desktopImage;
    const imageRequests: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "image") imageRequests.push(new URL(request.url()).pathname);
    });
    await page.addInitScript(() => {
      window.__impactPocketsLcp = [];
      if (PerformanceObserver.supportedEntryTypes.includes("largest-contentful-paint")) {
        new PerformanceObserver((list) => {
          window.__impactPocketsLcp.push(...list.getEntries().map((entry) => {
            const lcpEntry = entry as PerformanceEntry & { url: string; element?: Element };
            return {
              url: lcpEntry.url,
              backgroundImage: lcpEntry.element ? getComputedStyle(lcpEntry.element).backgroundImage : ""
            };
          }));
        }).observe({ type: "largest-contentful-paint", buffered: true });
      }
    });
    await page.goto(route, { waitUntil: "networkidle" });
    await page.waitForTimeout(250);

    await expect(page.locator('link[rel="preload"][as="image"][href="' + expectedImage + '"]')).toHaveCount(1);
    expect(imageRequests).toContain(expectedImage);
    for (const alternateImage of [...heroImages.values(), mobileHero]) {
      if (alternateImage !== expectedImage) expect(imageRequests).not.toContain(alternateImage);
    }

    const lcpEntries = await page.evaluate(() => window.__impactPocketsLcp);
    if (lcpEntries.length > 0) {
      const measured = lcpEntries.at(-1);
      const measuredResource = measured?.url || measured?.backgroundImage || "";
      expect(measuredResource).toContain(expectedImage);
    }
  }
});


test("process quote stays inside its card at the current viewport", async ({ page }) => {
  await page.goto("/our-process/");
  const card = page.locator(".service_contract");
  const quote = card.locator(".inner_section");
  await quote.scrollIntoViewIfNeeded();
  const outer = await card.boundingBox();
  const inner = await quote.boundingBox();
  expect(outer).not.toBeNull();
  expect(inner).not.toBeNull();
  expect(inner!.x).toBeGreaterThanOrEqual(outer!.x);
  expect(inner!.y).toBeGreaterThanOrEqual(outer!.y);
  expect(inner!.x + inner!.width).toBeLessThanOrEqual(outer!.x + outer!.width);
  expect(inner!.y + inner!.height).toBeLessThanOrEqual(outer!.y + outer!.height);
});


test("homepage supporting images defer work without delaying the header", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const images = await page.locator("main img:not(.hero-art), footer img").evaluateAll((items) =>
    items.map((image) => ({ loading: image.getAttribute("loading"), decoding: image.getAttribute("decoding") }))
  );
  expect(images.length).toBeGreaterThan(0);
  expect(images.every((image) => image.loading === "lazy" && image.decoding === "async")).toBe(true);
  await expect(page.locator("header img")).not.toHaveAttribute("loading", "lazy");
  const hero = page.locator(".hero-art");
  await expect(hero).toHaveAttribute("loading", "eager");
  await expect(hero).toHaveAttribute("decoding", "async");
  await expect(hero).toHaveAttribute("fetchpriority", "high");
  await expect(hero).toHaveAttribute("src", heroImages.get("/")!);
  await expect(page.locator('link[rel="preload"][as="image"]')).toHaveAttribute("fetchpriority", "high");
});


test("homepage deferred sections render completely when reached", async ({ page }) => {
  await page.goto("/");
  for (const selector of [".why-join-section", ".team-section", ".process-section"]) {
    const section = page.locator(`main ${selector}`);
    await section.scrollIntoViewIfNeeded();
    await expect(section.locator("h2").first()).toBeVisible();
    await expect.poll(() => section.evaluate((element) => element.getBoundingClientRect().height)).toBeGreaterThan(300);
    for (const image of await section.locator("img").all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    }
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(page.locator(".hero-title")).toBeInViewport();
});

test("process story labels retain stable geometry during reveal", async ({ page }) => {
  await page.goto("/our-services/");
  const story = page.locator(".process-story--incubation");
  const transforms = await story.locator("[data-process-step]").evaluateAll((elements) => elements.map((element) => getComputedStyle(element).transform));
  expect(transforms.every((value) => value === "none")).toBe(true);
  await story.scrollIntoViewIfNeeded();
  await expect.poll(() => story.locator("[data-process-step]").evaluateAll((elements) => elements.every((element) => getComputedStyle(element).transform === "none"))).toBe(true);
});


test("homepage process enhancement loads near its section and preserves static labels", async ({ page }) => {
  const processRequests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/js/process-stories.js") processRequests.push(request.url());
  });
  await page.goto("/", { waitUntil: "networkidle" });
  expect(processRequests).toHaveLength(0);
  await expect(page.locator(".hero-title")).toBeVisible();
  const section = page.locator(".process-section");
  await section.scrollIntoViewIfNeeded();
  await expect.poll(() => processRequests.length).toBe(1);
  await expect(page.locator("html")).toHaveClass(/story-motion-ready/);
  const labels = section.locator("[data-process-step]");
  expect(await labels.count()).toBeGreaterThan(0);
  for (const label of await labels.all()) await expect(label).toBeVisible();
  await page.locator(".hero-title").scrollIntoViewIfNeeded();
  await section.scrollIntoViewIfNeeded();
  expect(processRequests).toHaveLength(1);
});

test("process journey loads its enhancement on approach and honors stage links", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/js/process-stories.js") requests.push(request.url());
  });
  await page.goto("/our-process/", { waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "Our Process" })).toBeVisible();
  expect(requests).toHaveLength(0);
  const journey = page.getByRole("navigation", { name: "Fund formation stages" });
  await journey.scrollIntoViewIfNeeded();
  await expect.poll(() => requests.length).toBe(1);
  const analysis = journey.locator('[href="#stage-analysis"]');
  await analysis.click();
  await expect(page).toHaveURL(/#stage-analysis$/);
  await expect(analysis).toHaveAttribute("aria-current", "step");
  expect(requests).toHaveLength(1);
});
