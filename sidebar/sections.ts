import { createElement } from "react";
import { LineHeightIcon, WidthIcon } from "@radix-ui/react-icons";
import type { CustomVisualsController } from "../controller";
import type { ColorMode, CustomVisualsSettings, PresetValues } from "../types";
import { TABLE_HORIZONTAL_AUTO, TABLE_VERTICAL_AUTO } from "../defaults";
import type { ControlBuilders } from "./controls";

interface SectionContext {
  controller: CustomVisualsController;
  settings: CustomVisualsSettings;
  baseline: PresetValues;
  modeKey: ColorMode;
  builders: ControlBuilders;
}

export function renderColorsSection({ controller, settings: s, baseline: d, modeKey, builders }: SectionContext) {
  const { createSection, addColorItem } = builders;
  const colorsBody = createSection("colors", "Colors", "palette", async () => {
    s.overrideStrong[modeKey] = d.overrideStrong[modeKey];
    s.overrideEm[modeKey] = d.overrideEm[modeKey];
    s.overrideCode[modeKey] = d.overrideCode[modeKey];
    s.overrideCodeBg[modeKey] = d.overrideCodeBg[modeKey];
    s.overrideLink[modeKey] = d.overrideLink[modeKey];
    s.overrideLinkHover[modeKey] = d.overrideLinkHover[modeKey];
    s.overrideLinkUnresolved[modeKey] = d.overrideLinkUnresolved[modeKey];
    s.overrideHeader[modeKey] = d.overrideHeader[modeKey];
    await controller.saveSettings(true);
  });
  const colorGrid = colorsBody.createDiv({ cls: "cv-panel-control-surface cv-panel-color-grid" });
  addColorItem(colorGrid, "Bold", () => s.overrideStrong, d.overrideStrong);
  addColorItem(colorGrid, "Italic", () => s.overrideEm, d.overrideEm);
  addColorItem(colorGrid, "Code", () => s.overrideCode, d.overrideCode);
  addColorItem(colorGrid, "Code Background", () => s.overrideCodeBg, d.overrideCodeBg);
  addColorItem(colorGrid, "Links", () => s.overrideLink, d.overrideLink);
  addColorItem(colorGrid, "Link Hover", () => s.overrideLinkHover, d.overrideLinkHover);
  addColorItem(colorGrid, "Unresolved Links", () => s.overrideLinkUnresolved, d.overrideLinkUnresolved);
  addColorItem(colorGrid, "Headers", () => s.overrideHeader, d.overrideHeader);
}

export function renderTypographySection({ controller, settings: s, baseline: d, builders }: SectionContext) {
  const { createSection, createControlGroup, addSelectRow, addSliderRow } = builders;
  const typoBody = createSection("typography", "Typography", "case-sensitive", async () => {
    s.overrideFontInterface = d.overrideFontInterface;
    s.overrideFontText = d.overrideFontText;
    s.overrideFontMonospace = d.overrideFontMonospace;
    s.overrideFontSize = d.overrideFontSize;
    s.overrideHeadingScale = d.overrideHeadingScale;
    s.overrideCodeSize = d.overrideCodeSize;
    s.overrideLinkStyle = d.overrideLinkStyle;
    await controller.saveSettings(true);
  });
  const fonts = createControlGroup(typoBody, "Fonts");
  addSelectRow(fonts, "UI Font", controller.fontOptions("interface"), () => s.overrideFontInterface, (v) => (s.overrideFontInterface = v), d.overrideFontInterface);
  addSelectRow(fonts, "Text Font", controller.fontOptions("text"), () => s.overrideFontText, (v) => (s.overrideFontText = v), d.overrideFontText);
  addSelectRow(fonts, "Mono Font", controller.fontOptions("mono"), () => s.overrideFontMonospace, (v) => (s.overrideFontMonospace = v), d.overrideFontMonospace);
  const scale = createControlGroup(typoBody, "Size & Scale");
  addSliderRow(scale, "Body Font Size", 14, 24, 1, "px", () => s.overrideFontSize, (v) => (s.overrideFontSize = v), d.overrideFontSize);
  addSliderRow(scale, "Heading Scale", 0.8, 1.4, 0.05, "x", () => s.overrideHeadingScale, (v) => (s.overrideHeadingScale = v), d.overrideHeadingScale);
  addSliderRow(scale, "Code Size", 0.75, 1.1, 0.025, "em", () => s.overrideCodeSize, (v) => (s.overrideCodeSize = v), d.overrideCodeSize);
  const linksGroup = createControlGroup(typoBody, "Links");
  addSelectRow(
    linksGroup,
    "Link Underline",
    {
      "cv-link-theme": "Theme Default",
      "cv-link-none": "Never",
      "cv-link-hover": "On Hover",
      "cv-link-always": "Always",
    },
    () => s.overrideLinkStyle,
    (v) => (s.overrideLinkStyle = v),
    d.overrideLinkStyle
  );
}

