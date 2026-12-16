import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="rounded-lg border border-neutral-700 bg-neutral-900/95 p-3 shadow-xl backdrop-blur-md text-xs">
        <div className="font-semibold text-white truncate max-w-[200px]">{data.name}</div>
        <div className="text-[11px] text-neutral-400 font-mono mt-0.5">{label}</div>
        <div className="mt-2 space-y-1 font-mono">
          {payload.map((entry, index) => (
            <div key={index} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5 text-neutral-300">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
                <span>{entry.name}:</span>
              </span>
              <span className="font-bold text-white">
                {entry.value} {entry.name === 'Throughput' ? 'req/s' : 'ms'}
              </span>
            </div>
          ))}
          {data.failureRate !== undefined && (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-neutral-800 text-[11px]">
              <span className="text-neutral-400">Error Rate:</span>
              <span className={data.failureRate > 0 ? 'text-neutral-400 font-bold' : 'text-neutral-400 font-bold'}>
                {data.failureRate}%
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }
  return null;
}

export function PerformanceTrendsChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-neutral-500 font-mono">
        No completed test run history available for trends
      </div>
    );
  }

  // Format chart series data
  const formattedData = data.map((d, index) => {
    const dateStr = d.createdAt ? new Date(d.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' }) : `#${index + 1}`;
    return {
      ...d,
      displayDate: dateStr,
      Throughput: d.requestsPerSecond != null ? Number(d.requestsPerSecond.toFixed(1)) : 0,
      'Avg Latency': d.avgLatency != null ? Number(d.avgLatency.toFixed(1)) : 0,
      'p95 Latency': d.p95Latency != null ? Number(d.p95Latency.toFixed(1)) : 0,
    };
  });

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={formattedData} margin={{ top: 10, right: 15, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
          <XAxis
            dataKey="displayDate"
            stroke="#737373"
            tick={{ fill: '#737373', fontSize: 11 }}
            tickLine={{ stroke: '#262626' }}
          />
          <YAxis
            stroke="#737373"
            tick={{ fill: '#737373', fontSize: 11 }}
            tickLine={{ stroke: '#262626' }}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend
            verticalAlign="top"
            align="right"
            iconType="circle"
            wrapperStyle={{ paddingBottom: '10px', fontSize: '11px' }}
          />
          <Line
            type="monotone"
            dataKey="Throughput"
            stroke="#4ADE80"
            strokeWidth={2}
            dot={{ r: 3, fill: '#4ADE80' }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="Avg Latency"
            stroke="#A3A3A3"
            strokeWidth={2}
            dot={{ r: 3, fill: '#A3A3A3' }}
            activeDot={{ r: 5 }}
          />
          <Line
            type="monotone"
            dataKey="p95 Latency"
            stroke="#737373"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={{ r: 3, fill: '#737373' }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export default PerformanceTrendsChart;

