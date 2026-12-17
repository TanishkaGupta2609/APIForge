import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from 'recharts';

function CustomTooltip({ active, payload }) {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="rounded-lg border border-neutral-700 bg-neutral-900/95 p-2.5 shadow-xl backdrop-blur-md">
        <div className="text-xs font-semibold text-neutral-200">{data.name}</div>
        <div className="mt-1 text-sm font-mono font-bold text-white">
          {data.count?.toLocaleString()}{' '}
          <span className="text-xs text-neutral-400">({data.percentage}%)</span>
        </div>
      </div>
    );
  }
  return null;
}

export function StatusCodePieChart({ data = [] }) {
  const monochrome = ['#F5F5F5', '#D4D4D4', '#A3A3A3', '#737373', '#525252', '#404040'];
  if (!data || data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-neutral-500 font-mono">
        No HTTP status code distribution available
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={80}
            paddingAngle={data.length > 1 ? 3 : 0}
            dataKey="count"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color || monochrome[index % monochrome.length]} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value) => (
              <span className="text-xs font-medium text-neutral-300">{value}</span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export default StatusCodePieChart;
