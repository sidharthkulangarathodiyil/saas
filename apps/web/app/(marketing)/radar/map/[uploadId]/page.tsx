import { redirect } from 'next/navigation';

/** The upload steps live in radar-web; send visitors to the Radar page. */
export default function RadarMapRedirect() {
  redirect('/radar');
}
