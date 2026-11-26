import { describe, expect, it } from "vitest";

import { layoutDayColumnWidths } from "../../src/presentation/day-layout";

describe("1日分の予定の幅", () => {
  // 以下の入力と期待値は、Google Calendarの週表示が実際に描画した配置から取得している。
  it("右に重なる予定がある予定は、その予定までの距離の1.7倍の幅にする", () => {
    const lefts = [0, 16.6667, 33.3333, 50, 66.6667, 83.3333];
    const widths = layoutDayColumnWidths(
      lefts.map((left, index) => ({
        id: `e${index}`,
        top: index < 2 ? 599 : 623,
        height: 46,
        left,
      })),
    );
    const expected = [28.3333, 28.3333, 28.3333, 28.3333, 28.3333, 16.6667];
    expected.forEach((width, index) => expect(widths.get(`e${index}`)).toBeCloseTo(width, 2));
  });

  it("右に重なる予定がなければ右端まで広げる", () => {
    const widths = layoutDayColumnWidths([
      { id: "long", top: 815, height: 46, left: 0 },
      { id: "short-before", top: 815, height: 22, left: 18.1818 },
      { id: "after", top: 839, height: 22, left: 18.1818 },
    ]);
    expect(widths.get("after")).toBeCloseTo(81.8182, 2);
  });

  it("長い予定は右隣の短い予定までの距離で幅を決める", () => {
    const widths = layoutDayColumnWidths([
      { id: "long", top: 503, height: 358, left: 20 },
      { id: "a", top: 503, height: 22, left: 26.6667 },
      { id: "b", top: 503, height: 22, left: 51.1111 },
      { id: "c", top: 503, height: 22, left: 75.5556 },
    ]);
    expect(widths.get("long")).toBeCloseTo(11.3333, 2);
    expect(widths.get("a")).toBeCloseTo(41.5556, 2);
    expect(widths.get("c")).toBeCloseTo(24.4444, 2);
  });
});