export function renderLayoutSection({ controller, settings: s, baseline: d, builders }: SectionContext) {
  const { createSection, createControlGroup, addSliderRow, addSegmentedRow } = builders;
  const layoutBody = createSection("layout", "Reading Layout", "book-open", async () => {
    s.overrideLineHeight = d.overrideLineHeight;
    s.overrideLineWidth = d.overrideLineWidth;
    s.overrideTextAlign = d.overrideTextAlign;
    s.overridePSpacing = d.overridePSpacing;
    s.overrideIndent = d.overrideIndent;
    s.overrideLinePadTop = d.overrideLinePadTop;
    s.overrideLinePadBottom = d.overrideLinePadBottom;
    s.overrideListSpacing = d.overrideListSpacing;
    s.overrideSublistSpacing = d.overrideSublistSpacing;
    s.overrideHeadingSpacing = d.overrideHeadingSpacing;
    await controller.saveSettings(true);
  });
  const measure = createControlGroup(layoutBody, "Page & Measure");
  addSliderRow(measure, "Line Height", 1.2, 2.2, 0.05, "", () => s.overrideLineHeight, (v) => (s.overrideLineHeight = v), d.overrideLineHeight, createElement(LineHeightIcon));
  addSliderRow(measure, "Column Width", 500, 1100, 20, "px", () => s.overrideLineWidth, (v) => (s.overrideLineWidth = v), d.overrideLineWidth, createElement(WidthIcon));
  addSegmentedRow(
    measure,
    "Alignment",
    [
      { value: "initial", label: "Theme Default", text: "Auto" },
      { value: "left", label: "Left", icon: "align-left" },
      { value: "justify", label: "Justify", icon: "align-justify" },
    ],
    () => s.overrideTextAlign,
    (v) => (s.overrideTextAlign = v),
    d.overrideTextAlign
  );
  const paragraphs = createControlGroup(layoutBody, "Paragraphs");
  addSliderRow(paragraphs, "Paragraph Space", 0, 2.5, 0.1, "rem", () => s.overridePSpacing, (v) => (s.overridePSpacing = v), d.overridePSpacing);
  addSliderRow(paragraphs, "First-Line Indent", 0, 3, 0.25, "em", () => s.overrideIndent, (v) => (s.overrideIndent = v), d.overrideIndent);
  addSliderRow(paragraphs, "Line Pad Top", 0, 1.5, 0.05, "em", () => s.overrideLinePadTop, (v) => (s.overrideLinePadTop = v), d.overrideLinePadTop);
  addSliderRow(paragraphs, "Line Pad Bottom", 0, 1.5, 0.05, "em", () => s.overrideLinePadBottom, (v) => (s.overrideLinePadBottom = v), d.overrideLinePadBottom);
  const lists = createControlGroup(layoutBody, "Lists");
  addSliderRow(lists, "List Spacing", 0, 0.6, 0.025, "em", () => s.overrideListSpacing, (v) => (s.overrideListSpacing = v), d.overrideListSpacing);
  addSliderRow(lists, "Sublist Spacing", 0, 0.6, 0.025, "em", () => s.overrideSublistSpacing, (v) => (s.overrideSublistSpacing = v), d.overrideSublistSpacing);
  const headings = createControlGroup(layoutBody, "Headings");
  addSliderRow(headings, "Heading Top Space", 0.5, 4, 0.25, "rem", () => s.overrideHeadingSpacing, (v) => (s.overrideHeadingSpacing = v), d.overrideHeadingSpacing);
}

