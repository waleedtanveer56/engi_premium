import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface WeeklyStudyDatum {
  label: string;
  minutes: number;
}

export default function WeeklyStudyChart({ data }: { data: WeeklyStudyDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--engi-border)" vertical={false} />
        <XAxis
          dataKey="label"
          stroke="var(--engi-text-secondary)"
          tick={{ fill: 'var(--engi-text-secondary)', fontSize: 11 }}
        />
        <YAxis
          stroke="var(--engi-text-secondary)"
          tick={{ fill: 'var(--engi-text-secondary)', fontSize: 11 }}
          allowDecimals={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: 'var(--engi-bg-card)',
            borderColor: 'var(--engi-border)',
            borderRadius: '10px',
            color: 'var(--engi-text-primary)',
            fontSize: '12px',
          }}
        />
        <Bar dataKey="minutes" name="Minutes" fill="var(--engi-gold-solid)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
