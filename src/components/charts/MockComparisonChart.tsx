import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface MockComparisonDatum {
  name: string;
  Core: number;
  Reading: number;
  WordCheck: number;
}

export default function MockComparisonChart({ data }: { data: MockComparisonDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid stroke="var(--engi-border)" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="name"
          stroke="var(--engi-text-secondary)"
          tick={{ fill: 'var(--engi-text-secondary)' }}
          fontSize={12}
        />
        <YAxis
          domain={[0, 100]}
          stroke="var(--engi-text-secondary)"
          tick={{ fill: 'var(--engi-text-secondary)' }}
          fontSize={12}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: 'var(--engi-bg-card)',
            border: '1px solid var(--engi-border)',
            borderRadius: '10px',
            fontSize: '12px',
            color: 'var(--engi-text-primary)',
          }}
        />
        <Bar dataKey="Core" fill="var(--engi-gold-solid)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Reading" fill="var(--engi-success-solid)" radius={[4, 4, 0, 0]} />
        <Bar
          dataKey="WordCheck"
          name="Writing Word-Check"
          fill="var(--engi-chart-gold-light)"
          radius={[4, 4, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
