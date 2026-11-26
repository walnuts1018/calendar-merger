import { describe, expect, it } from "vitest";

import { layoutDayColumn } from "../../src/presentation/day-layout";

function items(specs: ReadonlyArray<readonly [top: number, height: number, count: number]>) {
  let order = 0;
  return specs.flatMap(([top, height, count]) =>
    Array.from({ length: count }, () => ({ id: `e${order}`, top, height, order: order++ })),
  );
}

function round(value: number | undefined): number {
  return Math.round((value ?? Number.NaN) * 10000) / 10000;
}

describe("1日分の予定の配置", () => {
  // 以下の期待値は、Google Calendarの週表示が実際に描画した配置から取得している。
  it("時刻が連鎖して重なる予定を1つのまとまりとして列に並べる", () => {
    const layout = layoutDayColumn(
      items([
        [599, 46, 2],
        [623, 46, 4],
      ]),
    );
    const lefts = [...layout.values()].map(({ left }) => round(left));
    const widths = [...layout.values()].map(({ width }) => round(width));
    expect(lefts).toEqual([0, 16.6667, 33.3333, 50, 66.6667, 83.3333]);
    expect(widths).toEqual([28.3333, 28.3333, 28.3333, 28.3333, 28.3333, 16.6667]);
  });

  it("右の列に重なる予定がなければ右端まで広げる", () => {
    const layout = layoutDayColumn(
      items([
        [815, 46, 2],
        [815, 22, 9],
        [839, 22, 1],
      ]),
    );
    const last = layout.get("e11");
    expect(round(last?.left)).toBe(18.1818);
    expect(round(last?.width)).toBe(81.8182);
  });

  it("重ならない予定は別のまとまりとして列全体に配置する", () => {
    const layout = layoutDayColumn(
      items([
        [100, 22, 1],
        [200, 22, 1],
      ]),
    );
    expect([...layout.values()]).toEqual([
      { left: 0, width: 100 },
      { left: 0, width: 100 },
    ]);
  });
});
