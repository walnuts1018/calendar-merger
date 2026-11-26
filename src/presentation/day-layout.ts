export interface DayLayoutItem {
  id: string;
  top: number;
  height: number;
  /** 日の列の幅に対する左端の割合(%) */
  left: number;
}

/**
 * 右隣の重なる予定までの距離に対する、予定の幅の倍率。
 * Google Calendarの週表示では、右に時間が重なる予定がある予定は、その予定の左端までの距離の1.7倍の幅で描画される。
 */
const overlapWidthRatio = 1.7;

/** 左端の割合を同じ位置とみなす許容誤差(%) */
const leftTolerance = 0.01;

/**
 * 週表示と日表示で、1日分の時間指定の予定の幅をGoogle Calendarと同じ規則で計算する。
 * 予定を統合して一部のコピーを非表示にすると、非表示のコピーが占めていた幅が空いたまま、
 * 残った予定が必要以上に細くなる。表示する予定の左端は変えずに、幅だけを計算し直すために使う。
 *
 * 幅の規則は、ネイティブの描画結果から確認したものである。
 * 時間が重なる予定のうち、自分より右に左端がある最も近い予定までの距離の1.7倍が幅になる。
 * そのような予定がなければ、列の右端までが幅になる。
 */
export function layoutDayColumnWidths(items: readonly DayLayoutItem[]): Map<string, number> {
  const widths = new Map<string, number>();
  for (const item of items) {
    const nearestRight = Math.min(
      ...items
        .filter(
          (other) =>
            other.left > item.left + leftTolerance &&
            other.top < item.top + item.height &&
            item.top < other.top + other.height,
        )
        .map((other) => other.left),
    );
    const toEdge = 100 - item.left;
    widths.set(
      item.id,
      Number.isFinite(nearestRight)
        ? Math.min((nearestRight - item.left) * overlapWidthRatio, toEdge)
        : toEdge,
    );
  }
  return widths;
}
