// Original archer designs. Bright, sunny colours with simple cel shading.

export type HatKind = "none" | "hood" | "bandana" | "straw" | "cap";
export type HairKind = "tuft" | "bowl" | "pony" | "bun" | "spiky";

export interface Skin {
  id: number;
  name: string;
  tunic: string;
  tunicShade: string;
  trim: string;
  hair: string;
  hairShade: string;
  hairLight: string;
  hat: HatKind;
  hatColor: string;
  hairStyle: HairKind;
  skin: string;
  skinShade: string;
  bow: string;
  bowShade: string;
  fletch: string;
  eyes: string;
  boot: string;
}

export const SKINS: Skin[] = [
  {
    id: 0,
    name: "Sunny Scout",
    tunic: "#38A9E3",
    tunicShade: "#2482BC",
    trim: "#FFD34E",
    hair: "#F7C445",
    hairShade: "#D99A26",
    hairLight: "#FFE38A",
    hat: "none",
    hatColor: "#FFD34E",
    hairStyle: "tuft",
    skin: "#F6BE92",
    skinShade: "#DE9A6E",
    bow: "#B9713E",
    bowShade: "#8C5028",
    fletch: "#FFF1C9",
    eyes: "#2E78AD",
    boot: "#7C4B2B",
  },
  {
    id: 1,
    name: "Leaf Runner",
    tunic: "#6CC24A",
    tunicShade: "#4C9D38",
    trim: "#FFE27A",
    hair: "#6B4226",
    hairShade: "#4A2B16",
    hairLight: "#96633F",
    hat: "bandana",
    hatColor: "#2E9BD6",
    hairStyle: "bowl",
    skin: "#E8A774",
    skinShade: "#C98551",
    bow: "#9C6238",
    bowShade: "#70401F",
    fletch: "#FFE27A",
    eyes: "#3D7A2E",
    boot: "#5E3A22",
  },
  {
    id: 2,
    name: "Coral Dodger",
    tunic: "#FF8A5C",
    tunicShade: "#DD6440",
    trim: "#FFF1C9",
    hair: "#33406B",
    hairShade: "#232C4D",
    hairLight: "#55679C",
    hat: "none",
    hatColor: "#FFF1C9",
    hairStyle: "pony",
    skin: "#C98A5E",
    skinShade: "#A96C43",
    bow: "#8C5A3C",
    bowShade: "#633D25",
    fletch: "#FFE27A",
    eyes: "#7A4A2A",
    boot: "#4C3324",
  },
  {
    id: 3,
    name: "Harbor Hood",
    tunic: "#3BA7A0",
    tunicShade: "#2A837D",
    trim: "#FFD34E",
    hair: "#A0522D",
    hairShade: "#7A3A1D",
    hairLight: "#C97850",
    hat: "hood",
    hatColor: "#2F8F8A",
    hairStyle: "tuft",
    skin: "#F2B98A",
    skinShade: "#D69564",
    bow: "#B9713E",
    bowShade: "#8C5028",
    fletch: "#FFF1C9",
    eyes: "#2E8C7A",
    boot: "#6E4A30",
  },
  {
    id: 4,
    name: "Straw Hat Skipper",
    tunic: "#FFD34E",
    tunicShade: "#E3AC2C",
    trim: "#2E9BD6",
    hair: "#7A4A2A",
    hairShade: "#57321A",
    hairLight: "#A56F49",
    hat: "straw",
    hatColor: "#F3D98B",
    hairStyle: "bowl",
    skin: "#E8A774",
    skinShade: "#C98551",
    bow: "#8C5A3C",
    bowShade: "#633D25",
    fletch: "#FF8A5C",
    eyes: "#3F6FA8",
    boot: "#6B4128",
  },
  {
    id: 5,
    name: "Plum Pirate",
    tunic: "#9A6BD8",
    tunicShade: "#7A4DB6",
    trim: "#FFD34E",
    hair: "#3B2B47",
    hairShade: "#261A30",
    hairLight: "#5C4670",
    hat: "bandana",
    hatColor: "#FFD34E",
    hairStyle: "spiky",
    skin: "#F6BE92",
    skinShade: "#DE9A6E",
    bow: "#C98A4B",
    bowShade: "#96602B",
    fletch: "#7CE0D3",
    eyes: "#6B3F9E",
    boot: "#3F2A3F",
  },
  {
    id: 6,
    name: "Mint Ranger",
    tunic: "#4FC7A4",
    tunicShade: "#34A182",
    trim: "#FF8A5C",
    hair: "#F7C445",
    hairShade: "#D99A26",
    hairLight: "#FFE38A",
    hat: "cap",
    hatColor: "#FF8A5C",
    hairStyle: "bun",
    skin: "#C98A5E",
    skinShade: "#A96C43",
    bow: "#A86B3F",
    bowShade: "#7C4A27",
    fletch: "#FFF1C9",
    eyes: "#2F8E82",
    boot: "#5E3A22",
  },
  {
    id: 7,
    name: "Sky Captain",
    tunic: "#4E7FE0",
    tunicShade: "#3962BC",
    trim: "#FFF1C9",
    hair: "#F1E9D8",
    hairShade: "#CFC3AB",
    hairLight: "#FFFFFF",
    hat: "cap",
    hatColor: "#FFD34E",
    hairStyle: "spiky",
    skin: "#F2B98A",
    skinShade: "#D69564",
    bow: "#B9713E",
    bowShade: "#8C5028",
    fletch: "#FFD34E",
    eyes: "#4C6FB5",
    boot: "#4A3A50",
  },
];

export function skinOf(id: number): Skin {
  return SKINS[((id | 0) % SKINS.length + SKINS.length) % SKINS.length];
}

/** Colour used for minimap dots, arrows trails and fletching. */
export function skinAccent(id: number): string {
  return skinOf(id).trim;
}
