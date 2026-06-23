import type { Page } from "playwright";

export type DetectedControl = {
  label: string;
  selector: string;
  controlType: "text" | "textarea" | "select" | "radio" | "checkbox" | "file" | "date" | "unknown";
  inputType?: string;
  options: string[];
  required: boolean;
};

export async function detectFormControls(page: Page): Promise<DetectedControl[]> {
  return page.evaluate(() => {
    const cssEscape =
      window.CSS?.escape ??
      ((value: string) => value.replace(/["\\#.:,[\]>+~*^$|= ]/g, "\\$&"));

    function clean(value: string | null | undefined) {
      return (value ?? "").replace(/\s+/g, " ").trim();
    }

    function selectorFor(element: Element) {
      const tagName = element.tagName.toLowerCase();
      const id = element.getAttribute("id");
      if (id) return `#${cssEscape(id)}`;

      if (element instanceof HTMLInputElement && element.type === "file") {
        const fileInputs = Array.from(document.querySelectorAll('input[type="file"]'));
        if (fileInputs.length === 1) return 'input[type="file"]';

        const accept = element.getAttribute("accept");
        if (accept) return `input[type="file"][accept="${accept.replace(/"/g, '\\"')}"]`;
      }

      const name = element.getAttribute("name");
      if (name) return `${tagName}[name="${name.replace(/"/g, '\\"')}"]`;

      const ariaLabel = element.getAttribute("aria-label");
      if (ariaLabel) return `${tagName}[aria-label="${ariaLabel.replace(/"/g, '\\"')}"]`;

      const allOfType = Array.from(document.querySelectorAll(tagName));
      const index = Math.max(0, allOfType.indexOf(element)) + 1;
      return `${tagName}:nth-of-type(${index})`;
    }

    function textNear(element: Element) {
      const id = element.getAttribute("id");
      const explicit = id ? document.querySelector(`label[for="${cssEscape(id)}"]`) : undefined;
      const wrappingLabel = element.closest("label");
      const aria = element.getAttribute("aria-label");
      const placeholder = element.getAttribute("placeholder");
      const fieldset = element.closest("fieldset")?.querySelector("legend");
      const parentText = element.parentElement?.textContent;
      const previousText = element.previousElementSibling?.textContent;

      return clean(
        explicit?.textContent ||
          wrappingLabel?.textContent ||
          aria ||
          placeholder ||
          fieldset?.textContent ||
          previousText ||
          parentText ||
          element.getAttribute("name") ||
          element.getAttribute("id") ||
          ""
      );
    }

    function isVisibleFormControl(element: Element) {
      const htmlElement = element as HTMLElement;
      const rect = htmlElement.getBoundingClientRect();
      const style = window.getComputedStyle(htmlElement);
      return (
        !htmlElement.hidden &&
        !htmlElement.closest("[hidden], [inert], [aria-hidden='true']") &&
        rect.width > 0 &&
        rect.height > 0 &&
        style.display !== "none" &&
        style.visibility !== "hidden"
      );
    }

    function hiddenFileInputIsUsable(element: HTMLInputElement) {
      const context = [
        textNear(element),
        element.getAttribute("accept"),
        element.getAttribute("class"),
        element.closest("app-resume-upload-control, app-file-upload, form, section, div")?.textContent
      ].join(" ");

      return /\b(resume|cv|cover|upload|file|browse|pdf|docx?|rtf|txt)\b/i.test(context);
    }

    function controlTypeFor(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) {
      if (element instanceof HTMLTextAreaElement) return "textarea";
      if (element instanceof HTMLSelectElement) return "select";
      const type = (element.getAttribute("type") || "text").toLowerCase();
      if (type === "file") return "file";
      if (type === "radio") return "radio";
      if (type === "checkbox") return "checkbox";
      if (type === "date" || type === "month") return "date";
      if (["text", "email", "tel", "url", "number", "search"].includes(type)) return "text";
      return "unknown";
    }

    return Array.from(document.querySelectorAll("input, textarea, select"))
      .filter((element) => {
        if (element instanceof HTMLInputElement && ["submit", "button", "reset", "hidden"].includes(element.type)) {
          return false;
        }

        if (element instanceof HTMLInputElement && element.type === "file") {
          return isVisibleFormControl(element) || hiddenFileInputIsUsable(element);
        }

        return isVisibleFormControl(element);
      })
      .map((element) => {
        const input = element as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
        const controlType = controlTypeFor(input);
        const options =
          input instanceof HTMLSelectElement
            ? Array.from(input.options).map((option) => clean(option.textContent || option.value))
            : input instanceof HTMLInputElement && (input.type === "radio" || input.type === "checkbox")
              ? Array.from(document.querySelectorAll(`input[name="${cssEscape(input.name)}"]`))
                  .map((option) => textNear(option))
                  .filter(Boolean)
              : [];

        return {
          label: textNear(input),
          selector: selectorFor(input),
          controlType,
          inputType: input instanceof HTMLInputElement ? input.type : undefined,
          options,
          required: input.hasAttribute("required") || input.getAttribute("aria-required") === "true"
        };
      });
  });
}
