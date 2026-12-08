import type { averageByTime } from "../../data/nodes.ts";
import Chart from "../Chart/Chart.tsx";
import { pingPreset } from "../Chart/chartPresets.ts";

const AVERAGE_SERIES = "average";

const PingAverageChart = ({
    series,
    timeRange,
}: {
    series: ReturnType<typeof averageByTime>;
    timeRange: string;
}) => (
    <Chart
        cityLogs={{ [AVERAGE_SERIES]: series }}
        cities={[AVERAGE_SERIES]}
        timeRange={timeRange}
        hideLegend
        {...pingPreset}
    />
);

export default PingAverageChart;
