export interface DayLayoutItem {
  id: string;
  top: number;
  height: number;
  /** 日の列の幅に対する左端の割合(%) */
  left: number;
  /** 同じ位置・高さの予定の並び順を決める値。Google Calendarが描画した順序を渡す。 */
  order: number;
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

/** この幅(px)以上のレーンでは、予定を重ねても文字の読みやすさが上がらないため重ねない。 */
const comfortableLaneWidthPx = 60;

/** この幅(px)以下のレーンでは、Google Calendarと同じ倍率で重ねて、隣の予定の文字を一部見せる。 */
const narrowLaneWidthPx = 30;

/**
 * 右隣の予定と重ねる倍率を、レーンの幅(px)に応じて返す。
 * Google Calendarは常に右隣と重ねるため、予定が2〜3件でも先頭の予定の文字が後ろの予定に隠れる。
 * レーンが広いときは重ねず、狭くなるにつれて重ねる量を増やし、最も狭いときにGoogle Calendarと同じ倍率にする。
 */
function overlapRatioFor(laneWidthPx: number): number {
  if (laneWidthPx >= comfortableLaneWidthPx) return 1;
  if (laneWidthPx <= narrowLaneWidthPx) return overlapWidthRatio;
  const progress =
    (comfortableLaneWidthPx - laneWidthPx) / (comfortableLaneWidthPx - narrowLaneWidthPx);
  return 1 + (overlapWidthRatio - 1) * progress;
}

/** 左端の割合を同じ位置とみなす許容誤差(%) */
const leftTolerance = 0.01;

/**
 * 週表示と日表示で、1日分の時間指定の予定の位置と幅を計算する。
 * 予定を統合して一部のコピーを非表示にすると、非表示のコピーが占めていたレーンが空いたまま、
 * 残った予定が必要以上に右へ寄って細くなる。表示する予定だけで配置し直すために使う。
 *
 * 時間が連鎖して重なる予定を1つのまとまりとし、統合の影響を受けた予定を含むまとまりだけを配置し直す。
 * それ以外のまとまりは、Google Calendarが割り当てた左端のまま、幅だけをネイティブと同じ規則で計算する。
 */
export function layoutDayColumn(
  items: readonly DayLayoutItem[],
  columnWidthPx = 100,
): Map<string, DayLayoutPosition> {
  const result = new Map<string, DayLayoutPosition>();
  for (const cluster of overlapClusters(items)) {
    const positions = cluster.some(({ affected }) => affected)
      ? layoutByLocalDepth(cluster, columnWidthPx)
      : layoutByNativeLefts(cluster);
    for (const [id, position] of positions) result.set(id, position);
  }
  return result;
}

function overlaps(
  left: { top: number; height: number },
  right: { top: number; height: number },
): boolean {
  return left.top < right.top + right.height && right.top < left.top + left.height;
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

/**
 * Google Calendarが割り当てた左端を使い、幅だけを計算する。
 * ネイティブの描画結果では、時間が重なる予定のうち、自分より右に左端がある最も近い予定までの距離の1.7倍が幅になる。
 * そのような予定がなければ、列の右端までが幅になる。
 */
function layoutByNativeLefts(cluster: readonly DayLayoutItem[]): Map<string, DayLayoutPosition> {
  return new Map(
    cluster.map((item) => {
      const nearestRight = Math.min(
        ...cluster
          .filter((other) => other.left > item.left + leftTolerance && overlaps(item, other))
          .map((other) => other.left),
      );
      const toEdge = 100 - item.left;
      const width = Number.isFinite(nearestRight)
        ? Math.min((nearestRight - item.left) * overlapWidthRatio, toEdge)
        : toEdge;
      return [item.id, { left: item.left, width }];
    }),
  );
}

interface LayoutSegment {
  item: DayLayoutItem;
  level: number;
  /** 自分より深いレーンにある、時間が重なる予定 */
  forward: LayoutSegment[];
  /** 自分から右へ連なる、時間が重なる予定の鎖の最大の長さ */
  forwardPressure?: number;
  backwardCoord?: number;
  forwardCoord?: number;
}

/**
 * 予定ごとに、右へ連なる予定の鎖の長さに応じて幅を決める。
 * まとまり全体の列数で等分すると、長い予定が時間帯をまたいで全体を連鎖させたときに、
 * 同時に重なる予定が少ない時間帯の予定まで細くなる。
 * 鎖で幅を決めると、同時に重なる予定が多い箇所だけが細くなる。
 *
 * まず、開始が早く長い予定から順に、空いている最も浅いレーンへ置く。
 * 次に、予定の右端を、自分より深いレーンで重なる予定のうち鎖が最も長い予定の左端に合わせ、
 * 左端は、自分までの鎖の予定と等間隔になるように決める。
 * 幅は、右端までの距離の1.7倍にする。右に重なる予定がなければ列の右端までにする。
 */
function layoutByLocalDepth(
  cluster: readonly DayLayoutItem[],
  columnWidthPx: number,
): Map<string, DayLayoutPosition> {
  const segments: LayoutSegment[] = cluster
    .toSorted(
      (left, right) =>
        left.top - right.top || right.height - left.height || left.order - right.order,
    )
    .map((item) => ({ item, level: 0, forward: [] }));

  const levelEnds: number[] = [];
  for (const segment of segments) {
    let level = levelEnds.findIndex((end) => end <= segment.item.top);
    if (level === -1) level = levelEnds.length;
    levelEnds[level] = segment.item.top + segment.item.height;
    segment.level = level;
  }
  for (const segment of segments)
    segment.forward = segments.filter(
      (other) => other.level > segment.level && overlaps(segment.item, other.item),
    );

  const pressureOf = (segment: LayoutSegment): number => {
    segment.forwardPressure ??= Math.max(
      0,
      ...segment.forward.map((forward) => 1 + pressureOf(forward)),
    );
    return segment.forwardPressure;
  };
  const assignCoords = (
    segment: LayoutSegment,
    backwardPressure: number,
    backwardCoord: number,
  ): void => {
    if (segment.forwardCoord === undefined) {
      const [first] = segment.forward.toSorted(
        (left, right) =>
          pressureOf(right) - pressureOf(left) ||
          left.level - right.level ||
          left.item.order - right.item.order,
      );
      if (first) {
        assignCoords(first, backwardPressure + 1, backwardCoord);
        segment.forwardCoord = first.backwardCoord ?? 1;
      } else {
        segment.forwardCoord = 1;
      }
      const forwardCoord = segment.forwardCoord ?? 1;
      segment.backwardCoord =
        forwardCoord - (forwardCoord - backwardCoord) / (backwardPressure + 1);
    }
    for (const forward of segment.forward) assignCoords(forward, 0, segment.forwardCoord ?? 1);
  };
  for (const segment of segments) assignCoords(segment, 0, 0);

  return new Map(
    segments.map((segment) => {
      const left = segment.backwardCoord ?? 0;
      const right = segment.forwardCoord ?? 1;
      const width =
        segment.forward.length > 0
          ? Math.min((right - left) * overlapRatioFor((right - left) * columnWidthPx), 1 - left)
          : 1 - left;
      return [segment.item.id, { left: left * 100, width: width * 100 }];
    }),
  );
}
