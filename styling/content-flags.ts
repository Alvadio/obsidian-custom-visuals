export const HEADING_CODE_CLASS = "cv-heading-code";
export const QUOTE_CONTENT_CLASS = "cv-quote-content";
export const QUOTE_TEXT_CLASS = "cv-quote-text";
const headings = "h1, h2, h3, h4, h5, h6";

export function setContentFlag(element: HTMLElement, name: string, enabled: boolean) {
  if (element.classList.contains(name) !== enabled) element.classList.toggle(name, enabled);
}

/** Runs on Markdown fragments and on already-rendered content at style application. */
export function markHeadingsWithCode(element: HTMLElement) {
  const mark = (heading: HTMLElement) => setContentFlag(heading, HEADING_CODE_CLASS, Boolean(heading.querySelector("code")));
  if (element.matches(headings)) mark(element);
  element.querySelectorAll<HTMLElement>(headings).forEach(mark);
}

export function clearContentFlags(element: HTMLElement) {
  element.querySelectorAll<HTMLElement>(`.${HEADING_CODE_CLASS}, .${QUOTE_CONTENT_CLASS}, .${QUOTE_TEXT_CLASS}`)
    .forEach((node) => node.classList.remove(HEADING_CODE_CLASS, QUOTE_CONTENT_CLASS, QUOTE_TEXT_CLASS));
}
