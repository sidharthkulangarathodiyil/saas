import { redirect } from 'next/navigation';

/** Results are shown in radar-web; send visitors to the Radar page. */
export default function RadarResultRedirect() {
  redirect('/radar');
}
