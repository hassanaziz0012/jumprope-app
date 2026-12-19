// Axis/layout helpers shared by AreaChart and BarChart (dark-mode styling)

export const Y_AXIS_WIDTH = 50;

/** Chart width minus the y-axis label column; undefined lets the chart fill its parent. */
export function getChartWidth(width?: number): number | undefined {
    return width ? width - Y_AXIS_WIDTH : undefined;
}

/** Axis, label and grid-line props identical for both chart types. */
export const sharedChartProps = {
    yAxisThickness: 0,
    xAxisThickness: 1,
    xAxisColor: "#333333",
    yAxisTextStyle: { color: "#a0a0a0", fontSize: 12 },
    yAxisLabelWidth: Y_AXIS_WIDTH,
    xAxisLabelTextStyle: { color: "#a0a0a0", fontSize: 12 },
    rulesColor: "#333333",
    rulesType: "solid" as const,
};
