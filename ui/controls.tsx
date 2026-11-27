import { setIcon } from "obsidian";
import { Button } from "@base-ui/react/button";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { Fragment, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

/** Renders an Obsidian Lucide icon without recreating SVG nodes across parent re-renders. */
function ObsidianIcon({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current) setIcon(ref.current, name);
  }, [name]);
  return <span className="cv-panel-label-icon" aria-hidden="true" ref={ref} />;
}

const EDITED_SUFFIX = " (edited)";

function formatOptionLabel(name: string): ReactNode {
  if (!name.endsWith(EDITED_SUFFIX)) return name;
  return (
    <>
      {name.slice(0, -EDITED_SUFFIX.length)}
      <span className="cv-ui-select-suffix">{EDITED_SUFFIX}</span>
    </>
  );
}

// shadcn/ui Base UI recipes adapted to Obsidian's CSS variables and build.
export function Select({
  label,
  options,
  initialValue,
  selectedValue,
  mutedValue,
  markedValues,
  separatorBefore,
  showModifiedIndicator,
  onChange,
}: {
  label: string;
  options: Record<string, string>;
  initialValue: string;
  selectedValue?: string;
  mutedValue?: string;
  markedValues?: string[];
  separatorBefore?: string[];
  showModifiedIndicator?: boolean;
  onChange: (value: string) => void;
}) {
  const [localValue, setValue] = useState(initialValue);
  const value = selectedValue ?? localValue;
  return (
    <SelectPrimitive.Root
      items={options}
      modal={false}
      value={value}
      onValueChange={(next) => {
        if (next === null) return;
        if (selectedValue === undefined) setValue(next);
        onChange(next);
      }}
    >
      <SelectPrimitive.Trigger className="cv-ui-select" aria-label={label} title={options[value] ?? value} data-slot="select-trigger">
        <span className="cv-ui-select-caption">
          <SelectPrimitive.Value className="cv-ui-select-value" data-muted={value === mutedValue || undefined}>
            {(current: string | null) => formatOptionLabel(current !== null ? (options[current] ?? current) : "")}
          </SelectPrimitive.Value>
          {showModifiedIndicator && <span className="cv-panel-preset-dot" aria-hidden="true" />}
        </span>
        <SelectPrimitive.Icon className="cv-ui-chevron"><span /></SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner className="cv-ui-select-positioner" align="end" sideOffset={5} alignItemWithTrigger={false}>
          <SelectPrimitive.Popup className="cv-ui-select-popup" data-slot="select-content">
            <SelectPrimitive.List>
              {Object.entries(options).map(([id, name]) => (
                <Fragment key={id}>
                  {separatorBefore?.includes(id) && <SelectPrimitive.Separator render={<hr />} className="cv-ui-select-separator" />}
                  <SelectPrimitive.Item value={id} className="cv-ui-select-item" data-muted={id === mutedValue || undefined} data-slot="select-item">
                    <SelectPrimitive.ItemText className="cv-ui-select-caption">
                      {markedValues?.includes(id) && <span className="cv-panel-preset-dot cv-panel-preset-option-dot" aria-hidden="true" />}
                      <span>{formatOptionLabel(name)}</span>
                    </SelectPrimitive.ItemText>
                    <SelectPrimitive.ItemIndicator className="cv-ui-select-check">✓</SelectPrimitive.ItemIndicator>
                  </SelectPrimitive.Item>
                </Fragment>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export function Switch({ label, cardIcon, ...props }: SwitchPrimitive.Root.Props & { label: string; cardIcon?: string }) {
  const thumb = <SwitchPrimitive.Thumb className="cv-ui-switch-thumb" data-slot="switch-thumb" />;
  return (
    <SwitchPrimitive.Root {...props} className={cardIcon ? "cv-ui-switch-card" : "cv-ui-switch"} data-slot="switch" aria-label={label}>
      {cardIcon ? (
        <>
          <span className="cv-panel-label-wrap">
            <ObsidianIcon name={cardIcon} />
            <span className="cv-panel-label">{label}</span>
          </span>
          <span className="cv-ui-switch" aria-hidden="true">{thumb}</span>
        </>
      ) : thumb}
    </SwitchPrimitive.Root>
  );
}

export function ResetButton({ className, children = "↺", ...props }: ComponentProps<typeof Button>) {
  return <Button {...props} type="button" className={className} data-slot="button">{children}</Button>;
}

export function SliderField({
  label,
  icon,
  iconName,
  min,
  max,
  step,
  unit,
  initialValue,
  defaultValue,
  onChange,
  onCommit,
}: {
  label: string;
  icon?: ReactNode;
  iconName?: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  initialValue: number;
  defaultValue: number;
  onChange: (value: number) => void;
  onCommit: () => void;
}) {
  const [value, setValue] = useState(initialValue);
  const format = (number: number) => `${Number(number.toFixed(8))}${unit}`;
  const resetLabel = `Reset ${label} to ${format(defaultValue)}`;

  const update = (next: number) => {
    setValue(next);
    onChange(next);
  };

  return (
    <>
      <div className="cv-panel-slider-head">
        <span className="cv-panel-label-wrap">
          {icon ? (
            <span className="cv-panel-label-icon" aria-hidden="true">{icon}</span>
          ) : (
            iconName && <ObsidianIcon name={iconName} />
          )}
          <span className="cv-panel-label">{label}</span>
        </span>
        <div className="cv-panel-slider-val">
          <span className="cv-panel-slider-value">{format(value)}</span>
          <ResetButton
            className="cv-panel-mini-reset"
            data-default={value === defaultValue}
            title={resetLabel}
            aria-label={resetLabel}
            onClick={() => {
              update(defaultValue);
              onCommit();
            }}
          />
        </div>
      </div>
      <SliderPrimitive.Root
        data-slot="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        thumbAlignment="edge"
        onValueChange={(next) => update(next)}
        onValueCommitted={onCommit}
      >
        <SliderPrimitive.Control className="cv-ui-slider-control">
          <SliderPrimitive.Track className="cv-ui-slider-track" data-slot="slider-track">
            <SliderPrimitive.Indicator className="cv-ui-slider-range" data-slot="slider-range" />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            className="cv-ui-slider-thumb"
            data-slot="slider-thumb"
            aria-label={label}
            getAriaValueText={(_, number) => format(number)}
          />
        </SliderPrimitive.Control>
      </SliderPrimitive.Root>
    </>
  );
}