export function renderTablesSection({ controller, settings: s, baseline: d, modeKey, builders }: SectionContext) {
  const { createSection, createControlGroup, addColorItem, addSelectRow, addSliderRow, addSegmentedRow, addToggleRow } = builders;
  const tablesBody = createSection("tables", "Tables", "table", async () => {
    s.tableCellHalign = d.tableCellHalign;
    s.tableCellValign = d.tableCellValign;
    s.tableHeaderStyle = d.tableHeaderStyle;
    s.overrideTableHeaderBg[modeKey] = d.overrideTableHeaderBg[modeKey];
    s.overrideTableHeaderColor[modeKey] = d.overrideTableHeaderColor[modeKey];
    s.overrideTableHeaderSize = d.overrideTableHeaderSize;
    s.tableHeaderUppercase = d.tableHeaderUppercase;
    s.tableHeaderHalign = d.tableHeaderHalign;
    s.tableHeaderValign = d.tableHeaderValign;
    s.tableFirstcolStyle = d.tableFirstcolStyle;
    s.overrideTableFirstcolBg[modeKey] = d.overrideTableFirstcolBg[modeKey];
    s.overrideTableFirstcolColor[modeKey] = d.overrideTableFirstcolColor[modeKey];
    s.overrideTableFirstcolWeight = d.overrideTableFirstcolWeight;
    s.tableFirstcolHalign = d.tableFirstcolHalign;
    s.tableFirstcolValign = d.tableFirstcolValign;
    s.tableStriped = d.tableStriped;
    s.tableHover = d.tableHover;
    await controller.saveSettings(true);
  });

  const cellAlignment = createControlGroup(tablesBody, "Cell Alignment");
  addSegmentedRow(
    cellAlignment,
    "H-Align",
    [
      { value: TABLE_HORIZONTAL_AUTO, label: "Default (Markdown)", text: "Auto" },
      { value: "cv-td-halign-left", label: "Left", icon: "align-left" },
      { value: "cv-td-halign-center", label: "Center", icon: "align-center" },
      { value: "cv-td-halign-right", label: "Right", icon: "align-right" },
      { value: "cv-td-halign-justify", label: "Justify", icon: "align-justify" },
    ],
    () => s.tableCellHalign,
    (v) => (s.tableCellHalign = v),
    d.tableCellHalign
  );
  addSegmentedRow(
    cellAlignment,
    "V-Align",
    [
      { value: TABLE_VERTICAL_AUTO, label: "Default (Markdown)", text: "Auto" },
      { value: "cv-td-valign-top", label: "Top", icon: "arrow-up" },
      { value: "cv-td-valign-middle", label: "Middle", icon: "minus" },
      { value: "cv-td-valign-bottom", label: "Bottom", icon: "arrow-down" },
    ],
    () => s.tableCellValign,
    (v) => (s.tableCellValign = v),
    d.tableCellValign
  );

  const headerStyle = createControlGroup(tablesBody, "Table Header", {
    name: "Style Table Header",
    enabled: s.tableHeaderStyle,
    set: (value) => (s.tableHeaderStyle = value),
  });
  const thColors = headerStyle.createDiv({ cls: "cv-panel-color-grid" });
  addColorItem(thColors, "Header Background", () => s.overrideTableHeaderBg, d.overrideTableHeaderBg);
  addColorItem(thColors, "Header Text", () => s.overrideTableHeaderColor, d.overrideTableHeaderColor);
  addSliderRow(headerStyle, "Header Size", 0.75, 1.2, 0.05, "em", () => s.overrideTableHeaderSize, (v) => (s.overrideTableHeaderSize = v), d.overrideTableHeaderSize);
  addToggleRow(headerStyle, "Uppercase", () => s.tableHeaderUppercase, (v) => (s.tableHeaderUppercase = v));
  addSegmentedRow(
    headerStyle,
    "H-Align",
    [
      { value: "cv-th-halign-default", label: "Default", text: "Auto" },
      { value: "cv-th-halign-left", label: "Left", icon: "align-left" },
      { value: "cv-th-halign-center", label: "Center", icon: "align-center" },
      { value: "cv-th-halign-right", label: "Right", icon: "align-right" },
    ],
    () => s.tableHeaderHalign,
    (v) => (s.tableHeaderHalign = v),
    d.tableHeaderHalign
  );
  addSegmentedRow(
    headerStyle,
    "V-Align",
    [
      { value: "cv-th-valign-default", label: "Default", text: "Auto" },
      { value: "cv-th-valign-top", label: "Top", icon: "arrow-up" },
      { value: "cv-th-valign-middle", label: "Middle", icon: "minus" },
      { value: "cv-th-valign-bottom", label: "Bottom", icon: "arrow-down" },
    ],
    () => s.tableHeaderValign,
    (v) => (s.tableHeaderValign = v),
    d.tableHeaderValign
  );

  const firstColumn = createControlGroup(tablesBody, "First Column", {
    name: "Style First Column",
    enabled: s.tableFirstcolStyle,
    set: (value) => (s.tableFirstcolStyle = value),
  });
  const fcColors = firstColumn.createDiv({ cls: "cv-panel-color-grid" });
  addColorItem(fcColors, "First Column Background", () => s.overrideTableFirstcolBg, d.overrideTableFirstcolBg);
  addColorItem(fcColors, "First Column Text", () => s.overrideTableFirstcolColor, d.overrideTableFirstcolColor);
  addSelectRow(
    firstColumn,
    "Weight",
    { "400": "Normal", "500": "Medium", "600": "Semibold", "700": "Bold" },
    () => s.overrideTableFirstcolWeight,
    (v) => (s.overrideTableFirstcolWeight = v),
    d.overrideTableFirstcolWeight
  );
  addSegmentedRow(
    firstColumn,
    "H-Align",
    [
      { value: "cv-fc-halign-default", label: "Default", text: "Auto" },
      { value: "cv-fc-halign-left", label: "Left", icon: "align-left" },
      { value: "cv-fc-halign-center", label: "Center", icon: "align-center" },
      { value: "cv-fc-halign-right", label: "Right", icon: "align-right" },
    ],
    () => s.tableFirstcolHalign,
    (v) => (s.tableFirstcolHalign = v),
    d.tableFirstcolHalign
  );
  addSegmentedRow(
    firstColumn,
    "V-Align",
    [
      { value: "cv-fc-valign-default", label: "Default", text: "Auto" },
      { value: "cv-fc-valign-top", label: "Top", icon: "arrow-up" },
      { value: "cv-fc-valign-middle", label: "Middle", icon: "minus" },
      { value: "cv-fc-valign-bottom", label: "Bottom", icon: "arrow-down" },
    ],
    () => s.tableFirstcolValign,
    (v) => (s.tableFirstcolValign = v),
    d.tableFirstcolValign
  );

  const rowAppearance = createControlGroup(tablesBody, "Row Appearance");
  addToggleRow(rowAppearance, "Zebra Striped Rows", () => s.tableStriped, (v) => (s.tableStriped = v));
  addToggleRow(rowAppearance, "Row Hover Highlight", () => s.tableHover, (v) => (s.tableHover = v));
}
