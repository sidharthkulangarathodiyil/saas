'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { init, use, graphic, type EChartsCoreOption } from 'echarts/core';
import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import { Activity } from 'lucide-react';
import { ReportHistory, type SentReport } from './report-history';
import styles from './report-workspace.module.css';

use([BarChart, GridComponent, TooltipComponent, SVGRenderer]);

export type DailyReports = { day: string; count: number; opened: number };

const formatDay = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const date = (day: string) => new Date(day + 'T12:00:00Z');
const gradient = (high: string, low: string) => new graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: high }, { offset: 1, color: low }]);
const purple = gradient('#b9aafa', '#7561bd');
const cyan = gradient('#619da4', '#23404a');
const format = (day: string) => formatDay.format(date(day));

export function ReportAnalytics({ days, asOf, reports, sample }: { days: DailyReports[]; asOf: string; reports: SentReport[]; sample: boolean }) {
  const [range, setRange] = useState<7 | 30>(30);
  const [selected, setSelected] = useState('');
  const reduce = useReducedMotion();
  const chartHost = useRef<HTMLDivElement>(null);
  const chartRef = useRef<ReturnType<typeof init> | null>(null);
  const windowDays = useMemo(() => {
    const byDay = new Map(days.map(day => [day.day, day]));
    return Array.from({length: range}, (_, i) => {
      const day = date(asOf);
      day.setUTCDate(day.getUTCDate() - (range - 1 - i));
      const iso = day.toISOString().slice(0, 10);
      return byDay.get(iso) ?? { day: iso, count: 0, opened: 0 };
    });
  }, [days, asOf, range]);
  const count = windowDays.reduce((sum, d) => sum + d.count, 0);
  const opened = windowDays.reduce((sum, d) => sum + d.opened, 0);
  const firstDay = windowDays[0]?.day ?? asOf;

  useEffect(() => {
    const el = chartHost.current;
    if (!el) return;
    const chart = init(el, undefined, { renderer: 'svg' });
    chartRef.current = chart;
    const pick = (e: { name?: string }) => { if (e.name && /^\d{4}-\d{2}-\d{2}$/.test(e.name)) setSelected(e.name); };
    chart.on('click', pick);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => { observer.disconnect(); chart.off('click', pick); chart.dispose(); chartRef.current = null; };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const option: EChartsCoreOption = {
      animation: !reduce, animationDuration: 500, animationDurationUpdate: 240,
      grid: { top: 11, left: 25, right: 9, bottom: 29, containLabel: false },
      tooltip: { trigger: 'axis', backgroundColor: '#1c1f2b', borderColor: '#3a4057', textStyle: {color: '#f2f2fa', fontSize: 12}, axisPointer: { type: 'shadow', shadowStyle: { color: '#9595e31a' } }, valueFormatter: (n: unknown) => Number(n).toLocaleString('en-CA') },
      xAxis: { type: 'category', data: windowDays.map(d => d.day), axisLine: {lineStyle: {color: '#353a4a'}}, axisTick: {show:false}, axisLabel:{ color:'#a6a9bc', fontSize:10, interval: range===7?0:5, formatter: format } },
      yAxis: { type: 'value', minInterval:1, max: ({ max }: {max:number}) => Math.max(4, max + Math.ceil(max * .08)), splitNumber:4, splitLine:{ lineStyle:{color:'#2a2f3f', type:'dashed'} }, axisLabel:{color:'#a6a9bc',fontSize:10} },
      series: [
        { type:'bar', name:'No open tracked', stack:'reports', barMaxWidth:26, itemStyle:{ color: cyan }, data:windowDays.map(d => ({ value:Math.max(0,d.count-d.opened), itemStyle: {opacity: !selected || d.day===selected ? 1 : .37, borderRadius:d.opened?[0,0,0,0]:[3,3,0,0]} })) },
        { type:'bar', name:'Opened', stack:'reports', barMaxWidth:26, itemStyle:{color: purple,borderRadius:[3,3,0,0]}, data:windowDays.map(d => ({ value:d.opened, itemStyle:{opacity: !selected || d.day===selected ? 1 : .37} })) },
      ],
    };
    chart.setOption(option, { notMerge: true });
  }, [windowDays, reduce, range, selected]);

  return <MotionConfig reducedMotion="user">
    <section aria-labelledby="chart-heading" className={styles.chartPanel}>
      <div className={styles.chartHead}>
        <div><p className={styles.chartKicker}><Activity size={14} aria-hidden="true"/>Report activity</p><h2 id="chart-heading">Sends &amp; opens</h2></div>
        <div className={styles.chartRange} aria-label="Chart range">
          {([7,30] as const).map(days => <button key={days} type="button" aria-pressed={range===days} onClick={() => { setRange(days); setSelected(''); }}>{days}D</button>)}
        </div>
      </div>
      <motion.p key={range} initial={reduce ? false : { opacity:.62, y:3 }} animate={{ opacity:1,y:0 }} transition={{duration:.2}} className={styles.chartTotals} aria-live="polite"><strong>{count.toLocaleString('en-CA')}</strong> reports sent <span className={styles.chartSep}>/</span><strong>{opened.toLocaleString('en-CA')}</strong> opened</motion.p>
      <div ref={chartHost} className={styles.chartCanvas} aria-hidden="true"/>
      <div className={styles.chartFoot}><span><i className={styles.openMark}/>Opened</span><span><i className={styles.sentMark}/>No open tracked</span><span className={styles.chartNote}>Pick a bar to filter history</span></div>
    </section>
    <ReportHistory reports={reports} sample={sample} selectedDay={selected} firstDay={firstDay} onSelectDay={setSelected}/>
  </MotionConfig>;
}
