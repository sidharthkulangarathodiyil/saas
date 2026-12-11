'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { init, use, graphic, type EChartsCoreOption } from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { MotionConfig, motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Mail } from 'lucide-react';
import { ReportHistory, type SentReport } from './report-history';
import styles from './report-workspace.module.css';

use([LineChart, GridComponent, TooltipComponent, SVGRenderer]);
export type DailyReports = { day: string; count: number; opened: number };

const dateFormat = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const date = (day: string) => new Date(day + 'T12:00:00Z');
const sendFill = new graphic.LinearGradient(0, 0, 0, 1, [
  { offset: 0, color: 'rgba(238,125,50,.63)' },
  { offset: .46, color: 'rgba(206,87,34,.28)' },
  { offset: 1, color: 'rgba(136,47,15,0)' },
]);
const format = (day: string) => dateFormat.format(date(day));

export function ReportAnalytics({ days, asOf, reports, sample, previewPanel, approvals, onboarding }: {
  days: DailyReports[]; asOf: string; reports: SentReport[]; sample: boolean; previewPanel: ReactNode; approvals: ReactNode; onboarding: ReactNode;
}) {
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
  const selectedIndex = windowDays.findIndex(d => d.day === selected);

  useEffect(() => {
    const el = chartHost.current;
    if (!el) return;
    const chart = init(el, undefined, { renderer: 'svg' });
    chartRef.current = chart;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => { observer.disconnect(); chart.dispose(); chartRef.current = null; };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const onClick = (e: { offsetX: number; offsetY: number }) => {
      const pixel = [e.offsetX, e.offsetY];
      if (!chart.containPixel({gridIndex:0},pixel)) return;
      const pos = chart.convertFromPixel({gridIndex:0},pixel);
      const index = Array.isArray(pos) ? Math.round(Number(pos[0])) : -1;
      if (windowDays[index]) setSelected(windowDays[index].day);
    };
    const option: EChartsCoreOption = {
      animation: !reduce, animationDuration: 480, animationDurationUpdate: 230,
      grid: { top: 17, left: 10, right: 34, bottom: 27, containLabel: false },
      tooltip: { trigger: 'axis', confine: true, backgroundColor: '#fff8eb', borderColor:'#f2dcc1', textStyle: {color: '#25150e', fontSize: 12}, axisPointer: { type: 'line', lineStyle: { color: '#ffc18c80', type: 'dashed' }, label: { formatter: ({ value }: {value: unknown}) => typeof value === 'string' ? format(value) : String(value) } }, valueFormatter: (n: unknown) => Number(n).toLocaleString('en-CA') },
      xAxis: { type: 'category', boundaryGap:false, data: windowDays.map(d => d.day), axisLine: {lineStyle: {color: '#614536'}}, axisTick: {show:false}, axisLabel:{ color:'#c2a99a', fontSize:10, interval: range===7?0:5, hideOverlap:true, formatter: format } },
      yAxis: { type: 'value', position: 'right', minInterval:1, max: ({ max }: {max:number}) => Math.max(4, max + Math.ceil(max * .16)), splitNumber:4, splitLine:{ lineStyle:{color:'#3c2c23', type:'dashed'} }, axisLabel:{color:'#bca396',fontSize:10} },
      series: [{
        type:'line', name:'Reports sent', data:windowDays.map(d => d.count),
        showSymbol: range===7, symbol:'circle', symbolSize:5,
        lineStyle:{ color:'#ff963f', width:2.4, shadowBlur:8, shadowColor:'#f5943e5e' },
        itemStyle:{color:'#ffbd86',borderColor:'#623117',borderWidth:1},
        emphasis:{itemStyle:{color:'#fff2e3',borderColor:'#fb923f',borderWidth:2,shadowBlur:15,shadowColor:'#ffad678c'}},
        areaStyle:{color:sendFill, opacity:1},
      }],
    };
    chart.setOption(option, { notMerge: true });
    chart.getZr().on('click',onClick);
    if (selectedIndex >= 0) {
      chart.dispatchAction({type:'showTip', seriesIndex:0,dataIndex:selectedIndex});
    }
    return () => { if (!chart.isDisposed()) chart.getZr().off('click',onClick); };
  }, [windowDays, reduce, range, selectedIndex]);

  return <MotionConfig reducedMotion="user">
    <div className={styles.layout}>
      <section aria-labelledby="chart-heading" className={styles.chartPanel}>
        <div className={styles.chartHead}>
          <div><h2 id="chart-heading"><Mail size={16} aria-hidden="true"/>Reports sent</h2>
            <motion.p key={range} initial={reduce ? false : { opacity:.62, y:3 }} animate={{ opacity:1,y:0 }} transition={{duration:.2}} className={styles.chartTotals} aria-live="polite"><strong>{count.toLocaleString('en-CA')}</strong><span>in the last {range} days</span></motion.p>
          </div>
          <div className={styles.chartRange} aria-label="Chart range">
            {([7,30] as const).map(period => <button key={period} type="button" aria-pressed={range===period} onClick={() => {setRange(period); setSelected('');}}>{period} days</button>)}
          </div>
        </div>
        <div ref={chartHost} className={styles.chartCanvas} aria-hidden="true"/>
        <div className={styles.chartFoot}><span><i className={styles.sentMark}/>Reports sent</span>
          <span title="An open may be recorded by the mail app and does not prove a report was read."><strong>{opened.toLocaleString('en-CA')}</strong> tracked opens</span>
          {selected ? <button type="button" onClick={()=>setSelected('')}>{format(selected)} selected · Clear</button> : <span className={styles.chartNote}>Pick a date to filter history <ArrowUpRight size={12} aria-hidden="true"/></span>}
        </div>
      </section>
      <aside className={styles.side} aria-label="Homeowner report and approvals">{previewPanel}{approvals}</aside>
      {onboarding}
      <ReportHistory reports={reports} sample={sample} selectedDay={selected} firstDay={firstDay} onSelectDay={setSelected}/>
    </div>
  </MotionConfig>;
}
