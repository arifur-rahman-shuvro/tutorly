export type LabelStyle = "en" | "bn";

const EN = ["A", "B", "C", "D", "E", "F", "G", "H"];
const BN = ["ক", "খ", "গ", "ঘ", "ঙ", "চ", "ছ", "জ"];
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii"];

/** Label shown next to option number k (0-based): A B C D... or ক খ গ ঘ... */
export const optionLabel = (style: string | null | undefined, k: number) => (style === "bn" ? BN : EN)[k] ?? String(k + 1);

/** Statement numbering used by multi-statement (বহুপদী) questions: i, ii, iii... */
export const romanLabel = (k: number) => ROMAN[k] ?? String(k + 1);

export const EN_LETTERS = EN;
export const BN_LETTERS = BN;
