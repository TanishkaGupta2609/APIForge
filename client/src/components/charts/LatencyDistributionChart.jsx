import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';

const PERCENTILE_COLORS = {
  Min: '#A3A3A3',
  Med: '#D4D4D4',
  Avg: '#E5E5E5',
  p90: '#737373',
  p95: '#525252',
  Max: '#404040',
};

function CustomTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="rounded-lg border border-neutral-700 bg-neutral-900/95 p-2.5 shadow-xl backdrop-blur-md">
        <div className="text-xs font-semibold text-neutral-200">{data.label || data.name}</div>
        <div className="mt-1 text-sm font-mono font-bold text-neutral-400">
          {data.latency} <span className="text-xs text-neutral-400">ms</span>
        </div>
      </div>
    );
  }
  return null;
}

export function LatencyDistributionChart({ data = [] }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-neutral-500 font-mono">
        No latency distribution data available
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
          <XAxis
            dataKey="name"
            stroke="#737373"
            fontSize={11}
            tickLine={false}
            axisLine={{ stroke: '#404040' }}
          />
          <YAxis
            stroke="#737373"
            fontSize={11}
            tickLine={false}
            axisLine={{ stroke: '#404040' }}
            unit="ms"
          />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="latency" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
              <Cell
                key={`cell-${index}`}
                fill={PERCENTILE_COLORS[entry.name] || '#D4D4D4'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export default LatencyDistributionChart;
