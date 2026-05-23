export type DemoPreset = {
  id: string;
  label: string;
  hint: string;
  address: string;
};

export const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: "matraville-demo",
    label: "Matraville NSW demo",
    hint: "Wrong state + suburb typo",
    address: `58 WATERTON AVE
MATRAVILLe Victoria 2036`,
  },
  {
    id: "parcel",
    label: "Parcel collect",
    hint: "Alternate delivery program",
    address: `parcel collect 10191 42662
27 betty cuthbert avenue
ermington nsw 2115`,
  },
  {
    id: "po-box",
    label: "PO Box",
    hint: "Post office constraints",
    address: `po box 115
bondi junction nsw 2022`,
  },
  {
    id: "incomplete",
    label: "Incomplete",
    hint: "Triggers high risk",
    address: `warehouse receiving dock near sydney airport`,
  },
  {
    id: "clean",
    label: "Clean residential",
    hint: "Low risk path",
    address: `12 smith street
melbourne vic 3000`,
  },
] as const;
