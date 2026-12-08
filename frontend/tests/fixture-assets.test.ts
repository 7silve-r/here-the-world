import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { characterRoster, orangeJuiceCharacters } from "./fixtures/characters";

describe("local artwork used by preview fixtures", () => {
  it("keeps the fixture images available without adding decorative wall positions", () => {
    for (const id of characterRoster) {
      expect(existsSync(`public${orangeJuiceCharacters[id].src}`)).toBe(true);
      expect(existsSync(`public${orangeJuiceCharacters[id].portrait}`)).toBe(
        true,
      );
    }
  });
});
