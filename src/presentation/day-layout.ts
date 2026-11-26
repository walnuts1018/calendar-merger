export interface DayLayoutItem {
  id: string;
  top: number;
  height: number;
  /** 日の列の幅に対する左端の割合(%) */
  left: number;
  /** 統合で非表示になった予定と時間が重なる、または統合した予定である場合にtrueにする。 */
  affected: boolean;
}

export interface DayLayoutPosition {
  /** 日の列の幅に対する左端の割合(%) */
  left: number;
  /** 日の列の幅に対する割合(%) */
  width: number;
}

/**
 * 右隣の重なる予定までの距離に対する、予定の幅の倍率。
 * Google Calendarの週表示では、右に時間が重なる予定がある予定は、その予定の左端までの距離の1.7倍の幅で描画される。
 */
const overlapWidthRatio = 1.7;

/** 左端の割合を同じ位置とみなす許容誤差(%) */
const leftTolerance = 0.01;

/**
 * 週表示と日表示で、1日分の時間指定の予定の位置と幅をGoogle Calendarと同じ規則で計算する。
 * 予定を統合して一部のコピーを非表示にすると、非表示のコピーが占めていたレーンが空いたまま、
 * 残った予定が必要以上に右へ寄って細くなる。表示する予定だけで配置し直すために使う。
 *
 * 時間が連鎖して重なる予定を1つのまとまりとし、統合の影響を受けた予定を含むまとまりだけを対象にする。
 * 対象のまとまりでは、Google Calendarが割り当てた左端の順序を保ったまま、
 * 空いたレーンを詰めて等間隔に並べ直す。それ以外のまとまりの左端はそのまま使う。
 *
 * 幅の規則は、ネイティブの描画結果から確認したものである。
 * 時間が重なる予定のうち、自分より右に左端がある最も近い予定までの距離の1.7倍が幅になる。
 * そのような予定がなければ、列の右端までが幅になる。
 */
export function layoutDayColumn(items: readonly DayLayoutItem[]): Map<string, DayLayoutPosition> {
  const result = new Map<string, DayLayoutPosition>();
  for (const cluster of overlapClusters(items)) {
    const lefts = cluster.some(({ affected }) => affected)
      ? compactedLefts(cluster)
      : new Map(cluster.map(({ id, left }) => [id, left]));
    const placed = cluster.map((item) => ({ ...item, left: lefts.get(item.id) ?? item.left }));
    for (const item of placed) {
      const nearestRight = Math.min(
        ...placed
          .filter(
            (other) =>
              other.left > item.left + leftTolerance &&
              other.top < item.top + item.height &&
              item.top < other.top + other.height,
          )
          .map((other) => other.left),
      );
      const toEdge = 100 - item.left;
      result.set(item.id, {
        left: item.left,
        width: Number.isFinite(nearestRight)
          ? Math.min((nearestRight - item.left) * overlapWidthRatio, toEdge)
          : toEdge,
      });
    }
  }
  return result;
}

function overlapClusters(items: readonly DayLayoutItem[]): DayLayoutItem[][] {
  const sorted = items.toSorted((left, right) => left.top - right.top);
  const clusters: DayLayoutItem[][] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;
  for (const item of sorted) {
    if (item.top >= clusterEnd) clusters.push([]);
    clusters.at(-1)?.push(item);
    clusterEnd = Math.max(clusterEnd, item.top + item.height);
  }
  return clusters;
}

function compactedLefts(cluster: readonly DayLayoutItem[]): Map<string, number> {
  const lanes: number[] = [];
  for (const left of cluster.map((item) => item.left).toSorted((a, b) => a - b)) {
    const last = lanes.at(-1);
    if (last === undefined || left > last + leftTolerance) lanes.push(left);
  }
  return new Map(
    cluster.map((item) => {
      const lane = lanes.findIndex((left) => Math.abs(left - item.left) <= leftTolerance);
      return [item.id, (lane / lanes.length) * 100];
    }),
  );
}
