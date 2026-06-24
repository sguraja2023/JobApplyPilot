import type { Page } from "playwright";

export type ApplyNavigationResult = {
  clicked: boolean;
  label?: string;
  selector?: string;
  href?: string;
  resolvedHref?: string;
  beforeUrl: string;
  afterUrl?: string;
};

function isSafeApplyEntryLabel(label: string) {
  return /\b(apply for this job|apply now|start application|begin application|continue application|apply to this job|apply for this position|start your application|i'?m interested|submit interest)\b/i.test(
    label
  );
}

function isPossibleApplyEntryLabel(label: string) {
  return /\bapply\b/i.test(label) && !/\b(submit|send|complete|finish|final|review)\b/i.test(label);
}

export function isSearchOrFilterControl(label: string, selector = "") {
  const combined = `${label} ${selector}`;
  return /\b(search|keyword|keywords|filter|remote|job category|location search|radius)\b/i.test(combined);
}

export async function navigateToApplicationForm(page: Page): Promise<ApplyNavigationResult> {
  const beforeUrl = page.url();
  const candidate = await page.evaluate(() => {
    const cssEscape =
      window.CSS?.escape ??
      ((value: string) => value.replace(/["\\#.:,[\]>+~*^$|= ]/g, "\\$&"));

    function clean(value: string | null | undefined) {
      return (value ?? "").replace(/\s+/g, " ").trim();
    }

    function visible(element: Element) {
      const htmlElement = element as HTMLElement;
      const rect = htmlElement.getBoundingClientRect();
      const style = window.getComputedStyle(htmlElement);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== "hidden" &&
        style.display !== "none" &&
        !htmlElement.closest("[hidden], [inert], [aria-hidden='true']")
      );
    }

    function disabled(element: Element) {
      return (
        element.hasAttribute("disabled") ||
        element.getAttribute("aria-disabled") === "true" ||
        element.classList.contains("disabled")
      );
    }

    function stableSelectorFor(element: Element) {
      const tagName = element.tagName.toLowerCase();
      const id = element.getAttribute("id");
      if (id) return `#${cssEscape(id)}`;

      const dataTestId = element.getAttribute("data-testid");
      if (dataTestId) return `${tagName}[data-testid="${dataTestId.replace(/"/g, '\\"')}"]`;

      const name = element.getAttribute("name");
      if (name) return `${tagName}[name="${name.replace(/"/g, '\\"')}"]`;

      const allOfType = Array.from(document.querySelectorAll(tagName));
      const index = Math.max(0, allOfType.indexOf(element)) + 1;
      return `${tagName}:nth-of-type(${index})`;
    }

    function labelFor(element: Element) {
      if (element instanceof HTMLInputElement) {
        return clean(element.value || element.getAttribute("aria-label") || element.getAttribute("title"));
      }

      return clean(
        element.textContent ||
          element.getAttribute("aria-label") ||
          element.getAttribute("title") ||
          element.getAttribute("value")
      );
    }

    function score(label: string, href: string) {
      const combined = `${label} ${href}`;
      if (/\b(search|filter|find jobs|job alert|share|save|subscribe|sign up for alerts|refer)\b/i.test(combined)) {
        return 0;
      }

      if (/\b(submit application|send application|complete application|finish application|review and submit)\b/i.test(label)) {
        return 0;
      }

      if (/\b(apply for this job|apply now|start application|begin application|continue application|apply to this job|apply for this position|start your application|i'?m interested|submit interest)\b/i.test(label)) {
        return 100;
      }

      if (/\bapply\b/i.test(label) && !/\b(submit|send|complete|finish|final|review)\b/i.test(label)) {
        return 65;
      }

      if (/\bapply\b/i.test(href)) {
        return 40;
      }

      return 0;
    }

    const candidates = Array.from(
      document.querySelectorAll("a, button, [role='button'], input[type='button'], input[type='submit']")
    )
      .filter(visible)
      .filter((element) => !disabled(element))
      .map((element) => {
        const label = labelFor(element);
        const href = element.getAttribute("href") || "";
        const resolvedHref =
          element instanceof HTMLAnchorElement && href && !/^(javascript:|mailto:|tel:|#)/i.test(href)
            ? element.href
            : "";
        return {
          label,
          href,
          resolvedHref,
          selector: stableSelectorFor(element),
          element,
          score: score(label, href)
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    const selected = candidates[0];
    if (!selected) return undefined;

    const marker = `job-apply-pilot-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    selected.element.setAttribute("data-job-apply-pilot-target", marker);

    return {
      label: selected.label,
      href: selected.href,
      resolvedHref: selected.resolvedHref,
      selector: `[data-job-apply-pilot-target="${marker}"]`,
      fallbackSelector: selected.selector,
      score: selected.score
    };
  });

  if (!candidate) {
    return { clicked: false, beforeUrl };
  }

  if (candidate.resolvedHref && /^https?:\/\//i.test(candidate.resolvedHref)) {
    await page.goto(candidate.resolvedHref, { waitUntil: "domcontentloaded", timeout: 60_000 });
  } else {
    const locator = page.locator(candidate.selector).first();
    await locator.scrollIntoViewIfNeeded().catch(() => undefined);
    try {
      await locator.click({ timeout: 10_000 });
    } catch (error) {
      const clicked = await page.evaluate((selector) => {
        const element = document.querySelector(selector);
        if (!(element instanceof HTMLElement)) return false;
        element.click();
        return true;
      }, candidate.selector);

      if (!clicked) {
        throw error;
      }
    }

    await page.waitForLoadState("domcontentloaded", { timeout: 15_000 }).catch(() => undefined);
  }

  await page.waitForTimeout(750);

  return {
    clicked: true,
    label: candidate.label,
    selector: candidate.selector,
    href: candidate.href,
    resolvedHref: candidate.resolvedHref,
    beforeUrl,
    afterUrl: page.url()
  };
}

export function looksLikeApplyEntry(label: string) {
  return isSafeApplyEntryLabel(label) || isPossibleApplyEntryLabel(label);
}
