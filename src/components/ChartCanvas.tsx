import { useEffect, useRef } from 'react';
import {
  Chart,
  registerables,
  type ChartConfiguration,
  type ChartType,
} from 'chart.js';

Chart.register(...registerables);

interface ChartCanvasProps {
  type: ChartType;
  data: ChartConfiguration['data'];
  options?: ChartConfiguration['options'];
  height?: number;
  isDark?: boolean;
}

export function ChartCanvas({
  type,
  data,
  options,
  height = 260,
  isDark = false,
}: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const textColor = isDark ? '#CBD5E1' : '#475569';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)';

    const isRadial = type === 'pie' || type === 'doughnut';

    const mergedOptions: ChartConfiguration['options'] = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: isRadial ? 'bottom' : 'top',
          labels: {
            color: textColor,
            boxWidth: 12,
            padding: 14,
            font: {
              family: '"DM Sans", system-ui, sans-serif',
              size: 12,
            },
          },
        },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#1E293B',
          titleColor: '#F8FAFC',
          bodyColor: '#E2E8F0',
          padding: 10,
          cornerRadius: 8,
        },
        ...options?.plugins,
      },
      scales: isRadial
        ? undefined
        : {
            x: {
              grid: { display: false },
              ticks: { color: textColor, font: { size: 11 } },
            },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: textColor, font: { size: 11 } },
            },
            ...options?.scales,
          },
      ...options,
    };

    chartRef.current = new Chart(canvas, {
      type,
      data,
      options: mergedOptions,
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, data, options, isDark]);

  return (
    <div style={{ height: `${height}px` }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
