/** Onboarding: the domain comes from the server so the web-address preview shows the real site. */
import { OnboardingForm } from './form';

export default function OnboardingPage() {
  return <OnboardingForm domain={process.env.APP_DOMAIN?.trim() || 'keyline.ca'} />;
}
