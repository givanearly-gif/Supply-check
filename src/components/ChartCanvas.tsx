import React, { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend
);

interface ChartCanvasProps {
  config: ChartConfiguration;
  height?: number;
  emptyMessage?: string;
  isEmpty?: boolean;
}

export const ChartCanvas: React.FC<ChartCanvasProps> = ({
  config,
  height = 250,
  emptyMessage = 'No data recorded yet.',
  isEmpty = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    if (isEmpty || !canvasRef.current) {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
      return;
    }

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    chartRef.current = new Chart(canvasRef.current, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [config, isEmpty]);

  if (isEmpty) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-dashed text-sm text-[#142C4E]/60"
        style={{ height, borderColor: 'rgba(20, 44, 78, 0.18)', backgroundColor: '#EAF1F9' }}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="relative w-full" style={{ height }}>
      <canvas ref={canvasRef} />
    </div>
  );
};
