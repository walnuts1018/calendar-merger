import { describe, expect, it } from "vitest";

import { layoutDayColumn } from "../../src/presentation/day-layout";

let nextOrder = 0;

function item(id: string, top: number, height: number, left: number, affected = false) {
  return { id, top, height, left, order: nextOrder++, affected };
}

describe("1日分の予定の配置", () => {
  // 以下の入力と期待値は、Google Calendarの週表示が実際に描画した配置から取得している。
  it("右に重なる予定がある予定は、その予定までの距離の1.7倍の幅にする", () => {
    const lefts = [0, 16.6667, 33.3333, 50, 66.6667, 83.3333];
    const layout = layoutDayColumn(
      lefts.map((left, index) => item(`e${index}`, index < 2 ? 599 : 623, 46, left)),
    );
    const expected = [28.3333, 28.3333, 28.3333, 28.3333, 28.3333, 16.6667];
    expected.forEach((width, index) =>
      expect(layout.get(`e${index}`)?.width).toBeCloseTo(width, 2),
    );
  });

  it("右に重なる予定がなければ右端まで広げる", () => {
    const layout = layoutDayColumn([
      item("long", 815, 46, 0),
      item("short-before", 815, 22, 18.1818),
      item("after", 839, 22, 18.1818),
    ]);
    expect(layout.get("after")?.width).toBeCloseTo(81.8182, 2);
  });

  it("長い予定は右隣の短い予定までの距離で幅を決める", () => {
    const layout = layoutDayColumn([
      item("long", 503, 100, 20),
      item("a", 503, 22, 26.6667),
      item("b", 503, 22, 51.1111),
      item("c", 503, 22, 75.5556),
    ]);
    expect(layout.get("long")?.width).toBeCloseTo(11.3333, 2);
    expect(layout.get("a")?.width).toBeCloseTo(41.5556, 2);
    expect(layout.get("c")?.width).toBeCloseTo(24.4444, 2);
  });

  it("統合の影響を受けたまとまりでも、同じ時間帯の予定はネイティブと同じ間隔と幅で並べる", () => {
    const layout = layoutDayColumn(
      Array.from({ length: 10 }, (_, index) => item(`e${index}`, 479, 10, index * 10, true)),
    );
    for (let index = 0; index < 10; index += 1) {
      expect(layout.get(`e${index}`)?.left).toBeCloseTo(index * 10, 2);
      expect(layout.get(`e${index}`)?.width).toBeCloseTo(index === 9 ? 10 : 17, 2);
    }
  });

  it("レーンが十分に広いときは右隣の予定と重ねない", () => {
    const layout = layoutDayColumn(
      [item("a", 100, 40, 0, true), item("b", 100, 40, 50, true)],
      240,
    );
    expect(layout.get("a")?.width).toBeCloseTo(50, 2);
    expect(layout.get("b")?.left).toBeCloseTo(50, 2);
  });

  it("長い予定は右端の帯に寄せ、短い予定は残りの幅を使う", () => {
    const layout = layoutDayColumn(
      [item("long", 0, 400, 50), item("a", 0, 22, 0), item("b", 0, 22, 25), item("c", 100, 22, 0)],
      100,
    );
    const long = layout.get("long");
    expect(long?.left).toBeGreaterThanOrEqual(60);
    expect((long?.left ?? 0) + (long?.width ?? 0)).toBeCloseTo(100, 2);
    for (const id of ["a", "b", "c"]) {
      const short = layout.get(id);
      expect((short?.left ?? 0) + (short?.width ?? 0)).toBeLessThanOrEqual(
        (long?.left ?? 0) + 0.01,
      );
    }
  });

  it("同じくらいの長さの予定は帯に寄せない", () => {
    const layout = layoutDayColumn([item("a", 0, 200, 0), item("b", 0, 200, 50)], 100);
    expect(layout.get("b")?.left).toBe(50);
  });

  it("統合の影響を受けていないまとまりの左端は変えない", () => {
    const layout = layoutDayColumn([item("a", 100, 40, 0), item("b", 100, 40, 50)]);
    expect(layout.get("b")?.left).toBe(50);
  });
});
