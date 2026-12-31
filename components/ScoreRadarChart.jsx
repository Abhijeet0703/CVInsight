'use client';
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

const LABELS = {
  skills: 'Skills',
  experience: 'Experience',
  education: 'Education',
  domainRelevance: 'Domain Fit',
};

/**
 * Radar chart visualizing the four ATS sub-scores.
 * Drop-in replacement for the existing progress-bar grid.
 */
export default function ScoreRadarChart({ subScores }) {
  if (!subScores || Object.keys(subScores).length === 0) return null;

  const data = Object.entries(subScores).map(([key, value]) => ({
    subject: LABELS[key] || key.replace(/([A-Z])/g, ' $1').trim(),
    score: Number(value) || 0,
    fullMark: 100,
  }));

  return (
    <ResponsiveContainer width="100%" height={260}>
      <RadarChart cx="50%" cy="50%" outerRadius="75%" data={data}>
        <PolarGrid stroke="#e5e7eb" />
        <PolarAngleAxis
          dataKey="subject"
          tick={{ fontSize: 12, fill: '#4b5563' }}
        />
        <PolarRadiusAxis
          angle={30}
          domain={[0, 100]}
          tick={{ fontSize: 10, fill: '#9ca3af' }}
          tickCount={5}
        />
        <Tooltip
          formatter={(value) => [`${value}/100`, 'Score']}
          contentStyle={{ borderRadius: '8px', fontSize: '13px' }}
        />
        <Radar
          name="Score"
          dataKey="score"
          stroke="#3b82f6"
          fill="#3b82f6"
          fillOpacity={0.25}
          strokeWidth={2}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
