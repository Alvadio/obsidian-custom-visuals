import type { ColorMode, CustomVisualsSettings, PresetPatch } from "../types";
import { TABLE_HORIZONTAL_AUTO, TABLE_VERTICAL_AUTO } from "../defaults";
import { PRESET_VARIABLES, presetCssValue } from "./theme";
import { clearContentFlags, markHeadingsWithCode } from "./content-flags";

export class DocumentStyles {
  private styledDocuments = new Set<Document>();

  add(doc: Document) { this.styledDocuments.add(doc); }
  delete(doc: Document) { this.styledDocuments.delete(doc); }
  dispose(documents: Document[]) {
    this.clearBodyState(documents);
    for (const doc of new Set([...this.styledDocuments, ...documents])) {
      if (!doc.defaultView?.closed) clearContentFlags(doc.body);
    }
    this.styledDocuments.clear();
  }

  targetDocuments(documents: Document[]): Document[] {
    const docs = new Set<Document>(documents);
    for (const doc of Array.from(this.styledDocuments)) {
      if (!doc.defaultView || doc.defaultView.closed) {
        this.styledDocuments.delete(doc);
      } else {
        docs.add(doc);
      }
    }
    return [...docs];
  }

  clearBodyState(documents: Document[]) {
    for (const doc of new Set([...this.styledDocuments, ...documents])) {
      if (doc.defaultView?.closed) continue;
      const body = doc.body;
      Array.from(body.classList)
        .filter((cls) => cls.startsWith("cv-"))
        .forEach((cls) => body.classList.remove(cls));

      body.style.removeProperty("--cv-fold-duration");
      for (const [, token] of PRESET_VARIABLES) {
        body.style.removeProperty(`--override-${token}`);
      }
    }
  }

  applySettings(s: CustomVisualsSettings, patch: PresetPatch, mode: ColorMode, darkCls: string, lightCls: string, documents: Document[]) {
    const foldDuration = `${s.foldDuration}ms`;
    const hasPatch = Object.keys(patch).length > 0;

    for (const doc of documents) {
      this.styledDocuments.add(doc);
      const body = doc.body;
      body.querySelectorAll<HTMLElement>(".markdown-rendered").forEach(markHeadingsWithCode);
      body.classList.add(darkCls, lightCls);
      if (s.overrideIndent > 0) body.classList.add("cv-first-line-indent");
      body.style.setProperty("--cv-fold-duration", foldDuration);
      if (!hasPatch) continue;

      body.classList.add("cv-use-overrides", s.overrideLinkStyle);

      if (patch.overrideFontSize !== undefined) body.classList.add("cv-override-font-size");
      if (patch.overrideLinkUnresolved !== undefined || patch.overrideLink !== undefined) {
        body.classList.add("cv-override-link-unresolved");
      }
      if (patch.overrideIndent !== undefined || patch.overrideLinePadTop !== undefined || patch.overrideLinePadBottom !== undefined) {
        body.classList.add("cv-override-paragraph-box");
      }
      if (patch.overrideLinePadTop !== undefined || patch.overrideLinePadBottom !== undefined) {
        body.classList.add("cv-override-line-pad");
      }
      if (patch.overrideListSpacing !== undefined || patch.overrideSublistSpacing !== undefined) {
        body.classList.add("cv-override-lists");
      }
      if (patch.overrideSublistSpacing !== undefined) body.classList.add("cv-override-sublist");
      if (patch.overridePSpacing !== undefined) body.classList.add("cv-override-p-spacing");
      if (patch.overrideHeadingSpacing !== undefined || patch.overridePSpacing !== undefined) {
        body.classList.add("cv-override-heading-spacing");
      }
      if (patch.overrideCodeSize !== undefined || patch.overrideHeadingScale !== undefined || patch.overrideCodeBg !== undefined) {
        body.classList.add("cv-override-heading-code");
      }
      if (patch.overrideTextAlign !== undefined) body.classList.add("cv-override-text-align");

      if (s.tableCellHalign !== TABLE_HORIZONTAL_AUTO || s.tableCellValign !== TABLE_VERTICAL_AUTO) {
        body.classList.add("cv-table-align-style", s.tableCellHalign, s.tableCellValign);
      }
      if (s.tableHeaderStyle) {
        body.classList.add("cv-table-header-style", s.tableHeaderHalign, s.tableHeaderValign);
        if (s.tableHeaderUppercase) body.classList.add("cv-table-header-uppercase");
      }
      if (s.tableFirstcolStyle) {
        body.classList.add("cv-table-firstcol-style", s.tableFirstcolHalign, s.tableFirstcolValign);
      }
      if (s.tableStriped) body.classList.add("cv-table-striped");
      if (s.tableHover) body.classList.add("cv-table-hover");

      for (const [key, token, unit = ""] of PRESET_VARIABLES) {
        const value = patch[key];
        if (value !== undefined) {
          body.style.setProperty(`--override-${token}`, presetCssValue(key, value, mode, unit));
        }
      }
    }
  }
}
