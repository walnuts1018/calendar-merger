export interface DayLayoutItem {
  id: string;
  top: number;
  height: number;
  /** 同じ位置・高さの予定の並び順を決める値。Google Calendarが描画した順序を渡す。 */
  order: number;
}

export interface DayLayoutPosition {
  /** 日の列の幅に対する割合(%) */
  left: number;
  /** 日の列の幅に対する割合(%) */
  width: number;
}

/**
 * 重なった予定の1つ右の列に対して、重ねて表示する幅の割合。
 * Google Calendarの週表示では、右隣の列にも重なる予定の幅は列幅の1.7倍になっている。
 */
const overlapWidthRatio = 1.7;

/**
 * 週表示と日表示で、1日分の時間指定の予定の横位置と幅をGoogle Calendarと同じ規則で計算する。
 * 予定を統合して一部のコピーを非表示にすると、元の配置では非表示のコピーの分だけ列が空いたままになり、
 * 予定が必要以上に細くなるため、表示する予定だけで配置し直すときに使う。
 *
 * 配置の規則は次のとおりで、ネイティブの描画結果から確認したものである。
 * 時間が連鎖して重なる予定を1つのまとまりとし、開始が早く長い予定から順に、空いている最も左の列へ置く。
 * 左端は`列番号 / まとまりの列数`である。
 * 幅は、右の列に時間が重なる予定があれば、その列までの間隔に応じた幅(右隣なら列幅の1.7倍)、
 * なければ右端までである。
 */
export function layoutDayColumn(items: readonly DayLayoutItem[]): Map<string, DayLayoutPosition> {
  const sorted = items.toSorted(
    (left, right) => left.top - right.top || right.height - left.height || left.order - right.order,
  );
  const result = new Map<string, DayLayoutPosition>();

  let cluster: DayLayoutItem[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;
  for (const item of sorted) {
    if (item.top >= clusterEnd) {
      layoutCluster(cluster, result);
      cluster = [];
    }
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.top + item.height);
  }
  layoutCluster(cluster, result);
  return result;
}

function layoutCluster(
  cluster: readonly DayLayoutItem[],
  result: Map<string, DayLayoutPosition>,
): void {
  const columnEnds: number[] = [];
  const placed = cluster.map((item) => {
    let column = columnEnds.findIndex((end) => end <= item.top);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = item.top + item.height;
    return { item, column };
  });
  const columnCount = columnEnds.length;

  for (const { item, column } of placed) {
    const nearestRightColumn = Math.min(
      ...placed
        .filter(
          (other) =>
            other.column > column &&
            other.item.top < item.top + item.height &&
            item.top < other.item.top + other.item.height,
        )
        .map((other) => other.column),
    );
    const columnSpan = Number.isFinite(nearestRightColumn)
      ? nearestRightColumn - column - 1 + overlapWidthRatio
      : columnCount - column;
    result.set(item.id, {
      left: (column / columnCount) * 100,
      width: (columnSpan / columnCount) * 100,
    });
  }
}
