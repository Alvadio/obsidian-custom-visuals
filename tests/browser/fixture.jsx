import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Select, SliderField, Switch } from "../../ui/controls";

function Fixture() {
  const [selected, select] = useState("first");
  const [enabled, enable] = useState(false);
  const [size, resize] = useState(14);
  const [changes, countChange] = useState(0);
  const [commits, countCommit] = useState(0);
  const [cardEnabled, setCardEnabled] = useState(true);
  const [cardChanges, countCardChange] = useState(0);
  const [font, setFont] = useState("serif");
  const [fontChanges, countFontChange] = useState(0);
  return <>
    <section><Select label="Preset" options={{ first: "First", second: "Second", third: "Third (edited)" }}
      initialValue="first" selectedValue={selected} markedValues={["third"]}
      onChange={(value) => { select(value); countChange((count) => count + 1); }} /></section>
    <section><Switch label="Controlled switch" checked={enabled} onCheckedChange={enable} /></section>
    <section><SliderField label="Body Font Size" min={10} max={20} step={1} unit="px"
      initialValue={14} defaultValue={14} onChange={resize} onCommit={() => countCommit((count) => count + 1)} /></section>
    <button onClick={() => select("first")}>Select First</button>
    <section><Switch label="Edit preset" defaultChecked={true} cardIcon="sliders-horizontal"
      onCheckedChange={(next) => { setCardEnabled(next); countCardChange((count) => count + 1); }} /></section>
    <section><Select label="Text Font" options={{ serif: "Serif", mono: "Mono" }} initialValue="serif"
      onChange={(next) => { setFont(next); countFontChange((count) => count + 1); }} /></section>
    <output data-testid="state">{JSON.stringify({ selected, enabled, size, changes, commits, cardEnabled, cardChanges, font, fontChanges })}</output>
  </>;
}
createRoot(document.getElementById("root")).render(<Fixture />);
