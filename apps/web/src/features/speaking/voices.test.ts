import { expect, it } from "vitest";
import { voiceLabel } from "./voices";

it.each([
  ["Microsoft David Desktop", "en-US", "David en-US"],
  ["Microsoft Carly Online (Natural) - English (Australia)", "en-AU", "Carly en-AU"],
  ["Microsoft Zira", "en_US", "Zira en-US"],
  ["Daniel (English UK)", "en-GB", "Daniel en-GB"],
])("shortens %s without changing its locale", (name, lang, expected) => {
  expect(voiceLabel({ id: "unchanged-provider-id", name, lang })).toBe(expected);
});
